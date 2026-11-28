"use client";
import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/lib/error-messages";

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
};

/** Uploads get more time than a JSON write; parsing a large CV can be slow. */
export const UPLOAD_TIMEOUT_MS = 120_000;

export function api<T>(
  path: string,
  method = "GET",
  data?: unknown,
  options: ApiOptions = {},
): Promise<T> {
  return send<T>(
    path,
    {
      method,
      headers: data ? { "Content-Type": "application/json" } : undefined,
      body: data ? JSON.stringify(data) : undefined,
    },
    options.timeoutMs ?? requestTimeout(path, method),
    options.signal,
  );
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

export function useResource<T>(path: string) {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError("");
    api<T>(path)
      .then((d) => {
        if (current) setData(d);
      })
      .catch((e) => {
        if (current) setError(errorText(e));
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [path, version]);
  return { data, error, loading, refresh };
}
