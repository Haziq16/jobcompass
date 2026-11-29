import { Prisma } from "@prisma/client";
import { authDb, db } from "./db";
import { catalogFilters } from "./catalog";
import { AppError } from "./contracts";
import { z } from "./zod";

// Saved Discover searches (Phase 4.8). Rows go through the scoped client, so
// one account can never read, rename or delete another account's searches.

export const MAX_SAVED_SEARCHES = 25;
const NEW_COUNT_BUDGET_MS = 1500;
/** URL keys that are display state, not part of the search. */
const DROP = ["page", "job"];

export function cleanSearchQuery(query: string) {
  const params = new URLSearchParams(query.replace(/^\?/, ""));
  for (const key of DROP) params.delete(key);
  params.sort();
  return params.toString().slice(0, 2000);
}

const createSchema = z.object({
  name: z.string().trim().min(1).max(80),
  query: z.string().max(4000),
});
const updateSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().trim().min(1).max(80).optional(),
  viewed: z.literal(true).optional(),
});

/** Jobs matching the search that JobCompass first found after `since`. */
async function newSince(query: string, since: Date) {
  const params = new URLSearchParams(query);
  params.delete("after");
  params.delete("hide");
  const where = catalogFilters(params);
  const work = authDb.$queryRaw<{ count: number }[]>`
    SELECT COUNT(*)::int AS count FROM "CatalogJob" j JOIN "CatalogBoard" b ON b.id=j."boardId"
    WHERE ${where} AND j."firstSeen" > ${since.toISOString()}::timestamp`;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const result = await Promise.race([
    work.then((rows) => rows[0].count),
    new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), NEW_COUNT_BUDGET_MS);
    }),
  ]).catch(() => null);
  clearTimeout(timer);
  work.catch(() => {});
  return result;
}

export async function listSavedSearches() {
  const rows = await db.savedSearch.findMany({
    orderBy: { updatedAt: "desc" },
    take: MAX_SAVED_SEARCHES,
    select: { id: true, name: true, query: true, lastViewedAt: true },
  });
  const counts = await Promise.all(
    rows.map((row) => newSince(row.query, row.lastViewedAt)),
  );
  return rows.map((row, i) => ({ ...row, newCount: counts[i] }));
}

export async function createSavedSearch(input: unknown) {
  const data = createSchema.parse(input);
  if ((await db.savedSearch.count()) >= MAX_SAVED_SEARCHES)
    throw new AppError("saved_search_limit", 409);
  return db.savedSearch.create({
    data: {
      name: data.name,
      query: cleanSearchQuery(data.query),
    } as Prisma.SavedSearchUncheckedCreateInput,
    select: { id: true, name: true, query: true, lastViewedAt: true },
  });
}

export async function updateSavedSearch(input: unknown) {
  const data = updateSchema.parse(input);
  const result = await db.savedSearch.updateMany({
    where: { id: data.id },
    data: {
      ...(data.name ? { name: data.name } : {}),
      ...(data.viewed ? { lastViewedAt: new Date() } : {}),
    },
  });
  if (!result.count) throw new AppError("not_found", 404);
  return { ok: true };
}

export async function deleteSavedSearch(id: string) {
  const result = await db.savedSearch.deleteMany({ where: { id } });
  if (!result.count) throw new AppError("not_found", 404);
  return { ok: true };
}
