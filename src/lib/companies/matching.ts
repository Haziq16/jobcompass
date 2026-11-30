import { createHash } from "node:crypto";
import { authDb, db } from "../db";
import { workspaceId } from "../workspace-context";
import { jobFunction } from "../job-facets";
import { catalogSkillKeys } from "../catalog-skill-signals";
import { recommendationProfile } from "../job-recommendations";
import { matchPreferencesSchema } from "../match-contracts";
import { startupProfileSchema } from "./startup-profile";
import { FRESH_DAYS } from "./store";

export const MATCH_VERSION = 1;
export { opportunityKinds, kindLabels, type OpportunityKind } from "./taxonomy";
import type { OpportunityKind } from "./taxonomy";

export type Seeker = {
  titles: string[];
  titleWords: string[];
  functions: string[];
  skills: string[];
  seniority: "any" | "entry" | "mid" | "senior" | "lead";
  remoteOnly: boolean;
  places: string[];
  needsSponsorship: boolean;
  excludeNoSponsorship: boolean;
  industries: string[];
  excludedIndustries: string[];
  stages: string[];
  excludedCompanies: string[];
};

const stop = new Set([
  "and",
  "the",
  "for",
  "with",
  "senior",
  "junior",
  "lead",
  "staff",
  "principal",
  "head",
  "of",
]);
const words = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter((w) => w.length > 1 && !stop.has(w));

/** Everything matching reads about the person: Profile and CV, job
 * preferences, confirmed application facts and the startup profile. */
export async function loadSeeker(): Promise<Seeker> {
  const id = workspaceId();
  const [profile, prefsRow, candidate, startup] = await Promise.all([
    recommendationProfile(),
    db.matchPreferences.findUnique({ where: { workspaceId: id } }),
    db.candidateProfile.findUnique({ where: { workspaceId: id } }),
    db.startupProfile.findUnique({ where: { workspaceId: id } }),
  ]);
  const prefs = prefsRow
    ? matchPreferencesSchema.safeParse(prefsRow.values).data
    : undefined;
  const values = (candidate?.values || {}) as {
    contact?: { location?: string };
    eligibility?: {
      country: string;
      status: string;
      needsSponsorship: string;
    }[];
  };
  const extra = startupProfileSchema.parse(startup?.values || {});
  const titles = [...new Set([...(prefs?.titles || []), ...profile.titles])];
  const skillText = [
    ...(prefs?.skills || []),
    ...profile.skills.map((s) => s.term),
  ].join(", ");
  return {
    titles,
    titleWords: [...new Set(titles.flatMap(words))],
    functions: [
      ...new Set(
        titles
          .map((t) => jobFunction(t, null))
          .filter(
            (f): f is NonNullable<typeof f> => Boolean(f) && f !== "other",
          ),
      ),
    ],
    skills: catalogSkillKeys(skillText),
    seniority: prefs?.seniority || "any",
    // Preferring remote only ranks; only the strict setting filters.
    remoteOnly:
      prefs?.arrangement === "remote" && prefs.arrangementStrict === true,
    places: [
      ...(prefs?.locations || []),
      ...profile.locations,
      values.contact?.location || "",
      ...(values.eligibility || [])
        .filter((e) => allowedStatus.has(e.status))
        .map((e) => e.country),
    ]
      .map((p) => p.trim().toLowerCase())
      .filter(Boolean),
    needsSponsorship:
      Boolean(prefs?.needsSponsorship) ||
      (values.eligibility || []).some((e) => e.needsSponsorship === "yes"),
    excludeNoSponsorship: Boolean(prefs?.excludeNoSponsorship),
    industries: extra.industries,
    excludedIndustries: extra.excludedIndustries,
    stages: extra.stages,
    excludedCompanies: (prefs?.excludedCompanies || []).map((c) =>
      c.toLowerCase(),
    ),
  };
}

const regionPlaces: Record<string, string[]> = {
  europe: [
    "europe",
    "eu",
    "uk",
    "united kingdom",
    "england",
    "scotland",
    "wales",
    "ireland",
    "germany",
    "france",
    "spain",
    "italy",
    "netherlands",
    "portugal",
    "poland",
    "sweden",
    "norway",
    "denmark",
    "finland",
    "belgium",
    "austria",
    "switzerland",
    "czechia",
    "czech republic",
    "romania",
    "greece",
    "hungary",
    "estonia",
    "latvia",
    "lithuania",
    "croatia",
    "slovenia",
    "slovakia",
    "bulgaria",
    "luxembourg",
    "london",
    "berlin",
    "paris",
    "amsterdam",
    "madrid",
    "barcelona",
    "lisbon",
    "dublin",
    "warsaw",
    "stockholm",
    "munich",
  ],
  "united kingdom": [
    "uk",
    "united kingdom",
    "england",
    "scotland",
    "wales",
    "northern ireland",
    "london",
    "manchester",
    "edinburgh",
  ],
  "united states": [
    "united states",
    "usa",
    "us",
    "new york",
    "san francisco",
    "seattle",
    "austin",
    "boston",
    "chicago",
    "los angeles",
  ],
  canada: ["canada", "toronto", "vancouver", "montreal"],
  india: [
    "india",
    "bangalore",
    "bengaluru",
    "mumbai",
    "delhi",
    "hyderabad",
    "pune",
    "chennai",
  ],
  germany: ["germany", "berlin", "munich", "hamburg"],
  australia: ["australia", "sydney", "melbourne", "brisbane"],
  apac: [
    "singapore",
    "malaysia",
    "kuala lumpur",
    "india",
    "australia",
    "new zealand",
    "japan",
    "korea",
    "indonesia",
    "philippines",
    "vietnam",
    "thailand",
    "hong kong",
    "taiwan",
    "china",
  ],
  "latin america": [
    "mexico",
    "brazil",
    "argentina",
    "colombia",
    "chile",
    "peru",
    "uruguay",
  ],
};
regionPlaces["north america"] = [
  ...regionPlaces["united states"],
  ...regionPlaces.canada,
];
regionPlaces.americas = [
  ...regionPlaces["north america"],
  ...regionPlaces["latin america"],
];
regionPlaces.emea = [
  ...regionPlaces.europe,
  "israel",
  "uae",
  "united arab emirates",
  "dubai",
  "saudi arabia",
  "egypt",
  "south africa",
  "nigeria",
  "kenya",
  "morocco",
  "turkey",
];

const allowedStatus = new Set([
  "authorized",
  "citizen",
  "permanent_resident",
  "work_visa",
]);

/** Whether someone in `places` can take a remote role limited to `region`. */
export function regionAllows(region: string | null, places: string[]) {
  if (!region || /worldwide|anywhere|global/i.test(region)) return "yes";
  const list = regionPlaces[region.toLowerCase()];
  if (!list) return "unknown";
  const has = (p: string, w: string) =>
    new RegExp(`(^|[^a-z])${w}($|[^a-z])`).test(p);
  if (places.some((p) => list.some((w) => has(p, w)))) return "yes";
  // "no" only when some place is a known one; "Remote" or "Mars" stays unknown.
  const known = Object.values(regionPlaces).flat();
  return places.some((p) => known.some((w) => has(p, w))) ? "no" : "unknown";
}

export type Vacancy = {
  id: string;
  title: string;
  location: string | null;
  applyUrl: string;
  firstSeen: Date;
  experienceLevel: string | null;
  workplace: string | null;
  remoteRegion: string | null;
  sponsorship: string | null;
  jobFunction: string | null;
  skillKeys: string[];
};
export type CompanyInput = {
  id: string;
  name: string;
  description: string | null;
  industries: string[];
  stage: string | null;
  workplace: string | null;
  sponsorship: string | null;
  headquarters: string | null;
  careersUrl: string | null;
  lastCheckedAt: Date | null;
  vacancies: Vacancy[];
  signals: {
    kind: string;
    title: string;
    url: string;
    eventAt: Date | null;
    discoveredAt: Date;
  }[];
  facts: { field: string; value: string; sourceUrl: string; checkedAt: Date }[];
};
type Evidence = { label: string; url: string };
export type MatchDetails = {
  reasons: { text: string; evidence: Evidence }[];
  gaps: string[];
  uncertain: string[];
  excluded: string[];
  vacancies: {
    id: string;
    title: string;
    url: string;
    location: string | null;
  }[];
  functions: string[];
  levels: string[];
  workplaces: string[];
  locations: string[];
  sponsorship: "mentions" | "no" | "unknown";
  lastActivityAt: string | null;
};

const levelRank: Record<string, number> = {
  intern: 0,
  graduate: 1,
  entry: 1,
  mid: 2,
  senior: 3,
  lead: 4,
};
const DAY = 86400000;

function vacancyFit(seeker: Seeker, v: Vacancy) {
  const titleWords = words(v.title);
  const titleHit = seeker.titleWords.length
    ? seeker.titleWords.filter((w) => titleWords.includes(w)).length /
      Math.min(3, seeker.titleWords.length)
    : 0;
  const fn: string = v.jobFunction || jobFunction(v.title, null) || "other";
  const functionHit = seeker.functions.includes(fn) ? 1 : 0;
  const shared = seeker.skills.filter((s) => v.skillKeys.includes(s));
  const skillHit = seeker.skills.length
    ? shared.length / Math.min(5, seeker.skills.length)
    : 0;
  let seniority = 0.5;
  if (
    seeker.seniority !== "any" &&
    v.experienceLevel &&
    v.experienceLevel !== "unknown"
  )
    seniority =
      Math.abs(levelRank[v.experienceLevel] - levelRank[seeker.seniority]) <= 1
        ? 1
        : 0;
  const relevance =
    0.35 * Math.min(1, titleHit) +
    0.2 * functionHit +
    0.3 * Math.min(1, skillHit) +
    0.15 * seniority;
  return { relevance, shared, seniority, fn };
}

/** One company's deterministic, explainable fit. Hard constraints remove or
 * cap; preferences only rank. Every reason points at a stored vacancy or fact.
 * Never a probability of an offer. Returns null when nothing is relevant. */
export function scoreCompany(
  seeker: Seeker,
  company: CompanyInput,
  now = Date.now(),
) {
  const details: MatchDetails = {
    reasons: [],
    gaps: [],
    uncertain: [],
    excluded: [],
    vacancies: [],
    functions: [],
    levels: [],
    workplaces: [],
    locations: [],
    sponsorship:
      company.sponsorship === "no"
        ? "no"
        : company.sponsorship === "mentions"
          ? "mentions"
          : "unknown",
    lastActivityAt: null,
  };
  if (
    seeker.excludedCompanies.some(
      (c) => c && company.name.toLowerCase().includes(c),
    )
  )
    return null;
  if (company.industries.some((i) => seeker.excludedIndustries.includes(i)))
    return null;
  if (
    seeker.needsSponsorship &&
    seeker.excludeNoSponsorship &&
    company.sponsorship === "no"
  )
    return null;

  const eligible: (Vacancy & { fit: ReturnType<typeof vacancyFit> })[] = [];
  let remoteBlocked = 0,
    regionBlocked = 0,
    sponsorBlocked = 0;
  for (const v of company.vacancies) {
    if (
      seeker.remoteOnly &&
      v.workplace &&
      v.workplace !== "remote" &&
      v.workplace !== "unknown"
    ) {
      remoteBlocked++;
      continue;
    }
    if (
      v.workplace === "remote" &&
      regionAllows(v.remoteRegion, seeker.places) === "no"
    ) {
      regionBlocked++;
      continue;
    }
    if (seeker.needsSponsorship && v.sponsorship === "no") {
      sponsorBlocked++;
      continue;
    }
    eligible.push({ ...v, fit: vacancyFit(seeker, v) });
  }
  if (remoteBlocked)
    details.excluded.push(
      `${remoteBlocked} opening${remoteBlocked > 1 ? "s are" : " is"} on-site or hybrid, and you want remote only.`,
    );
  if (regionBlocked)
    details.excluded.push(
      `${regionBlocked} remote opening${regionBlocked > 1 ? "s are" : " is"} limited to a region that doesn't include where you are.`,
    );
  if (sponsorBlocked)
    details.excluded.push(
      `${sponsorBlocked} opening${sponsorBlocked > 1 ? "s say" : " says"} no visa sponsorship.`,
    );

  eligible.sort(
    (a, b) =>
      b.fit.relevance - a.fit.relevance ||
      b.firstSeen.valueOf() - a.firstSeen.valueOf(),
  );
  const best = eligible[0];
  for (const v of eligible) {
    const fn = v.fit.fn;
    if (!details.functions.includes(fn)) details.functions.push(fn);
    if (v.experienceLevel && !details.levels.includes(v.experienceLevel))
      details.levels.push(v.experienceLevel);
    if (v.workplace && !details.workplaces.includes(v.workplace))
      details.workplaces.push(v.workplace);
    if (
      v.location &&
      details.locations.length < 8 &&
      !details.locations.includes(v.location)
    )
      details.locations.push(v.location);
    if (v.sponsorship === "mentions") details.sponsorship = "mentions";
  }
  if (company.headquarters && !details.locations.includes(company.headquarters))
    details.locations.push(company.headquarters);
  details.vacancies = eligible.slice(0, 5).map((v) => ({
    id: v.id,
    title: v.title,
    url: v.applyUrl,
    location: v.location,
  }));

  const recentSignal = company.signals.find(
    (s) =>
      s.kind !== "vacancy" &&
      now - (s.eventAt || s.discoveredAt).valueOf() < 60 * DAY,
  );
  const newest = eligible.reduce<Date | null>(
    (d, v) => (!d || v.firstSeen > d ? v.firstSeen : d),
    null,
  );
  const activity = [
    newest,
    recentSignal ? recentSignal.eventAt || recentSignal.discoveredAt : null,
  ]
    .filter((d): d is Date => Boolean(d))
    .sort((a, b) => b.valueOf() - a.valueOf())[0];
  details.lastActivityAt = activity ? activity.toISOString() : null;

  const industryFact = company.facts.find((f) => f.field === "industries");
  const preferredIndustries = company.industries.filter((i) =>
    seeker.industries.includes(i),
  );
  const description = (company.description || "").toLowerCase();
  const describedSkills = seeker.skills.filter((s) => description.includes(s));
  const describedRole = seeker.titleWords.filter(
    (w) => w.length > 3 && description.includes(w),
  );
  const companyRelevance =
    (preferredIndustries.length ? 0.5 : 0) +
    Math.min(0.5, 0.15 * (describedSkills.length + describedRole.length));

  let kind: OpportunityKind;
  let score: number;
  if (best && best.fit.relevance >= 0.45) {
    kind = "vacancy_fit";
    score = 60 + 30 * Math.min(1, best.fit.relevance);
  } else if (best && (best.fit.relevance >= 0.15 || companyRelevance > 0)) {
    kind = "vacancy_partial";
    score = 35 + 25 * best.fit.relevance;
  } else if (recentSignal && companyRelevance > 0) {
    kind = "hiring_signal";
    score = 25 + 15 * companyRelevance;
  } else if (companyRelevance > 0) {
    kind = "relevant_company";
    score = 10 + 20 * companyRelevance;
  } else return null;

  if (best) {
    const ev = { label: best.title, url: best.applyUrl };
    if (
      best.fit.relevance > 0 &&
      seeker.titleWords.some((w) => words(best.title).includes(w))
    )
      details.reasons.push({
        text: `Hiring "${best.title}", close to the roles you target.`,
        evidence: ev,
      });
    else if (seeker.functions.includes(best.fit.fn))
      details.reasons.push({
        text: `Hiring in ${best.fit.fn.replace("_", " ")}, the area you work in.`,
        evidence: ev,
      });
    if (best.fit.shared.length)
      details.reasons.push({
        text: `The listing asks for ${best.fit.shared.slice(0, 4).join(", ")}, which are on your skills list.`,
        evidence: ev,
      });
    const missing = best.skillKeys
      .filter((s) => !seeker.skills.includes(s))
      .slice(0, 3);
    if (missing.length)
      details.gaps.push(
        `The listing also asks for ${missing.join(", ")}, which aren't on your skills list.`,
      );
    if (best.fit.seniority === 0)
      details.gaps.push(
        `The best opening is ${best.experienceLevel} level; you said ${seeker.seniority}.`,
      );
    if (now - best.firstSeen.valueOf() < 14 * DAY) score += 5;
  }
  if (preferredIndustries.length && industryFact)
    details.reasons.push({
      text: `Works in ${preferredIndustries.join(", ").replace(/_/g, " ")}, an industry you prefer (inferred from its description).`,
      evidence: { label: "Company description", url: industryFact.sourceUrl },
    });
  if (!best && (describedSkills.length || describedRole.length)) {
    const fact = company.facts.find((f) => f.field === "description");
    if (fact)
      details.reasons.push({
        text: `Its description mentions ${[...describedSkills, ...describedRole].slice(0, 4).join(", ")}.`,
        evidence: { label: "Company description", url: fact.sourceUrl },
      });
  }
  if (recentSignal)
    details.reasons.push({
      text: recentSignal.title,
      evidence: { label: recentSignal.kind, url: recentSignal.url },
    });
  if (preferredIndustries.length) score += 8;
  if (
    seeker.stages.length &&
    company.stage &&
    seeker.stages.includes(company.stage)
  )
    score += 4;

  if (seeker.needsSponsorship && details.sponsorship === "unknown")
    details.uncertain.push(
      "Sponsorship unknown: neither the company nor its openings say.",
    );
  if (seeker.needsSponsorship && details.sponsorship === "no")
    details.uncertain.push("The company says it doesn't sponsor visas.");
  if (!company.stage) details.uncertain.push("Stage unknown.");
  if (
    best &&
    best.workplace === "remote" &&
    regionAllows(best.remoteRegion, seeker.places) === "unknown"
  )
    details.uncertain.push(
      best.remoteRegion
        ? `Remote within ${best.remoteRegion}: check it covers where you are.`
        : "Remote region not stated.",
    );
  const stale =
    !company.lastCheckedAt ||
    now - company.lastCheckedAt.valueOf() > FRESH_DAYS * DAY;
  if (!best && stale) {
    details.uncertain.push("Company details haven't been checked recently.");
    score -= 5;
  }
  // Hard constraint: remote-only people never get a strong match without a remote opening.
  if (
    seeker.remoteOnly &&
    !eligible.some((v) => v.workplace === "remote") &&
    company.workplace !== "remote"
  )
    score = Math.min(score, 40);
  return {
    kind,
    score: Math.max(1, Math.min(100, Math.round(score))),
    details,
  };
}

export function seekerHash(seeker: Seeker) {
  return createHash("sha256")
    .update(JSON.stringify([MATCH_VERSION, seeker]))
    .digest("hex")
    .slice(0, 32);
}

const CANDIDATE_LIMIT = 400;

/** Companies worth scoring: a vacancy shares the person's title words or
 * skills, or the company sits in a preferred industry or mentions them. */
export async function candidateCompanies(seeker: Seeker, onlyIds?: string[]) {
  const patterns = [
    ...seeker.titleWords.filter((w) => w.length > 2),
    ...seeker.skills,
  ].map((w) => `%${w}%`);
  const rows = onlyIds
    ? onlyIds.map((id) => ({ id }))
    : await authDb.$queryRaw<{ id: string }[]>`
      SELECT c.id FROM "Company" c WHERE c.status = 'active' AND (
        EXISTS (SELECT 1 FROM "CompanySource" s JOIN "CatalogJob" j ON j."boardId" = s."externalId" AND j.active
          WHERE s."companyId" = c.id AND s.provider = 'catalog'
            AND (j."skillKeys" && ${seeker.skills}::text[] OR j.title ILIKE ANY(${patterns}::text[])))
        OR c.industries && ${seeker.industries}::text[]
        OR c.description ILIKE ANY(${patterns}::text[]))
      ORDER BY c."updatedAt" DESC LIMIT ${CANDIDATE_LIMIT}`;
  const ids = rows.map((r) => r.id);
  if (!ids.length) return [];
  const [companies, vacancies] = await Promise.all([
    authDb.company.findMany({
      where: { id: { in: ids } },
      include: {
        signals: { orderBy: { discoveredAt: "desc" }, take: 5 },
        facts: {
          select: {
            field: true,
            value: true,
            sourceUrl: true,
            checkedAt: true,
          },
        },
        sources: {
          where: { provider: "catalog" },
          select: { externalId: true },
        },
      },
    }),
    authDb.$queryRaw<(Vacancy & { companyId: string })[]>`
      SELECT * FROM (
        SELECT s."companyId", j.id, j.title, j.location, j."applyUrl", j."firstSeen", j."experienceLevel",
          j.workplace, j."remoteRegion", j.sponsorship, j."jobFunction", j."skillKeys",
          row_number() OVER (PARTITION BY s."companyId" ORDER BY j."firstSeen" DESC) AS n
        FROM "CompanySource" s JOIN "CatalogJob" j ON j."boardId" = s."externalId" AND j.active
        WHERE s.provider = 'catalog' AND s."companyId" = ANY(${ids}::text[])
      ) v WHERE v.n <= 40`,
  ]);
  const byCompany = new Map<string, Vacancy[]>();
  for (const v of vacancies) {
    const list = byCompany.get(v.companyId) || [];
    list.push(v);
    byCompany.set(v.companyId, list);
  }
  return companies.map((c) => ({ ...c, vacancies: byCompany.get(c.id) || [] }));
}

/** Stored, private matches for the current account (12.2). Recomputed when
 * the person's inputs change, a company changes, or after six hours. */
export async function refreshMatches(force = false) {
  const seeker = await loadSeeker();
  const hash = seekerHash(seeker);
  const id = workspaceId();
  const latest = await db.companyMatch.findFirst({
    orderBy: { computedAt: "asc" },
  });
  const changed = latest
    ? await authDb.company.count({
        where: { updatedAt: { gt: latest.computedAt } },
      })
    : 1;
  if (
    !force &&
    latest &&
    latest.inputHash === hash &&
    !changed &&
    Date.now() - latest.computedAt.valueOf() < 6 * 3600000
  )
    return { seeker, recomputed: false };
  const scored = (await candidateCompanies(seeker))
    .map((c) => ({ c, r: scoreCompany(seeker, c) }))
    .filter((x): x is { c: (typeof x)["c"]; r: NonNullable<(typeof x)["r"]> } =>
      Boolean(x.r),
    );
  const now = new Date();
  await db.$transaction([
    db.companyMatch.deleteMany({ where: { workspaceId: id } }),
    db.companyMatch.createMany({
      skipDuplicates: true,
      data: scored.map(({ c, r }) => ({
        workspaceId: id,
        companyId: c.id,
        score: r.score,
        kind: r.kind,
        details: r.details,
        inputHash: hash,
        computedAt: now,
      })),
    }),
  ]);
  return { seeker, recomputed: true };
}
