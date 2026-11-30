import { authDb } from "../db";
import { AppError } from "../contracts";
import { boardUrl, type CatalogPlatform } from "../catalog-boards";
import { atsBoard, canonicalDomain, publicBoardPage } from "./domain";
import { extractCompany } from "./extract";
import { contactsIn, recordContacts, teamPageUrl } from "./contacts";
import { fetchPublicPage, robotsAllow, type FetchDeps } from "./public-fetch";
import { assertCompanyRoom, recordFacts, upsertCompany } from "./store";

/** A source of companies. Each declares its terms, cost, rate limit and
 * reliability so new sources can be reviewed before they are enabled. */
export type CompanyProvider = {
  id: string;
  terms: string;
  cost: string;
  rateLimit: string;
  reliability: string;
  enabled: boolean;
  /** Finds new companies; returns how many were added or linked. */
  discover?: (limit: number) => Promise<number>;
  /** Reads one company from a URL the provider understands. */
  fetchCompany?: (url: string, deps?: FetchDeps) => Promise<string>;
  /** Re-checks a known company. */
  refresh?: (companyId: string, deps?: FetchDeps) => Promise<void>;
};

/** (a) Employers already in the job catalogue, with verified vacancies. */
const catalogSeed: CompanyProvider = {
  id: "catalog",
  terms: "Our own catalogue of public employer job boards.",
  cost: "Free",
  rateLimit: "No outside requests",
  reliability: "High: every vacancy is read from the employer's own board",
  enabled: true,
  async discover(limit) {
    const boards = await authDb.$queryRaw<
      { id: string; platform: string; token: string; name: string }[]
    >`SELECT b.id, b.platform, b.token, b.name FROM "CatalogBoard" b
      WHERE b.enabled AND b."jobCount" > 0
        AND NOT EXISTS (SELECT 1 FROM "CompanySource" s
          WHERE s.provider = 'catalog' AND s."externalId" = b.id)
      ORDER BY b.id LIMIT ${limit}`;
    for (const b of boards) {
      const company = await upsertCompany({
        name: b.name,
        board: b.id,
        boardUrl: publicBoardPage(b.platform, b.token),
      });
      const page = publicBoardPage(b.platform, b.token);
      if (page)
        await authDb.companySignal.upsert({
          where: {
            companyId_kind_url: {
              companyId: company.id,
              kind: "vacancy",
              url: page,
            },
          },
          create: {
            companyId: company.id,
            kind: "vacancy",
            title: "Open roles on the employer's job board",
            url: page,
            verified: true,
          },
          update: { discoveredAt: new Date() },
        });
    }
    return boards.length;
  },
};

async function readPage(url: string, deps?: FetchDeps) {
  if (!(await robotsAllow(url, deps)))
    throw new AppError("robots_disallowed", 403);
  const page = await fetchPublicPage(url, deps);
  if (page.status >= 400) throw new AppError("source_unreachable", 502);
  return page;
}

/** Adds an ATS board found on a company site to the catalogue candidates;
 * the catalogue expansion validates it before any job is shown. */
async function addCandidate(
  board: { platform: string; token: string },
  name: string,
) {
  try {
    boardUrl({
      platform: board.platform as CatalogPlatform,
      token: board.token,
      name,
    });
  } catch {
    return null;
  }
  const id = `${board.platform}:${board.token}`;
  await authDb.catalogBoard.createMany({
    data: [
      {
        id,
        platform: board.platform,
        token: board.token,
        name,
        enabled: false,
      },
    ],
    skipDuplicates: true,
  });
  return id;
}

/** (b) A company URL submitted by any user: homepage, then careers page. */
async function readCompanySite(url: string, deps?: FetchDeps) {
  const home = await readPage(url, deps);
  const domain = canonicalDomain(home.url);
  if (!domain) throw new AppError("unsafe_url", 400);
  const found = extractCompany(home.html, home.url);
  const name =
    found.facts.find((f) => f.field === "name")?.value ||
    domain.split(".")[0].replace(/^./, (c) => c.toUpperCase());
  let boards = found.atsBoards;
  let careers: Awaited<ReturnType<typeof readPage>> | null = null;
  const careersUrl = found.careersUrl;
  if (careersUrl && !atsBoard(careersUrl)) {
    // Only the company's own careers page; ATS links are read by the catalogue.
    if (canonicalDomain(careersUrl) === domain)
      careers = await readPage(careersUrl, deps).catch(() => null);
  }
  const fromCareers = careers
    ? extractCompany(careers.html, careers.url)
    : null;
  if (fromCareers) boards = [...boards, ...fromCareers.atsBoards];
  const teamUrl = teamPageUrl(home.html, home.url, domain);
  const team = teamUrl ? await readPage(teamUrl, deps).catch(() => null) : null;
  await assertCompanyRoom();
  const company = await upsertCompany({ name, domain, board: null });
  await recordFacts(company.id, found.facts, {
    url: home.url,
    type: "homepage",
  });
  if (careers && fromCareers)
    await recordFacts(
      company.id,
      fromCareers.facts.filter(
        (f) => f.field !== "name" && f.field !== "careersUrl",
      ),
      { url: careers.url, type: "careers" },
    );
  for (const page of [home, careers, team])
    if (page)
      await recordContacts(company.id, contactsIn(page.html, domain), page.url);
  for (const board of boards) {
    const id = await addCandidate(board, name);
    if (id)
      await upsertCompany({
        name,
        domain,
        board: id,
        boardUrl: publicBoardPage(board.platform, board.token),
      });
  }
  await authDb.companySource.upsert({
    where: {
      provider_externalId: { provider: "manual-url", externalId: domain },
    },
    create: {
      provider: "manual-url",
      externalId: domain,
      url: home.url,
      companyId: company.id,
      lastCheckedAt: new Date(),
    },
    update: {
      url: home.url,
      companyId: company.id,
      lastCheckedAt: new Date(),
      failures: 0,
      error: null,
    },
  });
  return company.id;
}

const manualUrl: CompanyProvider = {
  id: "manual-url",
  terms:
    "Public company pages a user submits; robots.txt respected, one page plus the careers page, no login walls.",
  cost: "Free",
  rateLimit:
    "10 submissions per account per day; one refresh per company per hour",
  reliability: "Varies: facts are only what the company's own pages state",
  enabled: true,
  fetchCompany: readCompanySite,
  async refresh(companyId, deps) {
    const company = await authDb.company.findUniqueOrThrow({
      where: { id: companyId },
    });
    if (!company.domain) return;
    const source = await authDb.companySource.findFirst({
      where: { companyId, provider: "manual-url" },
    });
    await readCompanySite(source?.url || `https://${company.domain}`, deps);
  },
};

/** (c) Evaluated, not enabled: see docs/startup-sources.md. */
const evaluated: CompanyProvider[] = [
  {
    id: "hn-who-is-hiring",
    terms: "Official Hacker News API (Firebase), public, no key.",
    cost: "Free",
    rateLimit: "No published limit; keep to one thread read per month",
    reliability: "Medium: free-text posts, needs careful parsing",
    enabled: false,
  },
];

export const companyProviders: CompanyProvider[] = [
  catalogSeed,
  manualUrl,
  ...evaluated,
];
export const provider = (id: string) => {
  const p = companyProviders.find((x) => x.id === id && x.enabled);
  if (!p) throw new AppError("provider_unavailable", 400);
  return p;
};

/** Per-provider failure tracking: codes only, never page contents. */
export async function recordProviderOutcome(id: string, error?: unknown) {
  const code =
    error instanceof AppError ? error.code : error ? "unexpected" : null;
  const now = new Date();
  await authDb.companyProviderState.upsert({
    where: { provider: id },
    create: code
      ? { provider: id, failures: 1, lastErrorCode: code, lastFailureAt: now }
      : { provider: id, lastSuccessAt: now },
    update: code
      ? { failures: { increment: 1 }, lastErrorCode: code, lastFailureAt: now }
      : { failures: 0, lastSuccessAt: now },
  });
}
