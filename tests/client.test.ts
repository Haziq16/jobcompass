import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  api,
  isUncertain,
  writeThenConfirm,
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
  const timeout = await failure(
    api("catalog", "GET", undefined, { retry: false }),
  );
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
  const outage = await failure(
    api("catalog", "GET", undefined, { retry: false }),
  );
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
  const offline = await failure(
    api("catalog", "GET", undefined, { retry: false }),
  );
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
  const pending = api("catalog?cancelled", "GET", undefined, {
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

test("a read retries once after a brief outage, honouring Retry-After", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return calls === 1
      ? new Response(JSON.stringify({ error: "database_unavailable" }), {
          status: 503,
          headers: { ...json, "retry-after": "0" },
        })
      : new Response(JSON.stringify({ rows: 1 }), {
          status: 200,
          headers: json,
        });
  };
  assert.deepEqual(await api("catalog"), { rows: 1 });
  assert.equal(calls, 2);
  calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({ error: "database_unavailable" }), {
      status: 503,
      headers: { ...json, "retry-after": "0" },
    });
  };
  assert.equal((await failure(api("catalog"))).code, "database_unavailable");
  assert.equal(calls, 2, "only one automatic retry");
});

test("writes and non-transient reads are never replayed automatically", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new TypeError("Failed to fetch");
  };
  await failure(api("catalog/abc", "POST"));
  assert.equal(calls, 1);
  calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({ error: "server_error" }), {
      status: 500,
      headers: json,
    });
  };
  await failure(api("catalog"));
  assert.equal(calls, 1);
});

test("a save whose reply is lost is confirmed by re-reading, not replayed", async () => {
  const requests: string[] = [];
  globalThis.fetch = async (url, init) => {
    requests.push(`${init?.method} ${url}`);
    if (init?.method === "POST") throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify({ saved: true, personalJobId: "j1" }), {
      status: 200,
      headers: json,
    });
  };
  const outcome = await writeThenConfirm(
    () => api<{ jobId: string }>("catalog/abc", "POST"),
    async () => {
      const state = await api<{ saved: boolean; personalJobId: string }>(
        "catalog/abc",
      );
      return state.saved ? { jobId: state.personalJobId } : null;
    },
  );
  assert.deepEqual(outcome, { result: { jobId: "j1" }, confirmed: true });
  assert.deepEqual(requests, ["POST /api/catalog/abc", "GET /api/catalog/abc"]);
  // If the re-read shows it did not take effect, the original error stands.
  globalThis.fetch = async (_url, init) => {
    if (init?.method === "POST") throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify({ saved: false }), {
      status: 200,
      headers: json,
    });
  };
  const lost = await failure(
    writeThenConfirm(
      () => api("catalog/abc", "POST"),
      async () => null,
    ),
  );
  assert.equal(lost.code, "offline");
  assert.ok(isUncertain(lost));
  // A clear refusal is reported as-is, without a confirming read.
  let reads = 0;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: "listing_unavailable" }), {
      status: 404,
      headers: json,
    });
  const refused = await failure(
    writeThenConfirm(
      () => api("catalog/abc", "POST"),
      async () => {
        reads++;
        return null;
      },
    ),
  );
  assert.equal(refused.code, "listing_unavailable");
  assert.equal(reads, 0);
});

test("identical reads in flight share one request; a cancel only stops that caller", async () => {
  let calls = 0;
  let release: (r: Response) => void = () => {};
  globalThis.fetch = () => {
    calls++;
    return new Promise<Response>((resolve) => {
      release = resolve;
    });
  };
  const first = api<{ n: number }>("job-workspace?tab=saved");
  const controller = new AbortController();
  const second = api<{ n: number }>(
    "job-workspace?tab=saved",
    "GET",
    undefined,
    {
      signal: controller.signal,
    },
  );
  const third = api<{ n: number }>("job-workspace?tab=saved");
  controller.abort();
  await assert.rejects(second, { name: "AbortError" });
  release(
    new Response(JSON.stringify({ n: 1 }), { status: 200, headers: json }),
  );
  assert.deepEqual(await first, { n: 1 });
  assert.deepEqual(await third, { n: 1 });
  assert.equal(calls, 1);
  // Writes are never shared.
  globalThis.fetch = async () => {
    calls++;
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: json,
    });
  };
  await Promise.all([api("jobs", "POST", {}), api("jobs", "POST", {})]);
  assert.equal(calls, 3);
});
