import { test, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { authDb, db } from "../src/lib/db";
import { inWorkspace } from "../src/lib/workspace-context";
import { parseCatalog } from "../src/lib/catalog-provider";
import {
  listCatalog,
  publishCatalogBoard,
  saveCatalogJob,
} from "../src/lib/catalog";
import { splitExclusions } from "../src/lib/catalog-facet-filters";
import {
  facetCounts,
  settleFacetCounts,
} from "../src/lib/catalog-facet-counts";
import { catalogSuggestions } from "../src/lib/catalog-suggest";
import { relatedTitles } from "../src/data/title-synonyms";
import {
  createSavedSearch,
  deleteSavedSearch,
  listSavedSearches,
  updateSavedSearch,
} from "../src/lib/saved-searches";
if (
  process.env.JOBCOMPASS_TEST !== "true" ||
  !process.env.DATABASE_URL?.includes("/jobcompass_test")
)
  throw new Error("Test database only");

const board = {
  id: "greenhouse:facets",
  platform: "greenhouse" as const,
  token: "facets",
  name: "Facet Fixture",
};
const listings: [number, string, string, string][] = [
  [
    1,
    "Senior Software Engineer",
    "London, UK (Hybrid)",
    "5+ years of experience. The salary range is £60,000 - £70,000 per year. We are unable to sponsor visas.",
  ],
  [
    2,
    "Junior Data Analyst",
    "Remote - EU",
    "Pay range $25 - $30 per hour. Visa sponsorship is available. Fluent German is required.",
  ],
  [
    3,
    "Product Designer",
    "Berlin, Germany",
    "Design calm tools. A Master's degree is required.",
  ],
  [
    4,
    "Senior Nurse",
    "Leeds, UK",
    "This is an on-site role. Salary €5,000 - €6,000 per month.",
  ],
  [
    5,
    "Software Engineering Intern",
    "New York, NY",
    "A summer internship for students.",
  ],
];
const ids = new Map<number, string>();
beforeEach(async () => {
  process.env.APP_ACCESS = "local";
  await authDb.$executeRawUnsafe(
    'TRUNCATE TABLE "CatalogBoard", "CatalogJob", "CatalogSync", "Job", "MatchDecision", "SavedSearch" CASCADE',
  );
  await authDb.catalogBoard.create({ data: board });
  const jobs = parseCatalog(
    {
      jobs: listings.map(([id, title, location, content]) => ({
        id,
        title,
        absolute_url: `https://jobs.example/facets/${id}`,
        location: { name: location },
        content,
        updated_at: new Date().toISOString(),
      })),
    },
    board,
  );
  await publishCatalogBoard(board.id, jobs);
  for (const job of await authDb.catalogJob.findMany())
    ids.set(Number(job.providerId.split(":").pop()), job.id);
});
after(() => db.$disconnect());

async function titles(query: string, workspace = "alice") {
  const result = await inWorkspace(workspace, () =>
    listCatalog(new URLSearchParams(query)),
  );
  return result.jobs.map((job: { title: string }) => job.title).sort();
}

test("refresh stores facts worked out from each listing", async () => {
  const rows = await authDb.catalogJob.findMany({ orderBy: { title: "asc" } });
  const byTitle = Object.fromEntries(rows.map((row) => [row.title, row]));
  const engineer = byTitle["Senior Software Engineer"];
  assert.equal(engineer.experienceLevel, "senior");
  assert.equal(engineer.workplace, "hybrid");
  assert.equal(engineer.salaryCurrency, "GBP");
  assert.equal(engineer.salaryMin, 60000);
  assert.equal(engineer.sponsorship, "no");
  assert.match(engineer.sponsorshipEvidence || "", /unable to sponsor/);
  const analyst = byTitle["Junior Data Analyst"];
  assert.equal(analyst.remoteRegion, "Europe");
  assert.deepEqual(analyst.languages, ["German"]);
  assert.equal(analyst.salaryPeriod, "hour");
  assert.equal(byTitle["Product Designer"].experienceLevel, null);
  assert.equal(byTitle["Product Designer"].education, "master");
  assert.ok(
    rows.every((row) => row.facetsVersion >= 1 && row.facetsHash === row.hash),
  );
});

test("unknown values stay unless the person asks for listings that show them", async () => {
  assert.deepEqual(await titles("experience=senior"), [
    "Product Designer",
    "Senior Nurse",
    "Senior Software Engineer",
  ]);
  assert.deepEqual(await titles("experience=senior&known=experience"), [
    "Senior Nurse",
    "Senior Software Engineer",
  ]);
  assert.deepEqual(await titles("workplace=remote&known=workplace"), [
    "Junior Data Analyst",
  ]);
  assert.deepEqual(await titles("team=engineering&known=team"), [
    "Senior Software Engineer",
    "Software Engineering Intern",
  ]);
});

test("sponsorship negations never count as sponsoring", async () => {
  assert.ok(
    !(await titles("visa=sponsors")).includes("Senior Software Engineer"),
  );
  assert.deepEqual(await titles("visa=sponsors&known=visa"), [
    "Junior Data Analyst",
  ]);
  assert.ok(
    !(await titles("visa=hide-no")).includes("Senior Software Engineer"),
  );
});

test("salary compares one currency, annualised by its stated period", async () => {
  // £60–70k a year; $25–30/hour is $62,400 a year; €5–6k a month is €72k.
  assert.deepEqual(
    await titles("salaryMin=65000&currency=GBP&salaryOnly=true"),
    ["Senior Software Engineer"],
  );
  assert.deepEqual(
    await titles("salaryMin=60000&currency=USD&salaryOnly=true"),
    ["Junior Data Analyst"],
  );
  assert.deepEqual(
    await titles("salaryMin=80000&currency=EUR&salaryOnly=true"),
    [],
  );
  assert.deepEqual(
    await titles("salaryMin=70000&currency=EUR&salaryOnly=true"),
    ["Senior Nurse"],
  );
  // Without "only with salary", unknown and other-currency pay stay visible.
  assert.equal((await titles("salaryMin=500000&currency=GBP")).length, 4);
});

test("languages, education, city and excluded words", async () => {
  assert.ok(
    !(await titles("languages=English")).includes("Junior Data Analyst"),
  );
  assert.ok(
    (await titles("languages=English,German")).includes("Junior Data Analyst"),
  );
  assert.ok(!(await titles("education=bachelor")).includes("Product Designer"));
  assert.deepEqual(await titles("city=Leeds"), ["Senior Nurse"]);
  assert.deepEqual(await titles("q=-senior"), [
    "Junior Data Analyst",
    "Product Designer",
    "Software Engineering Intern",
  ]);
  assert.deepEqual(await titles("exclude=intern,designer"), [
    "Junior Data Analyst",
    "Senior Nurse",
    "Senior Software Engineer",
  ]);
  // Title-only by default; "excludeIn=all" also checks the description.
  assert.equal((await titles("exclude=sponsor")).length, 5);
  assert.equal((await titles("exclude=sponsor&excludeIn=all")).length, 4);
  assert.deepEqual(splitExclusions("nurse -agency -night"), {
    query: "nurse",
    excluded: ["agency", "night"],
  });
  assert.deepEqual(splitExclusions('"senior -nurse"').excluded, []);
});

test("new since last visit uses when JobCompass first found the job", async () => {
  const future = new Date(Date.now() + 60_000).toISOString();
  assert.deepEqual(await titles(`after=${encodeURIComponent(future)}`), []);
  const past = new Date(Date.now() - 60_000).toISOString();
  assert.equal((await titles(`after=${encodeURIComponent(past)}`)).length, 5);
});

test("hiding saved and applied jobs only looks at the account's own records", async () => {
  const saved = await inWorkspace("alice", () => saveCatalogJob(ids.get(1)!));
  await inWorkspace("alice", async () => {
    const applied = await saveCatalogJob(ids.get(2)!);
    await db.application.create({
      data: { jobId: applied.jobId, status: "Applied" },
    });
  });
  assert.ok(saved.jobId);
  assert.ok(!(await titles("hide=saved")).includes("Senior Software Engineer"));
  assert.ok(!(await titles("hide=applied")).includes("Junior Data Analyst"));
  assert.ok(
    (await titles("hide=applied")).includes("Senior Software Engineer"),
  );
  // Bob has saved and applied to nothing: his results are unaffected.
  assert.equal((await titles("hide=saved,applied", "bob")).length, 5);
});

test("option counts ignore their own filter and give up rather than slow the search", async () => {
  const counts = await inWorkspace("alice", () =>
    facetCounts(new URLSearchParams("experience=senior&known=experience")),
  );
  assert.ok(counts);
  // The experience group is counted without its own selection...
  assert.equal(counts.experience.senior, 2);
  assert.equal(counts.experience.unknown, 1);
  assert.equal(counts.experience.intern, 1);
  // ...while other groups apply it: only the two senior listings remain.
  assert.equal(
    Object.values(counts.workplace).reduce((a, b) => a + b, 0),
    2,
  );
  assert.equal(counts.visa.no, 1);
  assert.equal(counts.salary.GBP, 1);
  assert.equal(counts.salary.EUR, 1);
  const slow = await inWorkspace("alice", () =>
    facetCounts(new URLSearchParams("q=nurse&experience=lead"), 0),
  );
  assert.equal(slow, null);
  await settleFacetCounts();
});

test("related titles widen a search only visibly, and can be removed", async () => {
  const shown = await inWorkspace("alice", () =>
    listCatalog(new URLSearchParams("q=software engineer")),
  );
  assert.deepEqual(shown.related, ["software developer", "programmer"]);
  const trimmed = await inWorkspace("alice", () =>
    listCatalog(
      new URLSearchParams("q=software engineer&notRelated=programmer"),
    ),
  );
  assert.deepEqual(trimmed.related, ["software developer"]);
  const off = await inWorkspace("alice", () =>
    listCatalog(new URLSearchParams("q=software engineer&related=off")),
  );
  assert.deepEqual(off.related, []);
  assert.deepEqual(relatedTitles("Nurse"), ["registered nurse", "staff nurse"]);
  assert.deepEqual(relatedTitles("underwater basket weaver"), []);
});

test("type-ahead suggests titles, companies and places by prefix", async () => {
  const titlesFound = await catalogSuggestions("sen");
  assert.deepEqual(
    titlesFound
      .filter((s) => s.kind === "title")
      .map((s) => s.value)
      .sort(),
    ["Senior Nurse", "Senior Software Engineer"],
  );
  assert.ok(
    (await catalogSuggestions("facet")).some((s) => s.kind === "company"),
  );
  const places = await catalogSuggestions("lon", "location");
  assert.deepEqual(
    places.map((s) => s.value),
    ["London, UK (Hybrid)"],
  );
  assert.deepEqual(await catalogSuggestions("s"), []);
});

test("saved searches are private, count new jobs and survive rename", async () => {
  const saved = await inWorkspace("alice", () =>
    createSavedSearch({
      name: "Senior roles",
      query: "?experience=senior&page=4&job=abc",
    }),
  );
  assert.equal(saved.query, "experience=senior");
  // Nothing is new yet: every fixture job was found before the save.
  await authDb.catalogJob.updateMany({
    data: { firstSeen: new Date(Date.now() - 3600_000) },
  });
  let [row] = await inWorkspace("alice", () => listSavedSearches());
  assert.equal(row.newCount, 0);
  await authDb.catalogJob.updateMany({
    where: { title: "Senior Nurse" },
    data: { firstSeen: new Date(Date.now() + 1000) },
  });
  [row] = await inWorkspace("alice", () => listSavedSearches());
  assert.equal(row.newCount, 1);
  await inWorkspace("alice", () =>
    updateSavedSearch({ id: saved.id, viewed: true }),
  );
  await inWorkspace("alice", () =>
    updateSavedSearch({ id: saved.id, name: "Seniors" }),
  );
  [row] = await inWorkspace("alice", () => listSavedSearches());
  assert.equal(row.name, "Seniors");
  // Bob cannot see, rename or delete Alice's search.
  assert.deepEqual(await inWorkspace("bob", () => listSavedSearches()), []);
  await assert.rejects(
    inWorkspace("bob", () => updateSavedSearch({ id: saved.id, name: "Mine" })),
    /not_found/,
  );
  await assert.rejects(
    inWorkspace("bob", () => deleteSavedSearch(saved.id)),
    /not_found/,
  );
  await inWorkspace("alice", () => deleteSavedSearch(saved.id));
  assert.deepEqual(await inWorkspace("alice", () => listSavedSearches()), []);
});
