import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

/** Per-request facts that are safe to log: never bodies, queries or user data. */
export type RequestContext = {
  route: string;
  requestId: string;
  startedAt: number;
  /** Named durations in milliseconds, sent as a Server-Timing header. */
  timings: Map<string, number>;
};

const storage = new AsyncLocalStorage<RequestContext>();

/** Vercel's request ID when present, so a bug report matches the platform logs. */
export function requestIdFrom(headers: Headers) {
  const vercel = headers.get("x-vercel-id");
  return vercel && /^[\w:.-]{1,128}$/.test(vercel) ? vercel : randomUUID();
}

export function createRequestContext(req: Request): RequestContext {
  let route = "unknown";
  try {
    route = new URL(req.url).pathname;
  } catch {
    // Keep "unknown" for a malformed URL; it is only used in logs.
  }
  return {
    route: `${req.method} ${route}`,
    requestId: requestIdFrom(req.headers),
    startedAt: performance.now(),
    timings: new Map(),
  };
}

export function withRequestContext<T>(
  context: RequestContext,
  action: () => Promise<T>,
) {
  return storage.run(context, action);
}

export function currentRequest() {
  return storage.getStore();
}

/** Measures one step (auth, db, rank, serialize) of the current request. */
export async function timed<T>(name: string, action: () => Promise<T>) {
  const context = storage.getStore();
  if (!context) return action();
  const start = performance.now();
  try {
    return await action();
  } finally {
    context.timings.set(
      name,
      (context.timings.get(name) || 0) + performance.now() - start,
    );
  }
}

/** Response.json with the encoding time recorded as "serialize". */
export function timedJson(data: unknown, init: ResponseInit = {}) {
  const start = performance.now();
  const body = JSON.stringify(data);
  const context = storage.getStore();
  if (context)
    context.timings.set(
      "serialize",
      (context.timings.get("serialize") || 0) + performance.now() - start,
    );
  const headers = new Headers(init.headers);
  if (!headers.has("content-type"))
    headers.set("content-type", "application/json");
  return new Response(body, { ...init, headers });
}

export function serverTiming(context: RequestContext) {
  return [...context.timings]
    .map(([name, ms]) => `${name};dur=${ms.toFixed(1)}`)
    .join(", ");
}
