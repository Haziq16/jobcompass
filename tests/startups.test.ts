import { test, after } from "node:test";
import assert from "node:assert/strict";
import { authDb, db } from "../src/lib/db";
import { inWorkspace } from "../src/lib/workspace-context";
import { AppError } from "../src/lib/contracts";
import { industriesIn } from "../src/lib/companies/taxonomy";
import {
  loadSeeker,
  regionAllows,
  scoreCompany,
  type CompanyInput,
  type Seeker,
  type Vacancy,
} from "../src/lib/companies/matching";
import {
  decideCompany,
  savedStartups,
  startupDetail,
  startupFilters,
  startupList,
} from "../src/lib/companies/startups";
import {
  linkSuggestions,
  saveStartupProfile,
  startupProfile,
} from "../src/lib/companies/startup-profile";
import { recordFacts, upsertCompany } from "../src/lib/companies/store";
if (
  process.env.JOBCOMPASS_TEST !== "true" ||
  !process.env.DATABASE_URL?.includes("/jobcompass_test")
)
  throw new Error("Test database only");

after(() => db.$disconnect());

const seeker = (over: Partial<Seeker> = {}): Seeker => ({
  titles: ["Backend Engineer"],
  titleWords: ["backend", "engineer"],
  functions: ["engineering"],
  skills: ["python", "postgresql"],
  seniority: "mid",
  remoteOnly: false,
  places: ["kuala lumpur, malaysia"],
  needsSponsorship: false,
  excludeNoSponsorship: false,
  industries: [],
  excludedIndustries: [],
  stages: [],
  excludedCompanies: [],
  ...over,
});
const vacancy = (over: Partial<Vacancy> = {}): Vacancy => ({
  id: "v1",
  title: "Backend Engineer",
  location: "Berlin",
  applyUrl: "https://boards.greenhouse.io/acme/jobs/1",
  firstSeen: new Date(),
  experienceLevel: "mid",
  workplace: "onsite",
  remoteRegion: null,
  sponsorship: "unknown",
  jobFunction: "engineering",
  skillKeys: ["python", "postgresql", "kubernetes"],
  ...over,
});
const company = (over: Partial<CompanyInput> = {}): CompanyInput => ({
  id: "c1",
  name: "Acme",
  description: "Payroll software for small teams.",
  industries: ["fintech"],
  stage: null,
  workplace: null,
  sponsorship: null,
  headquarters: "Berlin, DE",
  careersUrl: null,
  lastCheckedAt: new Date(),
  vacancies: [vacancy()],
  signals: [],
  facts: [
    {
      field: "description",
      value: "Payroll software",
      sourceUrl: "https://acme.com/",
      checkedAt: new Date(),
    },
    {
      field: "industries",
      value: "fintech",
      sourceUrl: "https://acme.com/",
      checkedAt: new Date(),
    },
  ],
  ...over,
});

test("a relevant opening is a verified relevant vacancy with cited reasons", () => {
  const r = scoreCompany(seeker(), company())!;
  assert.equal(r.kind, "vacancy_fit");
  assert.ok(r.score >= 60);
  // Every reason cites a stored vacancy or fact URL.
  const known = new Set([
    "https://boards.greenhouse.io/acme/jobs/1",
    "https://acme.com/",
  ]);
  for (const reason of r.details.reasons)
    assert.ok(known.has(reason.evidence.url), reason.text);
  assert.ok(r.details.gaps.some((g) => g.includes("kubernetes")));
  assert.equal(r.details.uncertain.includes("Stage unknown."), true);
});

test("remote-only people never get an on-site-only company as a strong match", () => {
  const r = scoreCompany(
    seeker({ remoteOnly: true, industries: ["fintech"] }),
    company(),
  );
  assert.ok(r, "still listed as a relevant company");
  assert.notEqual(r!.kind, "vacancy_fit");
  assert.ok(r!.score <= 40);
  assert.ok(r!.details.excluded[0].includes("remote only"));
});

test("Europe-only remote isn't offered to someone outside Europe", () => {
  const remoteEu = company({
    vacancies: [vacancy({ workplace: "remote", remoteRegion: "Europe" })],
    industries: [],
  });
  assert.equal(scoreCompany(seeker(), remoteEu), null);
  const inEurope = scoreCompany(
    seeker({ places: ["lisbon, portugal"] }),
    remoteEu,
  )!;
  assert.equal(inEurope.kind, "vacancy_fit");
  assert.equal(regionAllows("Europe", []), "unknown");
  assert.equal(regionAllows("Worldwide", ["anywhere"]), "yes");
  // A place we can't place is unknown, not "no".
  assert.equal(regionAllows("Europe", ["remote"]), "unknown");
  assert.equal(regionAllows("Europe", ["kuala lumpur, malaysia"]), "no");
});

test("sponsorship: 'no' removes the opening for people who need it; unknown is labelled", () => {
  const noVisa = company({
    vacancies: [vacancy({ sponsorship: "no" })],
    industries: [],
  });
  assert.equal(scoreCompany(seeker({ needsSponsorship: true }), noVisa), null);
  const unknown = scoreCompany(seeker({ needsSponsorship: true }), company())!;
  assert.ok(
    unknown.details.uncertain.some((u) => u.startsWith("Sponsorship unknown")),
  );
  assert.equal(
    scoreCompany(
      seeker({ needsSponsorship: true, excludeNoSponsorship: true }),
      company({ sponsorship: "no" }),
    ),
    null,
  );
});

test("excluded industries and companies are filtered, preferences only rank", () => {
  assert.equal(
    scoreCompany(seeker({ excludedIndustries: ["fintech"] }), company()),
    null,
  );
  assert.equal(
    scoreCompany(seeker({ excludedCompanies: ["acme"] }), company()),
    null,
  );
  const plain = scoreCompany(seeker(), company())!.score;
  const preferred = scoreCompany(
    seeker({ industries: ["fintech"] }),
    company(),
  )!.score;
  assert.ok(preferred > plain);
  const none = company({
    vacancies: [],
    description: "A bakery.",
    industries: [],
  });
  assert.equal(scoreCompany(seeker(), none), null);
  const relevant = scoreCompany(
    seeker({ industries: ["fintech"] }),
    company({ vacancies: [] }),
  )!;
  assert.equal(relevant.kind, "relevant_company");
});

test("industry tags need the industry's own words", () => {
  const tags = (t: string) => industriesIn(t).map((i) => i.industry);
  assert.deepEqual(tags("One of the key players in payments"), ["fintech"]);
  assert.deepEqual(tags("We practise continuous delivery"), []);
  assert.deepEqual(tags("Freight software for shipping teams"), ["logistics"]);
});

test("CV links are suggestions only", () => {
  assert.deepEqual(
    linkSuggestions(
      "see github.com/ada-l and https://www.linkedin.com/in/ada-l.",
    ),
    {
      github: "https://github.com/ada-l",
      linkedin: "https://www.linkedin.com/in/ada-l",
    },
  );
});

async function seed() {
  await authDb.$executeRawUnsafe(
    'TRUNCATE TABLE "Company", "CompanyFact", "CompanySignal", "CompanySource", "CompanyMatch", "CompanyDecision", "StartupProfile", "CatalogBoard", "CatalogJob", "Profile", "MatchPreferences", "CandidateProfile" CASCADE',
  );
  await authDb.catalogBoard.createMany({
    data: [
      {
        id: "greenhouse:acme",
        platform: "greenhouse",
        token: "acme",
        name: "Acme",
        jobCount: 2,
      },
      {
        id: "greenhouse:farm",
        platform: "greenhouse",
        token: "farm",
        name: "Farm Co",
        jobCount: 1,
      },
    ],
  });
  const job = (id: string, boardId: string, title: string, extra: object) => ({
    id,
    boardId,
    providerId: id,
    title,
    employer: boardId,
    sourceUrl: `https://x/${id}`,
    applyUrl: `https://boards.greenhouse.io/${boardId.split(":")[1]}/jobs/${id}`,
    hash: id,
    ...extra,
  });
  await authDb.catalogJob.createMany({
    data: [
      job("j1", "greenhouse:acme", "Backend Engineer", {
        skillKeys: ["python", "postgresql"],
        experienceLevel: "mid",
        workplace: "remote",
        remoteRegion: null,
        jobFunction: "engineering",
        location: "Remote",
      }),
      job("j2", "greenhouse:acme", "Account Executive", {
        workplace: "onsite",
        jobFunction: "sales",
        location: "Berlin",
      }),
      job("j3", "greenhouse:farm", "Farm Hand", {
        workplace: "onsite",
        jobFunction: "trades",
        location: "Leeds",
      }),
    ],
  });
  const acme = await upsertCompany({
    name: "Acme",
    board: "greenhouse:acme",
    boardUrl: "https://boards.greenhouse.io/acme",
  });
  await upsertCompany({ name: "Farm Co", board: "greenhouse:farm" });
  await recordFacts(
    acme.id,
    [
      {
        field: "description",
        value: "Payroll software for small teams.",
        basis: "explicit",
        quote: "Payroll software",
        confidence: 0.9,
      },
      {
        field: "industries",
        value: "fintech",
        basis: "inferred",
        quote: "Payroll",
        confidence: 0.6,
      },
    ],
    { url: "https://acme.com/", type: "homepage" },
  );
  for (const ws of ["alice", "bob"])
    await inWorkspace(ws, () =>
      db.profile.create({
        data: {
          id: ws,
          titles: ["Backend Engineer"],
          skills: ["Python", "PostgreSQL"],
          locations: ["Kuala Lumpur"],
        },
      }),
    );
  return acme.id;
}

test("two accounts: profile → discover → filter → detail → save, with no cross-account access", async () => {
  const acmeId = await seed();
  await inWorkspace("alice", async () => {
    const profile = await startupProfile();
    assert.deepEqual(profile.base.titles, ["Backend Engineer"]);
    await saveStartupProfile({ industries: ["fintech"] }, 0);
    await assert.rejects(
      saveStartupProfile({}, 0),
      (e: AppError) => e.code === "revision_conflict",
    );
    const list = await startupList(startupFilters.parse({}));
    assert.deepEqual(
      list.rows.map((r) => r.name),
      ["Acme"],
    );
    assert.equal(list.rows[0].kind, "vacancy_fit");
    assert.equal(
      (
        await startupList(
          startupFilters.parse({ workplace: "onsite", function: "trades" }),
        )
      ).total,
      0,
    );
    assert.equal(
      (await startupList(startupFilters.parse({ hiring: "confirmed" }))).total,
      1,
    );
    const detail = await startupDetail(acmeId);
    assert.equal(detail.match?.kind, "vacancy_fit");
    assert.ok(
      detail.company.facts.every((f) =>
        f.sourceUrl.startsWith("https://acme.com/"),
      ),
    );
    // A profile change after the first list recomputes the stored matches.
    await saveStartupProfile({ excludedIndustries: ["fintech"] }, 1);
    assert.equal((await startupList(startupFilters.parse({}))).total, 0);
    await saveStartupProfile({ industries: ["fintech"] }, 2);
    assert.equal((await startupList(startupFilters.parse({}))).total, 1);
    await decideCompany(acmeId, "saved");
    assert.deepEqual(
      (await savedStartups()).map((s) => s.name),
      ["Acme"],
    );
  });
  await inWorkspace("bob", async () => {
    // Bob sees his own (fresh) matches, never Alice's decisions or profile.
    assert.deepEqual(await savedStartups(), []);
    assert.equal((await startupProfile()).revision, 0);
    assert.equal((await startupDetail(acmeId)).decision, null);
    await decideCompany(acmeId, "dismissed");
    assert.equal((await startupList(startupFilters.parse({}))).total, 0);
    assert.equal(
      (await startupList(startupFilters.parse({ show: "dismissed" }))).total,
      1,
    );
  });
  await inWorkspace("alice", async () => {
    assert.deepEqual(
      (await savedStartups()).map((s) => s.name),
      ["Acme"],
    );
  });
  const rows = await authDb.companyMatch.findMany();
  assert.deepEqual([...new Set(rows.map((r) => r.workspaceId))].sort(), [
    "alice",
    "bob",
  ]);
});

test("only strict remote filters; only authorised countries count as places", async () => {
  await seed();
  await inWorkspace("alice", async () => {
    const prefs = (strict: boolean) =>
      db.matchPreferences.upsert({
        where: { workspaceId: "alice" },
        create: {
          workspaceId: "alice",
          values: {
            titles: ["Backend Engineer"],
            arrangement: "remote",
            arrangementStrict: strict,
            reviewed: true,
          },
        },
        update: {
          values: {
            titles: ["Backend Engineer"],
            arrangement: "remote",
            arrangementStrict: strict,
            reviewed: true,
          },
        },
      });
    await prefs(false);
    assert.equal((await loadSeeker()).remoteOnly, false);
    await prefs(true);
    assert.equal((await loadSeeker()).remoteOnly, true);
    const eligibility = (status: string) =>
      db.candidateProfile.upsert({
        where: { workspaceId: "alice" },
        create: {
          workspaceId: "alice",
          values: {
            eligibility: [
              { country: "Germany", status, needsSponsorship: "unknown" },
            ],
          },
          confirmations: {},
        },
        update: {
          values: {
            eligibility: [
              { country: "Germany", status, needsSponsorship: "unknown" },
            ],
          },
        },
      });
    await eligibility("not_authorized");
    assert.equal(regionAllows("Europe", (await loadSeeker()).places), "no");
    await eligibility("citizen");
    assert.equal(regionAllows("Europe", (await loadSeeker()).places), "yes");
  });
});
