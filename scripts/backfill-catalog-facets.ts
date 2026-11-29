// One-off backfill of listing facets (Phase 4.1) in small batches, inside the
// catalogue storage budget. Never changes firstSeen, content dates or text.
// Usage: node --env-file=.env --import=tsx scripts/backfill-catalog-facets.ts --execute
// Run against a hosted database only with the owner's go-ahead.
import { authDb } from "../src/lib/db";
import { FACETS_VERSION, facetColumns } from "../src/lib/job-facets";
import { catalogBudget } from "../src/lib/catalog-retention";

async function main() {
  if (!process.argv.includes("--execute"))
    throw new Error("Review the environment and pass --execute");
  const { budgetBytes } = catalogBudget();
  let updated = 0;
  let lastVacuum = 0;
  for (;;) {
    const size = await authDb.$queryRaw<
      { bytes: bigint }[]
    >`SELECT pg_database_size(current_database()) AS bytes`;
    // Stop with headroom: dead tuples from updates need space until vacuumed.
    if (Number(size[0].bytes) > budgetBytes * 0.92)
      throw new Error("Storage reserve reached; facets backfill paused");
    const rows = await authDb.$queryRaw<
      {
        id: string;
        hash: string;
        title: string;
        description: string | null;
        department: string | null;
        location: string | null;
        remote: boolean | null;
        salaryText: string | null;
        employmentType: string | null;
      }[]
    >`SELECT id,hash,title,description,department,location,remote,"salaryText","employmentType" FROM "CatalogJob" WHERE "facetsVersion"<${FACETS_VERSION} OR "facetsHash" IS DISTINCT FROM hash ORDER BY id LIMIT 300`;
    if (!rows.length) break;
    const data = JSON.stringify(
      rows.map((row) => ({ id: row.id, hash: row.hash, ...facetColumns(row) })),
    );
    updated += await authDb.$executeRaw`
      UPDATE "CatalogJob" j SET
        "experienceLevel"=s."experienceLevel","yearsMin"=s."yearsMin","yearsMax"=s."yearsMax",
        "workplace"=s.workplace,"remoteRegion"=s."remoteRegion","salaryMin"=s."salaryMin","salaryMax"=s."salaryMax",
        "salaryCurrency"=s."salaryCurrency","salaryPeriod"=s."salaryPeriod","sponsorship"=s.sponsorship,
        "sponsorshipEvidence"=s."sponsorshipEvidence","languages"=coalesce(s.languages,ARRAY[]::text[]),
        "education"=s.education,"jobFunction"=s."jobFunction","facetsVersion"=s."facetsVersion","facetsHash"=s.hash
      FROM jsonb_to_recordset(${data}::jsonb) AS s(
        id text,hash text,"experienceLevel" text,"yearsMin" int,"yearsMax" int,workplace text,"remoteRegion" text,
        "salaryMin" float8,"salaryMax" float8,"salaryCurrency" text,"salaryPeriod" text,sponsorship text,
        "sponsorshipEvidence" text,languages text[],education text,"jobFunction" text,"facetsVersion" int
      ) WHERE j.id=s.id AND j.hash=s.hash`;
    if (updated - lastVacuum >= 5000) {
      await authDb.$executeRawUnsafe('VACUUM (ANALYZE) "CatalogJob"');
      lastVacuum = updated;
      console.log(JSON.stringify({ updated }));
    }
  }
  console.log(JSON.stringify({ updated, done: true }));
}
main().finally(() => authDb.$disconnect());
