import { createHash } from "node:crypto";
import { timed } from "./request-context";
import { facetColumns } from "./job-facets";
import {
  facetFilterSql,
  hiddenStateSql,
  listParam,
  splitExclusions,
} from "./catalog-facet-filters";
import { relatedTitles } from "../data/title-synonyms";
import { fillTarget } from "./application-fill-contracts";
import {
  catalogBudget,
  catalogCapacity,
  pruneCatalog,
  unreferenced,
  referencedCatalogIds,
} from "./catalog-retention";
import { errorCode, isStorageFull } from "./db-errors";
import {
  catalogFtsSql,
  catalogSearchText,
  catalogTextSql,
} from "./catalog-text";
import { Prisma } from "@prisma/client";
import { authDb, db } from "./db";
import { catalogBoards, type CatalogPlatform } from "./catalog-boards";
import { fetchCatalogBoard, type PublicJob } from "./catalog-provider";
import { AppError, normalizedUrl } from "./contracts";
import { workspaceId } from "./workspace-context";
import { lock } from "./discovery";
import { hasTerm } from "./matching";
import {
  catalogSkillKeys,
  CATALOG_SKILL_VERSION,
} from "./catalog-skill-signals";
import {
  recommendationProfile,
  recommendationSql,
  recommendationReasons,
  smartQuery,
} from "./job-recommendations";

export const CATALOG_INTERVAL_MS = 5 * 60_000;
const originalBoards = new Set(catalogBoards.map(([p, t]) => `${p}:${t}`));
function refreshInterval(id: string, jobs: number) {
  return jobs === 0
    ? 86400000
    : originalBoards.has(id)
      ? CATALOG_INTERVAL_MS
      : 30 * 60000;
}
export async function seedCatalog() {
  await authDb.catalogBoard.createMany({
    data: catalogBoards.map(([platform, token, name]) => ({
      id: `${platform}:${token}`,
      platform,
      token,
      name,
    })),
    skipDuplicates: true,
  });
}

/** Publish a complete, validated snapshot atomically. Failed fetches never close jobs.
 * Stores at most perBoardCap of the board's newest postings (plus any job a
 * user refers to), and inserts new jobs only when the storage budget allows. */
export async function publishCatalogBoard(
  boardId: string,
  jobs: PublicJob[],
  now = new Date(),
  admission?: {
    activate: boolean;
    etag: string | null;
    modified: string | null;
  },
  options: { allowNew?: boolean; perBoardCap?: number } = {},
) {
  const allowNew = options.allowNew ?? true;
  const cap = options.perBoardCap ?? catalogBudget().perBoardCap;
  const existing = new Map(
    (
      await authDb.catalogJob.findMany({
        where: { boardId },
        select: { id: true, firstSeen: true },
      })
    ).map((j) => [j.id, j.firstSeen.valueOf()]),
  );
  const referenced = await referencedCatalogIds(jobs);
  const posted = (job: PublicJob) =>
    job.publishedAt
      ? new Date(job.publishedAt).valueOf()
      : (existing.get(job.id) ?? now.valueOf());
  const newestFirst = [...jobs].sort(
    (a, b) => posted(b) - posted(a) || a.id.localeCompare(b.id),
  );
  const keep = new Set([
    ...newestFirst.slice(0, cap).map((j) => j.id),
    ...referenced,
  ]);
  let stored = newestFirst.filter((j) => keep.has(j.id));
  const skippedNew = allowNew
    ? 0
    : stored.filter((j) => !existing.has(j.id)).length;
  if (!allowNew) stored = stored.filter((j) => existing.has(j.id));
  await authDb.$transaction(
    async (tx) => {
      const board = await tx.catalogBoard.findUniqueOrThrow({
        where: { id: boardId },
      });
      const baseline = Boolean(board.initialIndexedAt);
      for (let start = 0; start < stored.length; start += 100) {
        const json = JSON.stringify(
          stored.slice(start, start + 100).map(({ searchText, ...job }) => ({
            ...job,
            skillKeys: catalogSkillKeys(searchText),
            skillKeysVersion: CATALOG_SKILL_VERSION,
            ...facetColumns(job),
          })),
        );
        // "searchText" is no longer stored (see catalog-text.ts); always ''.
        await tx.$executeRaw`
        INSERT INTO "CatalogJob" (
          "id","boardId","providerId","title","employer","location","country","remote",
          "employmentType","department","description","salaryText","sourceUrl","applyUrl",
          "publishedAt","firstSeen","lastChangedAt","discoveredAfterBaseline","active","hash","searchText","skillKeys","skillKeysVersion","skillKeysHash",
          "experienceLevel","yearsMin","yearsMax","workplace","remoteRegion","salaryMin","salaryMax","salaryCurrency","salaryPeriod",
          "sponsorship","sponsorshipEvidence","languages","education","jobFunction","facetsVersion","facetsHash"
        ) SELECT j.id,${boardId},j."providerId",j.title,j.employer,j.location,j.country,j.remote,
          j."employmentType",j.department,j.description,j."salaryText",j."sourceUrl",j."applyUrl",
          j."publishedAt",${now.toISOString()}::timestamp,${now.toISOString()}::timestamp,${baseline},true,j.hash,'',j."skillKeys",j."skillKeysVersion",j.hash,
          j."experienceLevel",j."yearsMin",j."yearsMax",j.workplace,j."remoteRegion",j."salaryMin",j."salaryMax",j."salaryCurrency",j."salaryPeriod",
          j.sponsorship,j."sponsorshipEvidence",coalesce(j.languages,ARRAY[]::text[]),j.education,j."jobFunction",j."facetsVersion",j.hash
        FROM jsonb_to_recordset(${json}::jsonb) AS j(
          id text,"providerId" text,title text,employer text,location text,country text,remote boolean,
          "employmentType" text,department text,description text,"salaryText" text,"sourceUrl" text,
          "applyUrl" text,"publishedAt" timestamp,hash text,"skillKeys" text[],"skillKeysVersion" int,
          "experienceLevel" text,"yearsMin" int,"yearsMax" int,workplace text,"remoteRegion" text,"salaryMin" float8,"salaryMax" float8,
          "salaryCurrency" text,"salaryPeriod" text,sponsorship text,"sponsorshipEvidence" text,languages text[],education text,"jobFunction" text,"facetsVersion" int
        ) ON CONFLICT ("id") DO UPDATE SET
          -- Unchanged long text keeps its stored copy: reassigning an equal
          -- value still rewrites its TOAST chunks and rules out a HOT update.
          "title"=EXCLUDED."title","employer"=EXCLUDED."employer","location"=CASE WHEN "CatalogJob"."location" IS DISTINCT FROM EXCLUDED."location" THEN EXCLUDED."location" ELSE "CatalogJob"."location" END,
          "country"=EXCLUDED."country","remote"=EXCLUDED."remote","employmentType"=EXCLUDED."employmentType",
          "department"=EXCLUDED."department","description"=CASE WHEN "CatalogJob"."description" IS DISTINCT FROM EXCLUDED."description" THEN EXCLUDED."description" ELSE "CatalogJob"."description" END,"salaryText"=EXCLUDED."salaryText",
          "sourceUrl"=EXCLUDED."sourceUrl","applyUrl"=EXCLUDED."applyUrl","publishedAt"=EXCLUDED."publishedAt",
          "lastChangedAt"=CASE WHEN "CatalogJob"."hash" IS DISTINCT FROM EXCLUDED."hash" OR NOT "CatalogJob"."active" THEN EXCLUDED."lastChangedAt" ELSE "CatalogJob"."lastChangedAt" END,
          "active"=true,"hash"=EXCLUDED."hash","searchText"='',"skillKeys"=EXCLUDED."skillKeys","skillKeysVersion"=EXCLUDED."skillKeysVersion","skillKeysHash"=EXCLUDED."hash",
          "experienceLevel"=EXCLUDED."experienceLevel","yearsMin"=EXCLUDED."yearsMin","yearsMax"=EXCLUDED."yearsMax",
          "workplace"=EXCLUDED."workplace","remoteRegion"=EXCLUDED."remoteRegion","salaryMin"=EXCLUDED."salaryMin",
          "salaryMax"=EXCLUDED."salaryMax","salaryCurrency"=EXCLUDED."salaryCurrency","salaryPeriod"=EXCLUDED."salaryPeriod",
          "sponsorship"=EXCLUDED."sponsorship","sponsorshipEvidence"=EXCLUDED."sponsorshipEvidence","languages"=EXCLUDED."languages",
          "education"=EXCLUDED."education","jobFunction"=EXCLUDED."jobFunction","facetsVersion"=EXCLUDED."facetsVersion","facetsHash"=EXCLUDED."hash"
        WHERE "CatalogJob"."hash" IS DISTINCT FROM EXCLUDED."hash" OR NOT "CatalogJob"."active" OR "CatalogJob"."skillKeysVersion"<EXCLUDED."skillKeysVersion" OR "CatalogJob"."skillKeysHash" IS DISTINCT FROM EXCLUDED."hash" OR "CatalogJob"."facetsVersion"<EXCLUDED."facetsVersion" OR "CatalogJob"."facetsHash" IS DISTINCT FROM EXCLUDED."hash"
      `;
      }
      // Jobs missing from the complete snapshot have closed. Retention deletes
      // closed jobs nobody refers to, so delete them now: flipping "active"
      // (an indexed column) would add a full set of search-index entries first.
      const listed = jobs.map((j) => j.id);
      await tx.$executeRaw`
        DELETE FROM "CatalogJob" j WHERE j."boardId" = ${boardId} AND j.active
          AND NOT (j.id = ANY(${listed}::text[])) AND ${unreferenced}`;
      await tx.catalogJob.updateMany({
        where: { boardId, active: true, id: { notIn: listed } },
        data: { active: false, lastChangedAt: now },
      });
      await tx.catalogBoard.update({
        where: { id: boardId },
        data: {
          jobCount: jobs.length,
          initialIndexedAt: board.initialIndexedAt || now,
          lastSuccessAt: now,
          nextFetchAt: new Date(
            now.valueOf() + refreshInterval(board.id, jobs.length),
          ),
          ...(admission
            ? {
                enabled: admission.activate,
                // A partial import must be fetched again in full later.
                etag: skippedNew ? null : admission.etag,
                modified: skippedNew ? null : admission.modified,
              }
            : {}),
          failures: 0,
          error: skippedNew ? "catalog_budget_reached" : null,
        },
      });
    },
    { timeout: 90_000, maxWait: 10_000 },
  );
  return {
    stored: stored.length,
    skippedNew,
    trimmed: jobs.length - stored.length - skippedNew,
  };
}

export async function refreshCatalog(request: typeof fetch = fetch) {
  await seedCatalog();
  await authDb.catalogSync.createMany({
    data: [{ id: "global", leaseUntil: new Date(0), nextRunAt: new Date(0) }],
    skipDuplicates: true,
  });
  const now = new Date();
  const lease = await authDb.catalogSync.updateMany({
    where: { id: "global", leaseUntil: { lte: now }, nextRunAt: { lte: now } },
    data: {
      leaseUntil: new Date(now.valueOf() + 300_000),
      nextRunAt: new Date(now.valueOf() + CATALOG_INTERVAL_MS),
      startedAt: now,
    },
  });
  if (!lease.count)
    return {
      status: "already_current" as const,
      checked: 0,
      succeeded: 0,
      failed: 0,
    };
  let checked = 0,
    succeeded = 0,
    failed = 0,
    insertsPaused = false;
  let pruned = { retired: 0, boardOverflow: 0, globalOverflow: 0, total: 0 };
  try {
    // Retention first: frees reusable space before this run inserts anything.
    pruned = await pruneCatalog({ deadline: now.valueOf() + 20_000 });
    // Refill small oldest-due pages instead of stopping after the first 120 boards.
    // lastAttemptAt is a run marker: advancing nextFetchAt cannot skip another
    // board through OFFSET pagination or make an attempted board run twice.
    while (Date.now() - now.valueOf() <= 160_000) {
      const pending = await authDb.catalogBoard.findMany({
        where: {
          enabled: true,
          nextFetchAt: { lte: now },
          OR: [{ lastAttemptAt: null }, { lastAttemptAt: { lt: now } }],
        },
        orderBy: [{ nextFetchAt: "asc" }, { id: "asc" }],
        take: 120,
      });
      if (!pending.length) break;
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          for (;;) {
            // Leave time for the current fetch and database transaction before expiry.
            if (Date.now() - now.valueOf() > 160_000) break;
            const board = pending.shift();
            if (!board) break;
            checked++;
            try {
              // Inside the try: a write failure here (for example a full
              // database) is recorded for this board, not thrown as a 503.
              await authDb.catalogBoard.update({
                where: { id: board.id },
                data: {
                  lastAttemptAt: new Date(Math.max(Date.now(), now.valueOf())),
                },
              });
              const result = await fetchCatalogBoard(
                {
                  platform: board.platform as CatalogPlatform,
                  token: board.token,
                  name: board.name,
                  etag: board.etag,
                  modified: board.modified,
                },
                request,
              );
              if (result.unchanged) {
                if (!board.initialIndexedAt)
                  throw new AppError("unexpected_not_modified", 502);
                await authDb.catalogBoard.update({
                  where: { id: board.id },
                  data: {
                    lastSuccessAt: new Date(),
                    nextFetchAt: new Date(
                      Date.now() + refreshInterval(board.id, board.jobCount),
                    ),
                    failures: 0,
                    error: null,
                  },
                });
              } else {
                const capacity = await catalogCapacity();
                const published = await publishCatalogBoard(
                  board.id,
                  result.jobs,
                  undefined,
                  undefined,
                  { allowNew: capacity.insertsAllowed },
                );
                if (published.skippedNew) insertsPaused = true;
                // Keep validators only after a complete import, so skipped
                // jobs are fetched again once space is available.
                await authDb.catalogBoard.update({
                  where: { id: board.id },
                  data: published.skippedNew
                    ? { etag: null, modified: null }
                    : { etag: result.etag, modified: result.modified },
                });
              }
              succeeded++;
            } catch (error) {
              failed++;
              const storage = isStorageFull(error);
              if (storage || !(error instanceof AppError))
                console.error("catalog_board_failed", errorCode(error));
              const backoff = Math.min(
                360,
                30 * 2 ** Math.min(board.failures, 4),
              );
              await authDb.catalogBoard
                .update({
                  where: { id: board.id },
                  data: {
                    failures: { increment: 1 },
                    error: storage
                      ? "database_storage_full"
                      : error instanceof AppError
                        ? error.code
                        : "source_unavailable",
                    nextFetchAt: new Date(Date.now() + backoff * 60_000),
                  },
                })
                .catch((e) =>
                  console.error("catalog_board_update_failed", errorCode(e)),
                );
            }
          }
        }),
      );
    }
  } finally {
    await authDb.catalogSync.update({
      where: { id: "global" },
      data: { leaseUntil: new Date(), finishedAt: new Date() },
    });
  }
  const capacity = await catalogCapacity();
  return {
    status: "completed" as const,
    checked,
    succeeded,
    failed,
    storage: {
      budgetMb: Math.round(capacity.budgetBytes / 1048576),
      usedMb: Math.round(capacity.usedBytes / 1048576),
      activeJobs: capacity.activeJobs,
      maxJobs: capacity.maxJobs,
      insertsPaused: insertsPaused || !capacity.insertsAllowed,
      pruned,
    },
  };
}

/**
 * The full-text query: the person's words (with the existing developer/engineer
 * variants) plus any related titles that are shown as "Also searching" chips.
 */
export function relatedForSearch(q: string, params: URLSearchParams) {
  if (params.get("related") === "off") return [];
  return relatedTitles(q, listParam(params, "notRelated", undefined, 20));
}
function searchText(q: string, params: URLSearchParams) {
  const related = relatedForSearch(q, params);
  return [
    smartQuery(q),
    ...related.map((t) => `"${t.replace(/"/g, "")}"`),
  ].join(" OR ");
}

export function catalogFilters(params: URLSearchParams) {
  // "-word" terms are exclusions (title-only by default), not part of the text query.
  const q = splitExclusions((params.get("q") || "").trim().slice(0, 200)).query;
  const location = (params.get("location") || "").trim().slice(0, 120);
  const employer = (params.get("employer") || "").slice(0, 120);
  const platform = params.get("platform");
  const since = params.get("since");
  const clauses = [
    Prisma.sql`j.active=true`,
    Prisma.sql`b.enabled=true`,
    Prisma.sql`b."lastSuccessAt">(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')-INTERVAL '48 hours'`,
  ];
  if (q)
    clauses.push(
      Prisma.sql`${catalogFtsSql("j")} @@ websearch_to_tsquery('simple',${searchText(q, params)})`,
    );
  for (const [term, pattern] of [
    ["C++", "(^|[^a-z0-9])c\\+\\+($|[^a-z0-9])"],
    ["C#", "(^|[^a-z0-9])c#($|[^a-z0-9])"],
    [".NET", "(^|[^a-z0-9])\\.net($|[^a-z0-9])"],
  ])
    if (!/["|():]|\bOR\b|(?:^|\s)-\w/.test(q) && hasTerm(q, term))
      clauses.push(Prisma.sql`${catalogTextSql("j")} ~* ${pattern}`);
  if (location)
    clauses.push(
      Prisma.sql`j.location ILIKE ${"%" + location.replace(/[\\%_]/g, "\\$&") + "%"}`,
    );
  if (employer) clauses.push(Prisma.sql`j.employer=${employer}`);
  if (params.get("remote") === "true") clauses.push(Prisma.sql`j.remote=true`);
  if (
    [
      "greenhouse",
      "lever",
      "lever-eu",
      "ashby",
      "workable",
      "recruitee",
    ].includes(platform || "")
  )
    clauses.push(Prisma.sql`b.platform=${platform}`);
  const hours =
    since === "1h" ? 1 : since === "24h" ? 24 : since === "7d" ? 168 : 0;
  if (hours) {
    const cutoff = new Date(Date.now() - hours * 3600_000);
    clauses.push(
      params.get("freshness") === "found"
        ? Prisma.sql`j."discoveredAfterBaseline"=true AND j."firstSeen">=${cutoff.toISOString()}::timestamp`
        : Prisma.sql`j."publishedAt">=${cutoff.toISOString()}::timestamp`,
    );
  }
  clauses.push(...facetFilterSql(params));
  // Hiding saved/applied/skipped jobs joins only this account's own rows.
  if (params.get("hide")) {
    let workspace: string | null = null;
    try {
      workspace = workspaceId();
    } catch {
      workspace = null;
    }
    if (workspace) clauses.push(...hiddenStateSql(params, workspace));
  }
  return Prisma.sql`${Prisma.join(clauses, " AND ")}`;
}
/** Searches return at most this many results (30 per page). */
export const MAX_RESULTS = 10_000;
const MAX_PAGE = Math.ceil(MAX_RESULTS / 30);
const BOARDS_CACHE_MS = 60_000;
let boardsCache: {
  at: number;
  value: Promise<
    {
      id: string;
      name: string;
      platform: string;
      jobCount: number;
      lastSuccessAt: Date | null;
      error: string | null;
    }[]
  >;
} | null = null;
/**
 * Enabled boards for catalogue stats and the company list. Shared public
 * data, cached briefly so it is not re-read on every page. Tests read it fresh.
 */
function enabledBoards() {
  const fresh =
    boardsCache &&
    Date.now() - boardsCache.at < BOARDS_CACHE_MS &&
    process.env.JOBCOMPASS_TEST !== "true";
  if (!fresh) {
    const value = authDb.catalogBoard.findMany({
      where: { enabled: true },
      select: {
        id: true,
        name: true,
        platform: true,
        jobCount: true,
        lastSuccessAt: true,
        error: true,
      },
      orderBy: { name: "asc" },
    });
    value.catch(() => {
      boardsCache = null;
    });
    boardsCache = { at: Date.now(), value };
  }
  return boardsCache!.value;
}

export async function listCatalog(
  params: URLSearchParams,
  additionalWhere?: Prisma.Sql,
  profileOverride?: Awaited<ReturnType<typeof recommendationProfile>>,
  rankingAdjustment?: Prisma.Sql,
) {
  const where = additionalWhere
    ? Prisma.sql`(${catalogFilters(params)}) AND (${additionalWhere})`
    : catalogFilters(params);
  const personalization = profileOverride || (await recommendationProfile());
  const useProfile = params.get("forYou") === "true";
  const query = splitExclusions(
    (params.get("q") || "").trim().slice(0, 200),
  ).query;
  // The indexed full-text predicate still searches descriptions. Rank short
  // title/company fields; description-only matches use the honest date tie-break.
  const relevance = Prisma.sql`ts_rank_cd(setweight(to_tsvector('simple',j.title),'A') || setweight(to_tsvector('simple',j.employer),'B'),websearch_to_tsquery('simple',${searchText(query, params)}))`;
  const requested = Number(params.get("page"));
  // Results stop at MAX_RESULTS: deeper OFFSETs cost a full sort for pages
  // nobody reads. Old deep links open the last page that exists.
  const page =
    Number.isSafeInteger(requested) && requested > 0
      ? Math.min(requested, MAX_PAGE)
      : 1;
  const dateOrder =
    params.get("sort") === "found"
      ? Prisma.sql`j."firstSeen" DESC,j.id`
      : Prisma.sql`COALESCE(j."publishedAt",CASE WHEN j."discoveredAfterBaseline" THEN j."firstSeen" END) DESC NULLS LAST,j."firstSeen" DESC,j.id`;
  const order = useProfile
    ? Prisma.sql`(${recommendationSql(personalization)} + ${rankingAdjustment || Prisma.sql`0`}) DESC,${dateOrder}`
    : query && (!params.get("sort") || params.get("sort") === "relevance")
      ? Prisma.sql`${relevance} DESC,${dateOrder}`
      : dateOrder;
  // "rank" is the ordered, counted catalogue query (ranking runs in SQL).
  const [ids, count, boards, sync] = await timed("rank", () =>
    Promise.all([
      authDb.$queryRaw<
        { id: string }[]
      >`SELECT j.id FROM "CatalogJob" j JOIN "CatalogBoard" b ON b.id=j."boardId" WHERE ${where} ORDER BY ${order} LIMIT 30 OFFSET ${(page - 1) * 30}`,
      // Counting stops just past MAX_RESULTS ("10,000+"), so broad searches
      // never count the whole catalogue.
      authDb.$queryRaw<
        { count: number }[]
      >`SELECT COUNT(*)::int AS count FROM (SELECT 1 FROM "CatalogJob" j JOIN "CatalogBoard" b ON b.id=j."boardId" WHERE ${where} LIMIT ${MAX_RESULTS + 1}) counted`,
      enabledBoards(),
      authDb.catalogSync.findUnique({
        where: { id: "global" },
        select: { startedAt: true, finishedAt: true, leaseUntil: true },
      }),
    ]),
  );
  const rows = await authDb.catalogJob.findMany({
    where: { id: { in: ids.map((j) => j.id) } },
    select: {
      id: true,
      providerId: true,
      department: true,
      description: true,
      title: true,
      employer: true,
      location: true,
      remote: true,
      employmentType: true,
      salaryText: true,
      publishedAt: true,
      firstSeen: true,
      discoveredAfterBaseline: true,
      sourceUrl: true,
      applyUrl: true,
      experienceLevel: true,
      workplace: true,
      remoteRegion: true,
      salaryMin: true,
      salaryMax: true,
      salaryCurrency: true,
      salaryPeriod: true,
      sponsorship: true,
      skillKeys: true,
      board: { select: { platform: true, lastSuccessAt: true } },
    },
  });
  const personal = await db.jobSource.findMany({
    where: { providerId: { in: rows.map((j) => j.providerId) } },
    select: {
      providerId: true,
      job: { select: { id: true, saved: { select: { jobId: true } } } },
    },
  });
  const personalById = new Map(personal.map((s) => [s.providerId, s.job]));
  const rowsById = new Map(rows.map((j) => [j.id, j]));
  const totalCapped = count[0].count > MAX_RESULTS;
  const total = Math.min(count[0].count, MAX_RESULTS);
  const recentCutoff = Date.now() - 48 * 3600_000;
  const healthy = boards.filter(
    (b) => b.lastSuccessAt && b.lastSuccessAt.valueOf() > recentCutoff,
  );
  return {
    jobs: ids.map(({ id }) => {
      const j = rowsById.get(id)!;
      const p = personalById.get(j.providerId);
      const { description, department, skillKeys, ...listing } = j;
      return {
        ...listing,
        topSkills: skillKeys.slice(0, 3),
        companionFillable: Boolean(fillTarget(j.applyUrl)),
        recommendation: recommendationReasons(
          {
            ...listing,
            searchText: catalogSearchText({
              ...j,
              description,
              department,
            }),
          },
          personalization,
        ),
        personalJobId: p?.id || null,
        saved: Boolean(p?.saved),
      };
    }),
    total,
    totalCapped,
    related: relatedForSearch(query, params),
    personalization: {
      active: useProfile,
      hasSignals: Boolean(
        personalization.titles.length || personalization.skills.length,
      ),
      ...personalization,
    },
    page,
    pages: Math.ceil(total / 30),
    stats: {
      total: healthy.reduce((n, b) => n + b.jobCount, 0),
      companies: healthy.length,
      configured: boards.length,
      failed: boards.filter((b) => b.error).length,
      lastFinishedAt: sync?.finishedAt || null,
      refreshing: Boolean(sync && sync.leaseUntil > new Date()),
    },
    employers: healthy.map((b) => b.name),
  };
}

export async function saveCatalogJob(id: string) {
  const publicJob = await authDb.catalogJob.findUnique({
    where: { id },
    include: { board: true },
  });
  if (
    !publicJob ||
    !publicJob.active ||
    !publicJob.board.enabled ||
    !publicJob.board.lastSuccessAt ||
    publicJob.board.lastSuccessAt.valueOf() < Date.now() - 48 * 3600_000
  )
    throw new AppError("listing_unavailable", 404);
  return db.$transaction(
    async (tx) => {
      await lock(tx);
      const source = await tx.jobSource.findUnique({
        where: {
          workspaceId_providerId: {
            workspaceId: workspaceId(),
            providerId: publicJob.providerId,
          },
        },
      });
      const jobId =
        source?.jobId ||
        (
          await tx.job.create({
            data: {
              title: publicJob.title,
              employer: publicJob.employer,
              location: publicJob.location,
              country: publicJob.country,
              description: publicJob.description,
              remote: publicJob.remote,
              employmentType: publicJob.employmentType,
              salaryText: publicJob.salaryText,
              publishedAt: publicJob.publishedAt,
              lastFetched: publicJob.board.lastSuccessAt!,
              workArrangement: publicJob.remote === true ? "remote" : null,
              relatedFingerprint: createHash("sha256")
                .update(
                  `${publicJob.employer}|${publicJob.title}|${publicJob.location}`.toLowerCase(),
                )
                .digest("hex"),
            },
          })
        ).id;
      if (!source)
        await tx.jobSource.create({
          data: {
            jobId,
            providerId: publicJob.providerId,
            publisher: `${publicJob.board.platform} public board`,
            sourceUrl: publicJob.sourceUrl,
            primaryUrl: normalizedUrl(publicJob.applyUrl),
            applyLinks: [
              {
                url: publicJob.applyUrl,
                publisher: publicJob.board.name,
                direct: true,
              },
            ],
          },
        });
      await tx.savedJob.upsert({
        where: { jobId },
        create: { jobId },
        update: {},
      });
      return { jobId, saved: true };
    },
    { timeout: 15_000 },
  );
}
