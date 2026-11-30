import { PrismaClient } from "@prisma/client";
import { execFileSync } from "node:child_process";
const source = new URL(process.env.DATABASE_URL);
// Tests create and migrate a database next to DATABASE_URL. Never do that on a
// hosted server: only the local embedded or Docker PostgreSQL is accepted.
if (!["127.0.0.1", "localhost", "[::1]"].includes(source.hostname)) {
  console.error(
    "Refusing to run tests: DATABASE_URL must point at a local PostgreSQL (npm run db:start).",
  );
  process.exit(1);
}
const adminUrl = new URL(source);
adminUrl.pathname = "/postgres";
const db = new PrismaClient({ datasourceUrl: adminUrl.toString() });
const found =
  await db.$queryRaw`SELECT 1 FROM pg_database WHERE datname='jobcompass_test'`;
if (!found.length)
  await db.$executeRawUnsafe(
    "CREATE DATABASE jobcompass_test ENCODING 'UTF8' TEMPLATE template0 LC_COLLATE 'C' LC_CTYPE 'C'",
  );
await db.$disconnect();
source.pathname = "/jobcompass_test";
const env = {
  ...process.env,
  DATABASE_URL: source.toString(),
  JOBCOMPASS_TEST: "true",
  PUBLIC_SIGNUP: "false",
  JSEARCH_API_KEY: "",
  JSEARCH_PLAN_CONFIRMED: "false",
  PERSONAL_AI_ENCRYPTION_KEY: "11".repeat(32),
};
execFileSync(
  process.execPath,
  ["node_modules/prisma/build/index.js", "migrate", "deploy"],
  { env, stdio: "inherit" },
);
const allTests = [
  "tests/error-messages.test.ts",
  "tests/http-errors.test.ts",
  "tests/client.test.ts",
  "tests/catalog-display.test.ts",
  "tests/job-facets.test.ts",
  "tests/core.test.ts",
  "tests/upgrade.test.ts",
  "tests/direct.test.ts",
  "tests/accounts.test.ts",
  "tests/catalog.test.ts",
  "tests/catalog-retention.test.ts",
  "tests/catalog-filters.test.ts",
  "tests/matches.test.ts",
  "tests/application-memory.test.ts",
  "tests/application-filling.test.ts",
  "tests/personal-ai.test.ts",
  "tests/apply-verdict.test.ts",
  "tests/cv-personalization.test.ts",
  "tests/job-workspace.test.ts",
  "tests/my-jobs.test.ts",
  "tests/ats.test.ts",
  "tests/companies.test.ts",
  "tests/startups.test.ts",
  "tests/outreach.test.ts",
];
execFileSync(
  process.execPath,
  [
    "--import=tsx",
    "--test",
    "--test-concurrency=1",
    // `node scripts/test.mjs tests/x.test.ts` runs just those files.
    ...(process.argv.length > 2 ? process.argv.slice(2) : allTests),
  ],
  { env, stdio: "inherit" },
);
