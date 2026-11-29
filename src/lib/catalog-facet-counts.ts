import { Prisma } from "@prisma/client";
import { authDb } from "./db";
import { catalogFilters } from "./catalog";

// Counts beside each filter option for the current search (Phase 4.3). Each
// group is counted with every other filter applied but not its own, so the
// numbers say what choosing an option would show. Counts are a convenience:
// if they are slow they are dropped, never the search.

const GROUPS: Record<string, Prisma.Sql> = {
  experience: Prisma.raw(`coalesce(j."experienceLevel", 'unknown')`),
  workplace: Prisma.raw(`coalesce(j.workplace, 'unknown')`),
  team: Prisma.raw(`coalesce(j."jobFunction", 'unknown')`),
  type: Prisma.raw(
    `coalesce(nullif(lower(regexp_replace(coalesce(j."employmentType", ''), '[^A-Za-z]', '', 'g')), ''), 'unknown')`,
  ),
  visa: Prisma.raw(`coalesce(j.sponsorship, 'unknown')`),
  salary: Prisma.raw(
    `CASE WHEN j."salaryMin" IS NULL THEN 'unknown' ELSE j."salaryCurrency" END`,
  ),
};
const OWN_PARAMS: Record<string, string[]> = {
  experience: ["experience"],
  workplace: ["workplace", "region"],
  team: ["team"],
  type: ["type"],
  visa: ["visa"],
  salary: ["salaryMin", "currency", "salaryOnly"],
};
export const COUNT_BUDGET_MS = 2500;
const CACHE_MS = 60_000;
const cache = new Map<string, { at: number; value: FacetCounts | null }>();
export type FacetCounts = Record<string, Record<string, number>>;
const running = new Set<Promise<unknown>>();
/** Resolves when count queries that outlived their budget have finished. */
export async function settleFacetCounts() {
  await Promise.allSettled([...running]);
}

function withoutGroup(params: URLSearchParams, group: string) {
  const next = new URLSearchParams(params);
  for (const key of ["page", "job", "sort", "view", ...OWN_PARAMS[group]])
    next.delete(key);
  const known = (next.get("known") || "")
    .split(",")
    .filter((g) => g && g !== group);
  if (known.length) next.set("known", known.join(","));
  else next.delete("known");
  return next;
}

/** Public counts only: account-specific "hide" filters are not counted. */
export async function facetCounts(
  params: URLSearchParams,
  budgetMs = COUNT_BUDGET_MS,
): Promise<FacetCounts | null> {
  const base = new URLSearchParams(params);
  base.delete("hide");
  base.sort();
  const key = base.toString();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const work = Promise.all(
    Object.entries(GROUPS).map(async ([group, column]) => {
      const where = catalogFilters(withoutGroup(base, group));
      const rows = await authDb.$queryRaw<{ value: string; count: number }[]>`
        SELECT ${column} AS value, COUNT(*)::int AS count
        FROM "CatalogJob" j JOIN "CatalogBoard" b ON b.id=j."boardId"
        WHERE ${where} GROUP BY 1`;
      return [
        group,
        Object.fromEntries(rows.map((r) => [r.value, r.count])),
      ] as const;
    }),
  ).then((entries) => Object.fromEntries(entries) as FacetCounts);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const value = await Promise.race([
    work,
    new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), budgetMs);
    }),
  ]).catch(() => null);
  clearTimeout(timer);
  // Slow queries are allowed to finish in the background but are not awaited.
  const tracked = work.catch(() => {}).finally(() => running.delete(tracked));
  running.add(tracked);
  if (cache.size > 500) cache.clear();
  cache.set(key, { at: Date.now(), value });
  return value;
}
