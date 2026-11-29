import { Prisma } from "@prisma/client";
import { authDb } from "./db";

// Type-ahead for Discover (Phase 4.7): titles, companies and places that
// start with what the person typed, most common first. Shared public data,
// cached briefly per prefix.

export type Suggestion = {
  kind: "title" | "company" | "place";
  value: string;
  count: number;
};
const CACHE_MS = 60_000;
const cache = new Map<string, { at: number; value: Suggestion[] }>();

export async function catalogSuggestions(
  input: string,
  field: "query" | "location" = "query",
): Promise<Suggestion[]> {
  const prefix = input.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 60);
  if (prefix.length < 2) return [];
  const key = `${field}:${prefix}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const like = prefix.replace(/[\\%_]/g, "\\$&") + "%";
  const live = Prisma.sql`j.active=true AND b.enabled=true AND b."lastSuccessAt">(CURRENT_TIMESTAMP AT TIME ZONE 'UTC')-INTERVAL '48 hours'`;
  const group = (kind: Suggestion["kind"], column: Prisma.Sql, limit: number) =>
    authDb.$queryRaw<{ value: string; count: number }[]>`
      SELECT ${column} AS value, COUNT(*)::int AS count
      FROM "CatalogJob" j JOIN "CatalogBoard" b ON b.id=j."boardId"
      WHERE ${live} AND lower(${column}) LIKE ${like}
      GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT ${limit}`.then((rows) =>
      rows.map((row) => ({ kind, ...row })),
    );
  const value =
    field === "location"
      ? await group("place", Prisma.raw("j.location"), 8)
      : (
          await Promise.all([
            group("title", Prisma.raw("j.title"), 6),
            group("company", Prisma.raw("j.employer"), 3),
          ])
        ).flat();
  if (cache.size > 1000) cache.clear();
  cache.set(key, { at: Date.now(), value });
  return value;
}
