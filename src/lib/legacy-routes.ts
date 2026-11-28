export type SearchParams = Record<string, string | string[] | undefined>;

/**
 * Builds the target URL for a moved page, keeping the visitor's query
 * parameters so old bookmarks open the equivalent view. `drop` removes
 * parameters that only meant something on the old page; `set` adds or
 * replaces parameters the new page needs.
 */
export function legacyRedirect(
  target: string,
  params: SearchParams,
  drop: string[] = [],
  set: Record<string, string> = {},
) {
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (drop.includes(key) || key in set || value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value])
      next.append(key, item);
  }
  for (const [key, value] of Object.entries(set)) next.set(key, value);
  const query = next.toString();
  return query ? `${target}?${query}` : target;
}
