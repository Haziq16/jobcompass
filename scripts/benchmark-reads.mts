// Phase 5.1 benchmark: a production-size synthetic catalogue (~80k jobs on
// 3,000 boards) plus one account's private records, in a separate LOCAL
// database (jobcompass_bench). Times each read (first run and warm median)
// and prints EXPLAIN (ANALYZE, BUFFERS) summaries for the main SQL.
//   node --env-file=.env --import=tsx scripts/benchmark-reads.mts [--reseed] [--explain]
// Never contacts a hosted server or a paid provider.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";

const source = new URL(process.env.DATABASE_URL || "");
if (!["localhost", "127.0.0.1"].includes(source.hostname))
  throw new Error("Local database only");
const admin = new URL(source);
admin.pathname = "/postgres";
source.pathname = "/jobcompass_bench";
process.env.DATABASE_URL = source.toString();
process.env.APP_ACCESS = "local";
process.env.JOBCOMPASS_TEST = "true";

const { PrismaClient, Prisma } = await import("@prisma/client");
const adminDb = new PrismaClient({ datasourceUrl: admin.toString() });
if (
  !(
    (await adminDb.$queryRaw`SELECT 1 FROM pg_database WHERE datname='jobcompass_bench'`) as unknown[]
  ).length
)
  await adminDb.$executeRawUnsafe(
    "CREATE DATABASE jobcompass_bench ENCODING 'UTF8' TEMPLATE template0 LC_COLLATE 'C' LC_CTYPE 'C'",
  );
await adminDb.$disconnect();
execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
  env: process.env,
  stdio: "pipe",
});

const { authDb, db } = await import("../src/lib/db");
const { inWorkspace } = await import("../src/lib/workspace-context");
const catalog = await import("../src/lib/catalog");
const { facetColumns } = await import("../src/lib/job-facets");
const { catalogSkillKeys, CATALOG_SKILL_VERSION } = await import("../src/lib/catalog-skill-signals");
const { catalogSearchText } = await import("../src/lib/catalog-text");
const { facetCounts } = await import("../src/lib/catalog-facet-counts");
const { catalogSuggestions } = await import("../src/lib/catalog-suggest");
const { matchDeck, saveMatchSettings } = await import("../src/lib/matches");
const { matchPreferencesSchema } = await import("../src/lib/match-contracts");
const { jobWorkspace } = await import("../src/lib/job-workspace");
const { recommendationSql, recommendationProfile } = await import(
  "../src/lib/job-recommendations"
);

const JOBS = 80_000;
const BOARDS = 3_000;
const WORKSPACE = "bench";
const titles = [
  "Software Engineer", "Senior Software Engineer", "Staff Engineer", "Data Analyst",
  "Data Scientist", "Product Manager", "Product Designer", "Account Executive",
  "Customer Success Manager", "Marketing Manager", "Recruiter", "Accountant",
  "Registered Nurse", "Care Assistant", "Chef", "Warehouse Associate",
  "Operations Manager", "Sales Development Representative", "DevOps Engineer",
  "Frontend Developer", "Backend Engineer", "Financial Analyst", "Paralegal",
  "Teacher", "Electrician", "Junior Software Engineer", "Engineering Manager",
  "Head of Marketing", "Software Engineering Intern", "Graduate Data Analyst",
];
const places = [
  "London, UK", "Berlin, Germany", "New York, NY", "San Francisco, CA", "Singapore",
  "Remote - EU", "Remote - US", "Toronto, Canada", "Paris, France", "Sydney, Australia",
  "Bangalore, India", "Amsterdam, Netherlands", "Austin, TX", "Dublin, Ireland", "Remote",
];
const platforms = ["greenhouse", "lever", "ashby", "workable", "recruitee"];
const words =
  "team product customers platform build scale reliable services collaborate design data analytics growth support operations quality delivery mentor ownership impact roadmap stakeholders process improve experience learning culture benefits inclusive flexible office remote hybrid travel compliance security cloud kotlin python typescript java sql react kubernetes aws excel salesforce figma".split(
    " ",
  );
function rand(seed: number) {
  let x = seed || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 1_000_000) / 1_000_000;
  };
}
function description(i: number) {
  const r = rand(i + 7);
  const sentences: string[] = [];
  const length = 18 + Math.floor(r() * 22);
  for (let s = 0; s < length; s++) {
    const n = 8 + Math.floor(r() * 10);
    sentences.push(
      Array.from({ length: n }, () => words[Math.floor(r() * words.length)]).join(" ") + ".",
    );
  }
  if (r() < 0.35) sentences.push(`You have ${1 + Math.floor(r() * 9)}+ years of experience.`);
  if (r() < 0.3)
    sentences.push(
      `The salary range is $${60 + Math.floor(r() * 120)},000 - $${190 + Math.floor(r() * 80)},000 per year.`,
    );
  if (r() < 0.08) sentences.push("We are unable to sponsor visas for this role.");
  if (r() < 0.05) sentences.push("Visa sponsorship is available.");
  if (r() < 0.2) sentences.push("This is a hybrid role with three days a week in the office.");
  return sentences.join(" ");
}

async function seed() {
  console.error("seeding…");
  await authDb.$executeRawUnsafe(
    'TRUNCATE TABLE "CatalogBoard","CatalogJob","CatalogSync","Job","Profile","MatchPreferences","MatchDecision","AiReview","SavedSearch" CASCADE',
  );
  const now = new Date();
  await authDb.catalogBoard.createMany({
    data: Array.from({ length: BOARDS }, (_, b) => ({
      id: `bench-${b}`,
      platform: platforms[b % platforms.length],
      token: `bench-${b}`,
      name: `Company ${b}`,
      jobCount: Math.ceil(JOBS / BOARDS),
      lastSuccessAt: now,
      initialIndexedAt: now,
    })),
  });
  await authDb.catalogSync.create({ data: { id: "global", finishedAt: now } });
  for (let start = 0; start < JOBS; start += 1000) {
    await authDb.catalogJob.createMany({
      data: Array.from({ length: Math.min(1000, JOBS - start) }, (_, k) => {
        const i = start + k;
        const r = rand(i + 1);
        const title = titles[i % titles.length];
        const location = places[Math.floor(r() * places.length)];
        const text = description(i);
        const hash = `bench-${i}`;
        return {
          id: createHash("sha256").update(`bench-job-${i}`).digest("hex"),
          boardId: `bench-${i % BOARDS}`,
          providerId: `bench-job-${i}`,
          title,
          employer: `Company ${i % BOARDS}`,
          location,
          remote: location.startsWith("Remote"),
          employmentType: r() < 0.85 ? "Full-time" : "Contract",
          description: text,
          publishedAt: new Date(now.valueOf() - Math.floor(r() * 60 * 24) * 3600_000),
          firstSeen: new Date(now.valueOf() - Math.floor(r() * 60 * 24) * 3600_000),
          sourceUrl: `https://boards.example/${i}`,
          applyUrl: `https://boards.example/${i}/apply`,
          hash,
          // Same derived keys the refresh and skills backfill store in production.
          skillKeys: catalogSkillKeys(catalogSearchText({ title, employer: `Company ${i % BOARDS}`, location, description: text })),
          skillKeysVersion: CATALOG_SKILL_VERSION,
          skillKeysHash: hash,
          ...facetColumns({ title, description: text, location, remote: location.startsWith("Remote") }),
          facetsHash: hash,
        };
      }),
    });
    if (start % 20000 === 0) console.error(`  ${start} jobs`);
  }
  await inWorkspace(WORKSPACE, async () => {
    await db.profile.create({
      data: {
        id: WORKSPACE,
        titles: ["Software Engineer", "Data Analyst"],
        skills: ["Kotlin", "Python", "SQL"],
        cvText: "Software engineer with Python, Kotlin and SQL experience building data platforms.",
      } as never,
    });
    await saveMatchSettings(
      matchPreferencesSchema.parse({
        titles: ["Software Engineer"],
        skills: ["Python"],
        locations: [],
        reviewed: true,
      }),
      0,
    );
    const ids = await authDb.catalogJob.findMany({ select: { id: true, title: true, employer: true }, take: 300, orderBy: { id: "asc" } });
    for (const job of ids) await catalog.saveCatalogJob(job.id);
    for (const [n, job] of ids.slice(0, 200).entries())
      await db.aiReview.create({
        data: {
          requestKey: `bench-${n}`,
          fingerprint: `bench-${n}`,
          provider: "openai",
          model: "fixture",
          jobSnapshot: { source: "catalog", id: job.id, title: job.title, employer: job.employer },
          resumeSnapshot: "fixture",
          state: "succeeded",
          checks: {},
          verdictDecision: ["apply", "maybe", "skip"][n % 3],
          verdictScore: ((n * 37) % 50) / 10,
          verdict: { decision: ["apply", "maybe", "skip"][n % 3], reasons: ["fixture"] },
        } as never,
      });
  });
  await authDb.$executeRawUnsafe('VACUUM (ANALYZE) "CatalogJob"');
}

if (process.argv.includes("--reseed") || (await authDb.catalogJob.count()) < JOBS) await seed();

const cases: [string, () => Promise<unknown>][] = [
  ["List: unfiltered", () => catalog.listCatalog(new URLSearchParams())],
  ["List: keyword + location", () => catalog.listCatalog(new URLSearchParams("q=engineer&location=London"))],
  ["List: deep page 2,000", () => catalog.listCatalog(new URLSearchParams("page=2000"))],
  ["List: For you", () => catalog.listCatalog(new URLSearchParams("forYou=true&sort=match"))],
  ["List: experience + salary", () => catalog.listCatalog(new URLSearchParams("experience=senior&salaryMin=120000&currency=USD"))],
  ["List: visa + workplace + hide saved", () => catalog.listCatalog(new URLSearchParams("visa=hide-no&workplace=remote&hide=saved,applied"))],
  ["List: excluded word", () => catalog.listCatalog(new URLSearchParams("q=engineer -senior"))],
  ["Facet counts: unfiltered", () => facetCounts(new URLSearchParams(`bench=${Math.random()}`), 60_000)],
  ["Facet counts: keyword", () => facetCounts(new URLSearchParams(`q=analyst&bench=${Math.random()}`), 60_000)],
  ["Type-ahead: 'sof'", () => catalogSuggestions(`sof${" ".repeat(Math.floor(Math.random() * 3))}`)],
  ["Swipe deck", () => matchDeck(new URLSearchParams())],
  ["My Jobs: matching", () => jobWorkspace(new URLSearchParams("tab=matching"), true)],
  ["My Jobs: saved", () => jobWorkspace(new URLSearchParams("tab=saved"), true)],
  ["My Jobs: verdict filter", () => jobWorkspace(new URLSearchParams("tab=matching&verdict=apply"), true)],
  ["My Jobs: verdict sort", () => jobWorkspace(new URLSearchParams("tab=matching&sort=verdict"), true)],
];
const results: Record<string, unknown>[] = [];
for (const [name, run] of cases) {
  const times: number[] = [];
  for (let i = 0; i < 6; i++) {
    const start = performance.now();
    await inWorkspace(WORKSPACE, run);
    times.push(performance.now() - start);
  }
  const warm = times.slice(1).sort((a, b) => a - b);
  results.push({ read: name, firstMs: Math.round(times[0]), warmMedianMs: Math.round(warm[2]), warmMaxMs: Math.round(warm[4]) });
}
console.table(results);

if (process.argv.includes("--explain")) {
  const explain = async (name: string, query: InstanceType<typeof Prisma.Sql>) => {
    const rows = await authDb.$queryRaw<{ "QUERY PLAN": unknown }[]>`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${query}`;
    const plan = (rows[0]["QUERY PLAN"] as { Plan: Record<string, unknown>; "Execution Time": number }[])[0];
    const nodes: string[] = [];
    const walk = (node: Record<string, unknown>) => {
      nodes.push(`${node["Node Type"]}${node["Index Name"] ? `(${node["Index Name"]})` : ""}`);
      for (const child of (node.Plans as Record<string, unknown>[]) || []) walk(child);
    };
    walk(plan.Plan);
    console.log(`${name}: ${plan["Execution Time"].toFixed(1)} ms · shared hit ${plan.Plan["Shared Hit Blocks"]} read ${plan.Plan["Shared Read Blocks"]} · ${[...new Set(nodes)].join(" > ")}`);
  };
  const from = Prisma.sql`FROM "CatalogJob" j JOIN "CatalogBoard" b ON b.id=j."boardId"`;
  const order = Prisma.sql`ORDER BY COALESCE(j."publishedAt",CASE WHEN j."discoveredAfterBaseline" THEN j."firstSeen" END) DESC NULLS LAST,j."firstSeen" DESC,j.id`;
  const where = (q: string) => catalog.catalogFilters(new URLSearchParams(q));
  await explain("ids unfiltered", Prisma.sql`SELECT j.id ${from} WHERE ${where("")} ${order} LIMIT 30`);
  await explain("count unfiltered", Prisma.sql`SELECT COUNT(*) ${from} WHERE ${where("")}`);
  await explain("ids keyword+location", Prisma.sql`SELECT j.id ${from} WHERE ${where("q=engineer&location=London")} ${order} LIMIT 30`);
  await explain("count keyword+location", Prisma.sql`SELECT COUNT(*) ${from} WHERE ${where("q=engineer&location=London")}`);
  await explain("ids deep offset 60k", Prisma.sql`SELECT j.id ${from} WHERE ${where("")} ${order} LIMIT 30 OFFSET 59970`);
  await explain("ids experience+salary", Prisma.sql`SELECT j.id ${from} WHERE ${where("experience=senior&salaryMin=120000&currency=USD")} ${order} LIMIT 30`);
  await explain("type-ahead prefix", Prisma.sql`SELECT j.title, COUNT(*) ${from} WHERE j.active AND lower(j.title) LIKE 'sof%' GROUP BY 1 ORDER BY 2 DESC LIMIT 6`);
  const profile = await inWorkspace(WORKSPACE, () => recommendationProfile());
  await explain("ids For you", Prisma.sql`SELECT j.id ${from} WHERE ${where("")} ORDER BY ${recommendationSql(profile)} DESC, j."firstSeen" DESC LIMIT 30`);
}
await authDb.$disconnect();
