import { z } from "./zod";
import { db } from "./db";
import { workspaceId } from "./workspace-context";
import { matchDeck, matchSettings, type DeckOptions } from "./matches";
import { safeUrl } from "./contracts";
import {
  applicationStages,
  collection,
  collectionCounts,
  myJobRows,
  type ApplicationStage,
  type CollectionTab,
  type MyJobRow,
} from "./my-jobs";
import type { VerdictRecord } from "./apply-verdict";

export const jobWorkspaceTabs = [
  "matching",
  "queued",
  "saved",
  "passed",
  "applied",
  "interviews",
  "offers",
  "applications",
  "removed",
  "all",
] as const;
/** Old tab names open the matching application stage. */
const legacyStage: Record<string, ApplicationStage> = {
  applied: "applied",
  interviews: "interview",
  offers: "offer",
};
export type JobWorkspaceTab = (typeof jobWorkspaceTabs)[number];
export type WorkspaceOpportunity = {
  id: string;
  source: "catalog" | "workspace";
  title: string;
  employer: string;
  location: string | null;
  status: string;
  applyUrl: string | null;
  description?: string;
  detail?: string | null;
  /** The merged My Jobs record (Phase 6) for every tab except matching. */
  myJob?: MyJobRow;
  applicationId?: string | null;
  match?: Awaited<ReturnType<typeof matchDeck>>["jobs"][number];
  verdict?: RowVerdict | null;
};
export type RowVerdict = {
  reviewId: string;
  decision: "apply" | "maybe" | "skip" | null;
  score: number | null;
  record: VerdictRecord | null;
  reviewedAt: string;
};
export const verdictFilters = ["apply", "maybe", "skip", "none"] as const;
const pageSize = 30;
type VerdictSummary = {
  reviewId: string;
  decision: RowVerdict["decision"];
  score: number | null;
  reviewedAt: string;
};
// Latest succeeded review per job decides the badge, even when it has no
// verdict. Only the stored decision/score columns are read here; the full
// verdict evidence is loaded for the rows on screen.
async function latestVerdicts() {
  const rows = await db.$queryRaw<
    {
      key: string;
      id: string;
      decision: string | null;
      score: number | null;
      createdAt: Date;
    }[]
  >`SELECT DISTINCT ON (key) key, id, "verdictDecision" AS decision, "verdictScore" AS score, "createdAt"
    FROM (SELECT ("jobSnapshot"->>'source') || ':' || ("jobSnapshot"->>'id') AS key, id, "verdictDecision", "verdictScore", "createdAt"
          FROM "AiReview" WHERE "workspaceId"=${workspaceId()} AND state='succeeded') r
    ORDER BY key, "createdAt" DESC`;
  return new Map<string, VerdictSummary>(
    rows.map((row) => [
      row.key,
      {
        reviewId: row.id,
        decision: row.decision as RowVerdict["decision"],
        score: row.score,
        reviewedAt: row.createdAt.toISOString(),
      },
    ]),
  );
}
async function verdictRecords(ids: string[]) {
  if (!ids.length) return new Map<string, VerdictRecord | null>();
  const rows = await db.aiReview.findMany({
    where: { id: { in: ids } },
    select: { id: true, verdict: true },
  });
  return new Map(
    rows.map((r) => [r.id, (r.verdict as VerdictRecord | null) || null]),
  );
}
export async function jobWorkspace(
  params: URLSearchParams,
  matchingAvailable: boolean,
) {
  const tab = z.enum(jobWorkspaceTabs).parse(params.get("tab") || "matching");
  const stage =
    legacyStage[tab] ||
    (applicationStages.includes(params.get("stage") as ApplicationStage)
      ? (params.get("stage") as ApplicationStage)
      : null);
  let cached: Promise<MyJobRow[]> | null = null;
  const mine = () => (cached ||= myJobRows());
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(10000)
    .parse(params.get("page") || 1);
  // Saved jobs and applications never wait for the matching deck (6.6): the
  // deck is only read on the Matching tab.
  const settings =
    matchingAvailable && tab === "matching" ? await matchSettings() : null;
  const merged = collectionCounts(await mine());
  const counts: Record<string, number> = {
    ...merged,
    applied: merged.applied,
    interviews: merged.interview,
    offers: merged.offer,
  };
  async function loadPage(
    pageNumber: number,
    deckOptions: DeckOptions = {},
  ): Promise<{ rows: WorkspaceOpportunity[]; total: number }> {
    if (tab === "matching") {
      if (!matchingAvailable || !settings?.preferences)
        return { rows: [], total: 0 };
      const deckParams = new URLSearchParams(params);
      deckParams.set("page", String(pageNumber));
      deckParams.delete("verdict");
      deckParams.delete("sort");
      const result = await matchDeck(deckParams, deckOptions);
      return {
        total: result.total,
        rows: result.jobs.map((job) => ({
          id: job.id,
          source: "catalog",
          title: job.title,
          employer: job.employer,
          location: job.location,
          status: "matching",
          applyUrl: safeUrl(job.applyUrl),
          description: job.summary,
          match: job,
        })),
      };
    }
    // The search box matches title, employer or place, like the old library.
    const words = (params.get("q") || "")
      .toLowerCase()
      .split(/s+/)
      .filter(Boolean);
    const rows = collection(
      await mine(),
      (legacyStage[tab] ? "applications" : tab) as CollectionTab,
      stage,
    ).filter((row) => {
      const text =
        `${row.title} ${row.employer} ${row.location || ""}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
    return {
      total: rows.length,
      rows: rows
        .slice((pageNumber - 1) * pageSize, pageNumber * pageSize)
        .map((row) => ({
          id: row.id,
          source: row.source,
          title: row.title,
          employer: row.employer,
          location: row.location,
          applyUrl: row.applyUrl,
          status: row.stage,
          applicationId: row.application?.id,
          myJob: row,
        })),
    };
  }
  const verdictFilter = params.get("verdict")
    ? z.enum(verdictFilters).parse(params.get("verdict"))
    : null;
  const sortByVerdict = params.get("sort") === "verdict";
  const verdicts = await latestVerdicts();
  // A merged row has two identities: a review may be stored against either.
  const summaryFor = (row: WorkspaceOpportunity) =>
    verdicts.get(`${row.source}:${row.id}`) ||
    (row.myJob?.catalogId && verdicts.get(`catalog:${row.myJob.catalogId}`)) ||
    (row.myJob?.jobId && verdicts.get(`workspace:${row.myJob.jobId}`)) ||
    null;
  let rows: WorkspaceOpportunity[] = [],
    total = 0,
    capped = false;
  if (!verdictFilter && !sortByVerdict) {
    const result = await loadPage(page);
    rows = result.rows;
    total = result.total;
  } else if (tab === "matching") {
    // The matching deck filters and orders by verdict inside its one ranked
    // query, instead of reading several deck pages and sorting in memory.
    const reviewed = [...verdicts]
      .filter(([key]) => key.startsWith("catalog:"))
      .map(([key, v]) => ({ id: key.slice("catalog:".length), ...v }));
    const options: DeckOptions = {};
    if (verdictFilter === "none")
      options.excludeIds = reviewed.filter((r) => r.decision).map((r) => r.id);
    else if (verdictFilter)
      options.onlyIds = reviewed
        .filter((r) => r.decision === verdictFilter)
        .map((r) => r.id);
    if (sortByVerdict)
      options.boostIds = reviewed
        .filter((r) => r.score !== null)
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
        .map((r) => r.id);
    const result = await loadPage(page, options);
    rows = result.rows;
    total = result.total;
  } else {
    // Saved, To apply and application lists are small: read up to 20 pages.
    let collected: WorkspaceOpportunity[] = [];
    let available = 0;
    for (let p = 1; p <= 20; p++) {
      const result = await loadPage(p);
      available = result.total;
      collected.push(...result.rows);
      if (!result.rows.length || collected.length >= result.total) break;
    }
    capped = collected.length < available;
    if (verdictFilter)
      collected = collected.filter((row) =>
        verdictFilter === "none"
          ? !summaryFor(row)?.decision
          : summaryFor(row)?.decision === verdictFilter,
      );
    if (sortByVerdict)
      collected.sort(
        (a, b) => (summaryFor(b)?.score ?? -1) - (summaryFor(a)?.score ?? -1),
      );
    total = collected.length;
    rows = collected.slice((page - 1) * pageSize, page * pageSize);
  }
  const records = await verdictRecords(
    rows.map((row) => summaryFor(row)?.reviewId).filter(Boolean) as string[],
  );
  rows = rows.map((row) => {
    const summary = summaryFor(row);
    return {
      ...row,
      verdict: summary
        ? { ...summary, record: records.get(summary.reviewId) || null }
        : null,
    };
  });
  return {
    tab,
    page,
    pageSize,
    rows,
    total,
    capped,
    verdictFilter,
    sortByVerdict,
    counts,
    settings,
    matchingAvailable,
  };
}
