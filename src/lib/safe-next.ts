/**
 * A same-site path to return to after signing in. Anything else (another
 * origin, a protocol-relative URL, backslashes) falls back to Discover.
 */
export function safeNextPath(value: unknown, fallback = "/discover") {
  if (typeof value !== "string" || value.length > 500) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  // Backslashes and control characters can turn a path into another origin.
  if ([...value].some((c) => c === "\\" || c.charCodeAt(0) < 32))
    return fallback;
  if (value.startsWith("/sign-in") || value.startsWith("/sign-up"))
    return fallback;
  return value;
}

export function signInHref(path: string) {
  const next = safeNextPath(path, "");
  return next ? `/sign-in?next=${encodeURIComponent(next)}` : "/sign-in";
}
