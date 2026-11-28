import { test } from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { apiError } from "../src/lib/http";
import { AppError } from "../src/lib/contracts";
import { accountRequest } from "../src/lib/account-request";
import { z } from "../src/lib/zod";
import { timed, timedJson } from "../src/lib/request-context";

function quietly<T>(action: () => T) {
  const logged: string[] = [];
  const [error, warn] = [console.error, console.warn];
  console.error = (...args: unknown[]) => void logged.push(args.join(" "));
  console.warn = console.error;
  try {
    return { result: action(), logged };
  } finally {
    console.error = error;
    console.warn = warn;
  }
}

test("connection and pool errors are a retryable database outage", async () => {
  for (const code of ["P1001", "P1002", "P1008", "P1017", "P2024"]) {
    const { result } = quietly(() => apiError({ code }));
    assert.equal(result.status, 503, code);
    assert.equal(result.headers.get("retry-after"), "5", code);
    assert.equal((await result.json()).error, "database_unavailable");
  }
  const init = new Prisma.PrismaClientInitializationError("down", "6.19.0");
  assert.equal(quietly(() => apiError(init)).result.status, 503);
});

test("unknown failures are a server error, not a database outage", async () => {
  const { result, logged } = quietly(() =>
    apiError(new TypeError("cannot read secret row text")),
  );
  assert.equal(result.status, 500);
  const body = await result.json();
  assert.equal(body.error, "server_error");
  assert.equal(result.headers.get("x-request-id"), body.requestId);
  assert.equal(result.headers.get("retry-after"), null);
  assert.ok(!logged.join(" ").includes("secret row text"));
});

test("known outcomes keep their codes and status", async () => {
  const cases: [unknown, number, string][] = [
    [new AppError("job_not_found", 404), 404, "job_not_found"],
    [new AppError("unauthenticated", 401), 401, "unauthenticated"],
    [z.string().safeParse(1).error, 400, "invalid_input"],
    [
      new Prisma.PrismaClientKnownRequestError("missing", {
        code: "P2025",
        clientVersion: "6.19.0",
      }),
      404,
      "not_found",
    ],
    [{ code: "53100" }, 507, "database_storage_full"],
  ];
  for (const [error, status, code] of cases) {
    const { result } = quietly(() => apiError(error));
    assert.equal(result.status, status, code);
    assert.equal((await result.json()).error, code);
  }
});

test("error logs carry route, code, duration and request ID only", async () => {
  const access = process.env.APP_ACCESS;
  process.env.APP_ACCESS = "local";
  const logged: string[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => void logged.push(args.join(" "));
  try {
    const response = await accountRequest(
      new Request("http://127.0.0.1/api/example?q=private-words", {
        headers: { host: "127.0.0.1:3000", "x-vercel-id": "sin1::abc-123" },
      }),
      async () => {
        throw new Error("private failure text");
      },
    );
    assert.equal(response.status, 500);
    assert.equal(response.headers.get("x-request-id"), "sin1::abc-123");
  } finally {
    console.error = original;
    process.env.APP_ACCESS = access;
  }
  assert.equal(logged.length, 1);
  assert.match(
    logged[0],
    /^api_error · GET \/api\/example · server_error · Error · \d+ms · sin1::abc-123$/,
  );
  assert.ok(!logged[0].includes("private"));
});

test("successful responses carry a request ID and Server-Timing", async () => {
  const access = process.env.APP_ACCESS;
  process.env.APP_ACCESS = "local";
  try {
    const response = await accountRequest(
      new Request("http://127.0.0.1/api/catalog", {
        headers: { host: "127.0.0.1:3000" },
      }),
      async () =>
        timedJson(await timed("db", async () => ({ jobs: [] as string[] }))),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { jobs: [] });
    assert.match(response.headers.get("x-request-id") || "", /^[\w-]{36}$/);
    const timing = response.headers.get("server-timing") || "";
    for (const name of ["auth", "db", "serialize"])
      assert.match(timing, new RegExp(`${name};dur=\\d+\\.\\d`), timing);
  } finally {
    process.env.APP_ACCESS = access;
  }
});
