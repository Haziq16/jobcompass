import { Prisma } from "@prisma/client";
import {
  educationLevels,
  experienceLevels,
  jobFunctions,
  workplaces,
} from "./job-facets";
import { catalogTextSql } from "./catalog-text";

// Search filters over the listing facts from job-facets.ts (Phase 4.2).
// A listing that does not state a value stays in the results unless the
// person asks for "only jobs that show this" with `known=<filter>`.

export const FILTER_GROUPS = [
  "experience",
  "workplace",
  "type",
  "team",
  "salary",
  "visa",
  "languages",
  "education",
] as const;
export type FilterGroup = (typeof FILTER_GROUPS)[number];

export const jobTypes = [
  "fulltime",
  "parttime",
  "contract",
  "temporary",
  "internship",
] as const;
export const PLATFORMS = [
  "greenhouse",
  "lever",
  "lever-eu",
  "ashby",
  "workable",
  "recruitee",
] as const;
const YEARLY: Record<string, number> = {
  year: 1,
  month: 12,
  week: 52,
  day: 260,
  hour: 2080,
};

/** Values from `?key=a,b` or repeated `?key=a&key=b`, limited to `allowed`. */
export function listParam<T extends string>(
  params: URLSearchParams,
  key: string,
  allowed?: readonly T[],
  max = 20,
): T[] {
  const values = params
    .getAll(key)
    .flatMap((value) => value.split(","))
    .map((value) => value.trim())
    .filter(Boolean)
    .slice(0, max);
  const unique = [...new Set(values)];
  return (
    allowed
      ? unique.filter((v) => (allowed as readonly string[]).includes(v))
      : unique
  ) as T[];
}

/** Splits "-word" terms out of the query; they become title exclusions. */
export function splitExclusions(q: string) {
  if (/["|():]|\bOR\b/.test(q)) return { query: q, excluded: [] as string[] };
  const excluded: string[] = [];
  const kept = q
    .split(/\s+/)
    .filter((word) => {
      if (/^-\S{2,}$/.test(word)) {
        excluded.push(word.slice(1));
        return false;
      }
      return true;
    })
    .join(" ");
  return { query: kept.trim(), excluded };
}

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const wholeWord = (value: string) =>
  `(^|[^a-z0-9])${escapeRegex(value.toLowerCase())}($|[^a-z0-9])`;

/** Normalised employment type in SQL: "Full-time", "FULL_TIME" → "fulltime". */
const typeSql = Prisma.raw(
  `lower(regexp_replace(coalesce(j."employmentType", ''), '[^A-Za-z]', '', 'g'))`,
);

export function facetFilterSql(params: URLSearchParams): Prisma.Sql[] {
  const clauses: Prisma.Sql[] = [];
  const known = new Set(listParam(params, "known", FILTER_GROUPS));
  const orUnknown = (
    group: FilterGroup,
    column: Prisma.Sql,
    match: Prisma.Sql,
  ) => (known.has(group) ? match : Prisma.sql`(${match} OR ${column} IS NULL)`);

  const experience = listParam(params, "experience", experienceLevels).filter(
    (v) => v !== "unknown",
  );
  if (experience.length)
    clauses.push(
      orUnknown(
        "experience",
        Prisma.sql`j."experienceLevel"`,
        Prisma.sql`j."experienceLevel" = ANY(${experience}::text[])`,
      ),
    );
  const workplace = listParam(params, "workplace", workplaces).filter(
    (v) => v !== "unknown",
  );
  if (workplace.length)
    clauses.push(
      orUnknown(
        "workplace",
        Prisma.sql`j.workplace`,
        Prisma.sql`j.workplace = ANY(${workplace}::text[])`,
      ),
    );
  const region = (params.get("region") || "").trim().slice(0, 60);
  if (region)
    clauses.push(
      Prisma.sql`(j."remoteRegion" IS NULL OR j."remoteRegion" ILIKE ${region} OR j."remoteRegion"='Worldwide')`,
    );
  const types = listParam(params, "type", jobTypes);
  if (types.length) {
    const typeMatch = Prisma.sql`(${typeSql} = ANY(${types}::text[]) OR (${typeSql} LIKE 'intern%' AND 'internship' = ANY(${types}::text[])) OR (${typeSql} IN ('contractor','freelance') AND 'contract' = ANY(${types}::text[])))`;
    clauses.push(
      known.has("type")
        ? typeMatch
        : Prisma.sql`(${typeMatch} OR ${typeSql} = '')`,
    );
  }
  const teams = listParam(params, "team", jobFunctions);
  if (teams.length)
    clauses.push(
      orUnknown(
        "team",
        Prisma.sql`j."jobFunction"`,
        Prisma.sql`j."jobFunction" = ANY(${teams}::text[])`,
      ),
    );
  const countries = listParam(params, "country", undefined, 10);
  if (countries.length)
    clauses.push(
      Prisma.sql`(j.country ILIKE ANY(${countries}::text[]) OR j.location ILIKE ANY(${countries.map((c) => `%${c.replace(/[\\%_]/g, "\\$&")}%`)}::text[]))`,
    );
  const city = (params.get("city") || "").trim().slice(0, 80);
  if (city)
    clauses.push(
      Prisma.sql`j.location ILIKE ${"%" + city.replace(/[\\%_]/g, "\\$&") + "%"}`,
    );

  // Salary: only explicit amounts in the chosen currency are compared,
  // annualised by their stated period. Other currencies count as unknown.
  const minimum = Number(params.get("salaryMin"));
  const currency = (params.get("currency") || "").toUpperCase();
  const salaryOnly = params.get("salaryOnly") === "true" || known.has("salary");
  if (salaryOnly && !(minimum > 0))
    clauses.push(Prisma.sql`j."salaryMin" IS NOT NULL`);
  if (minimum > 0 && /^[A-Z]{3}$/.test(currency)) {
    const annual = Prisma.raw(
      `coalesce(j."salaryMax", j."salaryMin") * (CASE j."salaryPeriod" ${Object.entries(
        YEARLY,
      )
        .map(([p, n]) => `WHEN '${p}' THEN ${n}`)
        .join(" ")} END)`,
    );
    const meets = Prisma.sql`(j."salaryCurrency" = ${currency} AND ${annual} >= ${minimum})`;
    clauses.push(
      salaryOnly
        ? meets
        : Prisma.sql`(${meets} OR j."salaryMin" IS NULL OR j."salaryCurrency" <> ${currency})`,
    );
  }

  // Visa: "sponsors" keeps listings that mention sponsorship (and, unless
  // strict, those that do not say); "hide-no" only removes explicit refusals.
  const visa = params.get("visa");
  if (visa === "sponsors")
    clauses.push(
      known.has("visa")
        ? Prisma.sql`j.sponsorship = 'mentions'`
        : Prisma.sql`(j.sponsorship IS NULL OR j.sponsorship = 'mentions')`,
    );
  else if (visa === "hide-no")
    clauses.push(Prisma.sql`j.sponsorship IS DISTINCT FROM 'no'`);

  // Languages I can work in: every language the listing requires is one of them.
  const languages = listParam(params, "languages", undefined, 10);
  if (languages.length)
    clauses.push(
      known.has("languages")
        ? Prisma.sql`(cardinality(j.languages) > 0 AND j.languages <@ ${languages}::text[])`
        : Prisma.sql`j.languages <@ ${languages}::text[]`,
    );
  // Education I have: the listing requires that level or lower.
  const education = params.get("education");
  const rank = educationLevels.indexOf(
    education as (typeof educationLevels)[number],
  );
  if (rank >= 0) {
    const allowed = educationLevels.slice(0, rank + 1) as string[];
    clauses.push(
      orUnknown(
        "education",
        Prisma.sql`j.education`,
        Prisma.sql`j.education = ANY(${allowed}::text[])`,
      ),
    );
  }
  const skills = listParam(params, "skills", undefined, 10).map((s) =>
    s.toLowerCase(),
  );
  if (skills.length)
    clauses.push(Prisma.sql`j."skillKeys" @> ${skills}::text[]`);
  const companies = listParam(params, "company", undefined, 20);
  if (companies.length)
    clauses.push(Prisma.sql`j.employer = ANY(${companies}::text[])`);
  const sources = listParam(params, "source", PLATFORMS);
  if (sources.length)
    clauses.push(Prisma.sql`b.platform = ANY(${sources}::text[])`);
  // "New since my last visit": jobs first found after a given time.
  const after = Date.parse(params.get("after") || "");
  if (Number.isFinite(after))
    clauses.push(
      Prisma.sql`j."firstSeen" > ${new Date(after).toISOString()}::timestamp`,
    );

  // Excluded words match the title by default, or the full text on request.
  const { excluded } = splitExclusions((params.get("q") || "").slice(0, 200));
  const exclude = [...excluded, ...listParam(params, "exclude", undefined, 10)]
    .map((word) => word.slice(0, 40))
    .filter(Boolean);
  for (const word of exclude)
    clauses.push(
      params.get("excludeIn") === "all"
        ? Prisma.sql`NOT (${catalogTextSql("j")} ~* ${wholeWord(word)})`
        : Prisma.sql`NOT (j.title ~* ${wholeWord(word)})`,
    );
  return clauses;
}

/**
 * Hides jobs this account already saved, applied to or skipped. Joins only
 * the account's own rows (`workspace` comes from the request context).
 */
export function hiddenStateSql(params: URLSearchParams, workspace: string) {
  const hide = listParam(params, "hide", [
    "saved",
    "applied",
    "skipped",
  ] as const);
  const clauses: Prisma.Sql[] = [];
  const personal = (inner: Prisma.Sql) =>
    Prisma.sql`NOT EXISTS (SELECT 1 FROM "JobSource" s JOIN "Job" x ON x.id=s."jobId" AND x."workspaceId"=s."workspaceId" WHERE s."workspaceId"=${workspace} AND s."providerId"=j."providerId" AND ${inner})`;
  if (hide.includes("saved")) {
    clauses.push(
      personal(
        Prisma.sql`EXISTS (SELECT 1 FROM "SavedJob" z WHERE z."jobId"=x.id AND z."workspaceId"=${workspace})`,
      ),
    );
    clauses.push(
      Prisma.sql`NOT EXISTS (SELECT 1 FROM "MatchDecision" d WHERE d."workspaceId"=${workspace} AND d."catalogId"=j.id AND d.state IN ('saved','queued'))`,
    );
  }
  if (hide.includes("applied"))
    clauses.push(
      personal(
        Prisma.sql`EXISTS (SELECT 1 FROM "Application" a WHERE a."jobId"=x.id AND a."workspaceId"=${workspace})`,
      ),
    );
  if (hide.includes("skipped"))
    clauses.push(
      Prisma.sql`NOT EXISTS (SELECT 1 FROM "MatchDecision" d WHERE d."workspaceId"=${workspace} AND d."catalogId"=j.id AND d.state='passed')`,
    );
  return clauses;
}
