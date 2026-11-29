"use client";
import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-messages";

/** Fired on window when any API call finds the session has ended. */
export const SESSION_ENDED_EVENT = "jobcompass:session-ended";

/** Deadlines for one request. AI generation routes have their own 300 s budget. */
export const READ_TIMEOUT_MS = 15_000;
export const WRITE_TIMEOUT_MS = 30_000;
export const LONG_TIMEOUT_MS = 300_000;

/**
 * A failed API call. `code` is the server's error code, or a client class
 * (`offline`, `request_timeout`, `gateway_timeout`, `server_unreachable`,
 * `invalid_response`). `message` is always readable text for people.
 */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryAfter: number | null;
  readonly requestId: string | null;
  constructor(
    code: string,
    status: number,
    options: {
      retryAfter?: number | null;
      requestId?: string | null;
      message?: string;
    } = {},
  ) {
    super(options.message || errorMessage(code));
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.retryAfter = options.retryAfter ?? null;
    this.requestId = options.requestId ?? null;
  }
}

/** The error code of anything thrown by `api()`; `request_failed` otherwise. */
export function errorCode(error: unknown) {
  return error instanceof ApiError ? error.code : "request_failed";
}

/** Readable text for anything thrown by `api()`, with optional per-screen wording. */
export function errorText(error: unknown, overrides?: Record<string, string>) {
  if (error instanceof ApiError)
    return overrides?.[error.code] ? overrides[error.code] : error.message;
  return errorMessage("request_failed");
}

export function requestTimeout(path: string, method: string) {
  if (method === "GET") return READ_TIMEOUT_MS;
  return /^ai\//.test(path) ? LONG_TIMEOUT_MS : WRITE_TIMEOUT_MS;
}

function retryAfterSeconds(response: Response) {
  const value = response.headers.get("retry-after");
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds);
  const date = Date.parse(value);
  return Number.isNaN(date)
    ? null
    : Math.max(0, Math.round((date - Date.now()) / 1000));
}

/** Classifies a reply that is not a JSON body from the JobCompass API. */
export function statusClass(status: number) {
  if (status === 401) return "unauthenticated";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 413) return "payload_too_large";
  if (status === 429) return "rate_limited";
  if (status === 504 || status === 524) return "gateway_timeout";
  if (status === 507) return "database_storage_full";
  if (status >= 500) return "server_unreachable";
  return "invalid_response";
}

function anySignal(signals: AbortSignal[]) {
  if (typeof AbortSignal.any === "function") return AbortSignal.any(signals);
  const combined = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) combined.abort();
    else
      signal.addEventListener("abort", () => combined.abort(), { once: true });
  }
  return combined.signal;
}

/** Builds an ApiError from a failed response that is read some other way (a download). */
export async function responseError(response: Response) {
  let code = statusClass(response.status);
  if ((response.headers.get("content-type") || "").includes("application/json"))
    try {
      const body = (await response.json()) as { error?: unknown };
      if (typeof body.error === "string") code = body.error;
    } catch {
      // Keep the status-based code when the body is not readable JSON.
    }
  return new ApiError(code, response.status, {
    requestId: response.headers.get("x-request-id"),
  });
}

export type ApiOptions = {
  /** Overrides the default deadline for this call. */
  timeoutMs?: number;
  /** Lets the caller cancel, for example when the screen changes. */
  signal?: AbortSignal;
  /** Reads retry once after offline/503/504 unless this is false. */
  retry?: boolean;
};

/** Uploads get more time than a JSON write; parsing a large CV can be slow. */
export const UPLOAD_TIMEOUT_MS = 120_000;

const inFlight = new Map<string, Promise<unknown>>();

/**
 * Identical reads that are already running share one request. Each caller can
 * still stop waiting with its own signal without cancelling the others.
 */
function sharedRead<T>(
  key: string,
  load: () => Promise<T>,
  signal?: AbortSignal,
) {
  let shared = inFlight.get(key) as Promise<T> | undefined;
  if (!shared) {
    shared = load().finally(() => inFlight.delete(key));
    inFlight.set(key, shared);
  }
  if (!signal) return shared;
  return new Promise<T>((resolve, reject) => {
    if (signal.aborted)
      return reject(new DOMException("Aborted", "AbortError"));
    const stop = () => reject(new DOMException("Aborted", "AbortError"));
    signal.addEventListener("abort", stop, { once: true });
    shared!
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", stop));
  });
}

export async function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
  options: ApiOptions = {},
): Promise<T> {
  if (method === "GET" && !data)
    return sharedRead(
      `${options.retry === false ? "once" : "retry"}:${options.timeoutMs ?? ""}:${path}`,
      () => readWithRetry<T>(path, options),
      options.signal,
    );
  return readWithRetry<T>(path, options, method, data);
}

async function readWithRetry<T>(
  path: string,
  options: ApiOptions,
  method = "GET",
  data?: unknown,
): Promise<T> {
  const attempt = () =>
    send<T>(
      path,
      {
        method,
        headers: data ? { "Content-Type": "application/json" } : undefined,
        body: data ? JSON.stringify(data) : undefined,
      },
      options.timeoutMs ?? requestTimeout(path, method),
      // A shared read is cancelled per caller in sharedRead(), not here.
      method === "GET" ? undefined : options.signal,
    );
  // Reads get one automatic retry after a brief outage. Writes are never
  // replayed here: see writeThenConfirm().
  if (method !== "GET" || options.retry === false) return attempt();
  try {
    return await attempt();
  } catch (error) {
    if (!isRetryableRead(error)) throw error;
    await wait(retryDelayMs(error as ApiError));
    return attempt();
  }
}

/** Sends a multipart upload with the same error handling as `api()`. */
export function apiForm<T>(
  path: string,
  form: FormData,
  options: ApiOptions = {},
): Promise<T> {
  return send<T>(
    path,
    { method: "POST", body: form },
    options.timeoutMs ?? UPLOAD_TIMEOUT_MS,
    options.signal,
  );
}

async function send<T>(
  path: string,
  init: RequestInit,
  timeoutMs: number,
  callerSignal?: AbortSignal,
): Promise<T> {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), timeoutMs);
  const signal = callerSignal
    ? anySignal([callerSignal, timeout.signal])
    : timeout.signal;
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      ...init,
      cache: "no-store",
      signal,
    });
  } catch (error) {
    clearTimeout(timer);
    // The caller cancelled: let it see an AbortError and ignore the result.
    if (callerSignal?.aborted) throw error;
    if (timeout.signal.aborted) throw new ApiError("request_timeout", 0);
    throw new ApiError("offline", 0);
  }
  const requestId =
    response.headers.get("x-request-id") || response.headers.get("x-vercel-id");
  const retryAfter = retryAfterSeconds(response);
  const json = (response.headers.get("content-type") || "").includes(
    "application/json",
  );
  let body: unknown = null;
  try {
    // Only a JSON reply is parsed. A gateway page or empty body is classified
    // by its status instead of failing with a confusing parse error.
    if (json) body = await response.json();
  } catch (error) {
    if (callerSignal?.aborted) throw error;
    if (timeout.signal.aborted) throw new ApiError("request_timeout", 0);
    body = null;
  } finally {
    clearTimeout(timer);
  }
  const result = body as {
    error?: unknown;
    message?: unknown;
    requestId?: unknown;
  } | null;
  if (!response.ok) {
    const code =
      typeof result?.error === "string"
        ? result.error
        : statusClass(response.status);
    if (code === "unauthenticated" && typeof window !== "undefined")
      window.dispatchEvent(new Event(SESSION_ENDED_EVENT));
    throw new ApiError(code, response.status, {
      retryAfter,
      requestId:
        (typeof result?.requestId === "string" && result.requestId) ||
        requestId,
    });
  }
  if (response.status === 204) return null as T;
  if (!json || body === null)
    throw new ApiError("invalid_response", response.status);
  return body as T;
}

/** Errors after which a write may or may not have reached the server. */
const uncertainCodes = new Set([
  "offline",
  "request_timeout",
  "gateway_timeout",
  "server_unreachable",
]);
export function isUncertain(error: unknown) {
  return error instanceof ApiError && uncertainCodes.has(error.code);
}

/** Read failures worth one automatic retry: offline, 503 and 504. */
export function isRetryableRead(error: unknown) {
  return (
    error instanceof ApiError &&
    (error.code === "offline" || error.status === 503 || error.status === 504)
  );
}

/** Wait before the single automatic read retry, honouring Retry-After (capped). */
export function retryDelayMs(error: ApiError) {
  if (error.retryAfter !== null) return Math.min(error.retryAfter, 10) * 1000;
  return 1000;
}

function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted)
      return reject(new DOMException("Aborted", "AbortError"));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

/**
 * A write whose reply may be lost. It is never replayed blindly: after an
 * uncertain failure, `confirm` re-reads the record. A non-null answer means the
 * write took effect; otherwise the original error is thrown so the person can
 * decide to retry.
 */
export async function writeThenConfirm<T, C>(
  write: () => Promise<T>,
  confirm: () => Promise<C | null>,
): Promise<{ result: T; confirmed: false } | { result: C; confirmed: true }> {
  try {
    return { result: await write(), confirmed: false };
  } catch (error) {
    if (!isUncertain(error)) throw error;
    let checked: C | null = null;
    try {
      checked = await confirm();
    } catch {
      throw error;
    }
    if (checked === null) throw error;
    return { result: checked, confirmed: true };
  }
}

export type ResourcePhase =
  "loading" | "slow" | "refreshing" | "ready" | "empty" | "error";

/** After this long a first load says "Still loading…" and offers Retry. */
export const SLOW_AFTER_MS = 8_000;

type ResourceState<T> = {
  /** The path the data and error belong to. */
  key: string;
  data: T | null;
  error: string;
  errorCode: string;
  loading: boolean;
};

/**
 * Loads `path` and keeps it current. When the path changes, the old request
 * is aborted and its rows are never shown as the new result. `refresh()` keeps
 * the rows on screen while it reloads.
 */
export function useResource<T>(
  path: string,
  options: { isEmpty?: (data: T) => boolean } = {},
) {
  const [state, setState] = useState<ResourceState<T>>({
    key: path,
    data: null,
    error: "",
    errorCode: "",
    loading: true,
  });
  const [version, setVersion] = useState(0);
  const [slow, setSlow] = useState(false);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    setSlow(false);
    setState((current) =>
      current.key === path
        ? { ...current, loading: true, error: "", errorCode: "" }
        : { key: path, data: null, error: "", errorCode: "", loading: true },
    );
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    api<T>(path, "GET", undefined, { signal: controller.signal })
      .then((data) =>
        setState({ key: path, data, error: "", errorCode: "", loading: false }),
      )
      .catch((e) => {
        if (controller.signal.aborted) return;
        setState((current) => ({
          ...current,
          key: path,
          error: errorText(e),
          errorCode: errorCode(e),
          loading: false,
        }));
      })
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [path, version]);
  const current = state.key === path;
  const data = current ? state.data : null;
  const error = current ? state.error : "";
  const loading = !current || state.loading;
  const phase: ResourcePhase = loading
    ? data
      ? "refreshing"
      : slow
        ? "slow"
        : "loading"
    : error
      ? "error"
      : data !== null && options.isEmpty?.(data)
        ? "empty"
        : "ready";
  return {
    data,
    error,
    errorCode: current ? state.errorCode : "",
    loading,
    phase,
    refresh,
  };
}
