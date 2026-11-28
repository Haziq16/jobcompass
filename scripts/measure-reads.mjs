// Local read-latency baseline for Discover List, Swipe and My Jobs.
// Uses the fictional fixture database left by `npm run test:browser`
// (jobcompass_release_test) and a production build (`npm run build`).
// It never contacts a hosted server or a paid provider.
//
//   node --env-file=.env scripts/measure-reads.mjs
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { performance } from "node:perf_hooks";

const origin = "http://127.0.0.1:3000";
const source = new URL(process.env.DATABASE_URL);
if (!["localhost", "127.0.0.1"].includes(source.hostname))
  throw new Error("Local fixture database only");
source.pathname = "/jobcompass_release_test";
const env = {
  ...process.env,
  DATABASE_URL: source.toString(),
  APP_ACCESS: "hosted",
  APP_URL: origin,
  PUBLIC_SIGNUP: "true",
  AI_MODE: "owner",
  OWNER_EMAIL: "alex@release.example",
  JOBCOMPASS_TEST: "false",
  BETTER_AUTH_SECRET:
    "local-browser-release-secret-with-more-than-32-characters",
  JOBCOMPASS_BROWSER_CHECK_ID: randomUUID(),
  JSEARCH_API_KEY: "",
  PERSONAL_AI_ENCRYPTION_KEY: "22".repeat(32),
};
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1"],
  { env, stdio: "ignore" },
);
const routes = [
  ["Discover List", "/api/catalog"],
  ["Discover List, keyword", "/api/catalog?q=Engineer"],
  ["For you", "/api/catalog?forYou=true&sort=match"],
  ["Swipe deck", "/api/matches/deck"],
  ["My Jobs, matching", "/api/job-workspace?tab=matching&page=1"],
  ["My Jobs, saved", "/api/job-workspace?tab=saved&page=1"],
];
function timing(header) {
  return Object.fromEntries(
    (header || "")
      .split(",")
      .map((part) => part.trim().match(/^(\w+);dur=([\d.]+)$/))
      .filter(Boolean)
      .map((m) => [m[1], Number(m[2])]),
  );
}
try {
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(origin + "/sign-in")).ok) break;
    } catch {
      /* still starting */
    }
    if (i > 120) throw new Error("Server did not start");
    await delay(500);
  }
  const signIn = await fetch(origin + "/api/auth/sign-in/email", {
    method: "POST",
    headers: { "content-type": "application/json", origin },
    body: JSON.stringify({
      email: "alex@release.example",
      password: "fixture-password-strong-123",
    }),
  });
  if (!signIn.ok) throw new Error(`Fixture sign-in failed: ${signIn.status}`);
  const cookie = signIn.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  const rows = [];
  for (const [name, path] of routes) {
    const samples = [];
    for (let run = 0; run < 6; run++) {
      const start = performance.now();
      const response = await fetch(origin + path, { headers: { cookie } });
      await response.arrayBuffer();
      samples.push({
        status: response.status,
        total: performance.now() - start,
        ...timing(response.headers.get("server-timing")),
      });
    }
    const warm = samples.slice(1).sort((a, b) => a.total - b.total);
    const median = warm[Math.floor(warm.length / 2)];
    rows.push({
      name,
      status: samples[0].status,
      cold: Math.round(samples[0].total),
      warmMedian: Math.round(median.total),
      warmDb: Math.round(median.db ?? NaN),
      warmRank: Math.round(median.rank ?? NaN),
      warmSerialize: Math.round(median.serialize ?? NaN),
      warmAuth: Math.round(median.auth ?? NaN),
    });
  }
  console.log(JSON.stringify(rows, null, 1));
} finally {
  server.kill();
}
