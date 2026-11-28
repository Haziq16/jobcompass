import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  api,
  apiForm,
  ApiError,
  errorCode,
  errorText,
  requestTimeout,
  responseError,
} from "../src/components/workspace/client";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});
function reply(body: string | null, status: number, headers = {}) {
  globalThis.fetch = async () => new Response(body, { status, headers });
}
const json = { "content-type": "application/json" };
async function failure(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error as ApiError;
  }
  throw new Error("expected the request to fail");
}

test("an HTML gateway page is classified by status, not a JSON parse error", async () => {
  reply("<html><body>504 Gateway Timeout</body></html>", 504, {
    "content-type": "text/html",
  });
  const timeout = await failure(api("catalog"));
  assert.ok(timeout instanceof ApiError);
  assert.equal(timeout.code, "gateway_timeout");
  assert.equal(timeout.status, 504);
  assert.match(timeout.message, /took too long/);
  reply("<html>Bad gateway</html>", 502, { "content-type": "text/html" });
  assert.equal((await failure(api("catalog"))).code, "server_unreachable");
  reply(null, 500);
  assert.equal((await failure(api("catalog"))).code, "server_unreachable");
});

test("JSON errors keep their code, Retry-After and request ID", async () => {
  reply(
    JSON.stringify({ error: "database_unavailable", requestId: "r-1" }),
    503,
    {
      ...json,
      "retry-after": "5",
    },
  );
  const outage = await failure(api("catalog"));
  assert.equal(outage.code, "database_unavailable");
  assert.equal(outage.retryAfter, 5);
  assert.equal(outage.requestId, "r-1");
  assert.match(outage.message, /saved data is safe/);
  reply(JSON.stringify({ error: "database_storage_full" }), 507, json);
  assert.equal(
    (await failure(api("jobs", "POST", {}))).code,
    "database_storage_full",
  );
  reply(JSON.stringify({ error: "server_error" }), 500, {
    ...json,
    "x-request-id": "r-2",
  });
  const bug = await failure(api("jobs"));
  assert.equal(bug.code, "server_error");
  assert.equal(bug.requestId, "r-2");
  reply(JSON.stringify({ error: "daily_limit" }), 429, json);
  assert.equal(
    (await failure(api("discover", "POST", {}))).code,
    "daily_limit",
  );
  reply("Too many requests", 429, { "content-type": "text/plain" });
  assert.equal((await failure(api("catalog"))).code, "rate_limited");
});

test("an expired session says so in plain words", async () => {
  reply(JSON.stringify({ error: "unauthenticated" }), 401, json);
  const ended = await failure(api("my-jobs"));
  assert.equal(ended.code, "unauthenticated");
  assert.equal(ended.message, "Your session ended. Sign in again to continue.");
  reply("", 401);
  assert.equal((await failure(api("my-jobs"))).code, "unauthenticated");
});

test("a dropped connection is offline", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };
  const offline = await failure(api("catalog"));
  assert.equal(offline.code, "offline");
  assert.equal(errorCode(offline), "offline");
  assert.equal(errorCode(new Error("plain")), "request_failed");
});

function hang() {
  globalThis.fetch = (_url, init) =>
    new Promise((_, reject) => {
      init?.signal?.addEventListener("abort", () =>
        reject(new DOMException("aborted", "AbortError")),
      );
    });
}

test("a slow response ends at its deadline instead of spinning forever", async () => {
  hang();
  const slow = await failure(
    api("catalog", "GET", undefined, { timeoutMs: 20 }),
  );
  assert.equal(slow.code, "request_timeout");
  assert.equal(requestTimeout("catalog", "GET"), 15_000);
  assert.equal(requestTimeout("jobs", "POST"), 30_000);
  assert.equal(requestTimeout("ai/reviews", "POST"), 300_000);
});

test("a caller cancel is an AbortError, never a user-facing failure", async () => {
  hang();
  const controller = new AbortController();
  const pending = api("catalog", "GET", undefined, {
    signal: controller.signal,
  });
  controller.abort();
  const error = await failure(pending);
  assert.equal((error as unknown as DOMException).name, "AbortError");
  assert.ok(!(error instanceof ApiError));
});

test("successful replies are returned; a non-JSON success is flagged", async () => {
  reply(JSON.stringify({ ok: true }), 200, json);
  assert.deepEqual(await api("catalog"), { ok: true });
  reply(null, 204);
  assert.equal(await api("thing", "DELETE"), null);
  reply("<html>login</html>", 200, { "content-type": "text/html" });
  assert.equal((await failure(api("catalog"))).code, "invalid_response");
});

test("uploads and downloads share the same classification", async () => {
  reply(JSON.stringify({ error: "cv_too_large" }), 413, json);
  const upload = await failure(apiForm("ai/parse", new FormData()));
  assert.equal(upload.code, "cv_too_large");
  assert.equal(
    errorText(upload, { cv_too_large: "Choose a file under 3 MB." }),
    "Choose a file under 3 MB.",
  );
  const download = await responseError(
    new Response("<html>oops</html>", { status: 502 }),
  );
  assert.equal(download.code, "server_unreachable");
});
