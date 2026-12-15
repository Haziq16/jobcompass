// One-off, owner-approved (2026-12-15) in-place compaction of CatalogJob, so the
// database file drops below the catalogue budget and companies get their room.
//   1. Retention prune to the job cap (oldest unreferenced jobs first).
//   2. REINDEX CONCURRENTLY each index, one copy at a time. The bloated search
//      index is where the space is. No VACUUM FULL: no second copy of the table.
//      (Rewriting TOAST values was rehearsed and dropped: Postgres appends them
//      at the end of the file, because single-chunk holes are never reused.)
// Deletes run in batches of 500, each its own transaction with lock_timeout 5s
// and statement_timeout 30s (pruneCatalog); REINDEX runs with lock_timeout 5s.
// Jobs a user refers to are never touched; their count and fingerprint are
// checked before and after. Any error stops the run.
// Usage: CATALOG_DATABASE_BUDGET_MB=450 node --env-file=<env> --import=tsx scripts/compact-catalog.ts [--execute]
import { PrismaClient } from "@prisma/client";
import { authDb } from "../src/lib/db";
import {
  catalogBudget,
  pruneCatalog,
  unreferenced,
} from "../src/lib/catalog-retention";

const MB = 1048576;
// Every connection of this client starts with these limits (VACUUM, REINDEX).
const url = new URL(
  process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "",
);
url.searchParams.set(
  "options",
  "-c lock_timeout=5s -c statement_timeout=20min",
);
const pg = new PrismaClient({ datasourceUrl: url.toString() });
const rows = async <T>(sql: string, params: unknown[] = []) =>
  pg.$queryRawUnsafe<T[]>(sql, ...params);
const run = (sql: string, ...params: unknown[]) =>
  pg.$executeRawUnsafe(sql, ...params);
const round = (x: number) => Math.round(x * 10) / 10;
let stage = "connect";

async function sizes() {
  const [r] = await rows<Record<string, number>>(`
    SELECT pg_database_size(current_database())::float8 db,
      pg_total_relation_size('"CatalogJob"')::float8 catalog,
      pg_relation_size('"CatalogJob"')::float8 heap,
      pg_relation_size(reltoastrelid)::float8 toast,
      pg_indexes_size('"CatalogJob"')::float8 indexes,
      (SELECT COALESCE(SUM(pg_total_relation_size(c.oid)),0) FROM pg_class c
        WHERE c.relname LIKE 'Company%' AND c.relkind = 'r')::float8 companies,
      (SELECT count(*) FROM "CatalogJob")::int jobs
    FROM pg_class WHERE oid = '"CatalogJob"'::regclass`);
  const mb = (x: number) => `${round(x / MB)} MB`;
  return {
    database: mb(r.db),
    catalogJob: mb(r.catalog),
    heap: mb(r.heap),
    toast: mb(r.toast),
    indexes: mb(r.indexes),
    companyTables: mb(r.companies),
    catalogJobRows: r.jobs,
  };
}

/** Jobs a user refers to: count and an md5 over their full rows. */
async function protectedJobs() {
  const [r] = await authDb.$queryRaw<{ n: number; fp: string }[]>`
    SELECT count(*)::int n, md5(COALESCE(string_agg(md5(row_to_json(j)::text), '' ORDER BY j.id), '')) fp
    FROM "CatalogJob" j WHERE NOT (${unreferenced})`;
  return `${r.n} rows, md5 ${r.fp}`;
}

/** Count and order-independent md5 of every other table. */
async function otherTables() {
  const names = await rows<{ t: string }>(
    `SELECT relname t FROM pg_class WHERE relnamespace = 'public'::regnamespace
       AND relkind = 'r' AND relname <> 'CatalogJob' ORDER BY 1`,
  );
  const out: Record<string, string> = {};
  for (const { t } of names) {
    const [r] = await rows<{ n: number; fp: string }>(
      `SELECT count(*)::int n, md5(COALESCE(string_agg(h, '' ORDER BY h), '')) fp
       FROM (SELECT md5(row_to_json(x)::text) h FROM "${t}" x) s`,
    );
    out[t] = `${r.n}:${r.fp}`;
  }
  return out;
}

async function vacuum() {
  await run('VACUUM (ANALYZE) "CatalogJob"');
}

async function reindex() {
  const indexes = await rows<{ name: string }>(
    `SELECT indexrelid::regclass::text name FROM pg_index WHERE indrelid = '"CatalogJob"'::regclass`,
  );
  for (const { name } of indexes) {
    try {
      await run(`REINDEX INDEX CONCURRENTLY ${name}`);
      console.log(`reindexed ${name}`);
    } catch (error) {
      // A failed concurrent rebuild leaves an invalid copy; remove it.
      for (const { bad } of await rows<{ bad: string }>(
        `SELECT indexrelid::regclass::text bad FROM pg_index
         WHERE indrelid = '"CatalogJob"'::regclass AND NOT indisvalid`,
      ))
        await run(`DROP INDEX CONCURRENTLY IF EXISTS ${bad}`);
      throw error;
    }
  }
}

async function main() {
  if (!process.env.CATALOG_DATABASE_BUDGET_MB)
    throw new Error("Set CATALOG_DATABASE_BUDGET_MB to the hosted value");
  const budget = catalogBudget();
  console.log(
    `budget ${budget.budgetBytes / MB} MB, catalogue ${round(budget.catalogueBytes / MB)} MB, job cap ${budget.maxJobs}`,
  );
  // Connecting sometimes fails from this network on the first try; retry the
  // read-only check before any work starts.
  stage = "connect";
  for (const client of [pg, authDb])
    for (let attempt = 1; ; attempt++)
      try {
        await client.$queryRawUnsafe("SELECT 1");
        break;
      } catch (error) {
        if (attempt === 5) throw error;
      }
  stage = "measure before";
  const before = {
    sizes: await sizes(),
    protected: await protectedJobs(),
    others: await otherTables(),
  };
  console.log("before", JSON.stringify(before.sizes));
  console.log("protected jobs before:", before.protected);
  if (!process.argv.includes("--execute")) return console.log("dry run");
  stage = "prune";
  const pruned = await pruneCatalog({
    batchSize: 500,
    deadline: Date.now() + 15 * 60_000,
  });
  console.log("pruned", JSON.stringify(pruned));
  stage = "vacuum";
  await vacuum();
  stage = "reindex";
  await reindex();
  stage = "final vacuum";
  await vacuum();
  stage = "measure after";
  const after = {
    sizes: await sizes(),
    protected: await protectedJobs(),
    others: await otherTables(),
  };
  console.log("after", JSON.stringify(after.sizes));
  console.log("protected jobs after: ", after.protected);
  const changed = Object.keys(before.others).filter(
    (t) => before.others[t] !== after.others[t],
  );
  console.log(
    `other tables changed: ${changed.length ? changed.join(", ") : "none"} (of ${Object.keys(before.others).length})`,
  );
  if (after.protected !== before.protected) {
    process.exitCode = 1;
    console.error("PROTECTED JOBS CHANGED");
  }
}

main()
  .catch((error) => {
    process.exitCode = 1;
    console.error(
      `stopped at ${stage}:`,
      (error as { code?: string }).code || "",
      String((error as Error).message || "").slice(0, 160),
    );
  })
  .finally(async () => {
    await pg.$disconnect();
    await authDb.$disconnect();
  });
