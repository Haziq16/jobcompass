import { z } from "../zod";
import { db } from "../db";
import { AppError } from "../contracts";
import { workspaceId } from "../workspace-context";
import { companyDetail } from "./read";
import { companyCapacity } from "./store";
import {
  candidateCompanies,
  kindLabels,
  loadSeeker,
  opportunityKinds,
  refreshMatches,
  scoreCompany,
  type MatchDetails,
  type OpportunityKind,
} from "./matching";

export const startupFilters = z
  .object({
    q: z.string().trim().max(100).default(""),
    function: z.string().max(40).default(""),
    industry: z.string().max(40).default(""),
    stage: z.string().max(40).default(""),
    location: z.string().trim().max(80).default(""),
    workplace: z.enum(["", "remote", "hybrid", "onsite"]).default(""),
    hiring: z.enum(["", "confirmed", ...opportunityKinds]).default(""),
    seniority: z.string().max(20).default(""),
    sponsorship: z.enum(["", "mentions", "no", "unknown"]).default(""),
    recent: z.enum(["", "7", "30", "90"]).default(""),
    strength: z.enum(["", "strong", "good", "any"]).default(""),
    show: z.enum(["", "dismissed"]).default(""),
    page: z.coerce.number().int().min(1).max(100).default(1),
  })
  .strip();
export type StartupFilters = z.infer<typeof startupFilters>;
const PAGE = 20;

/** The Startups list: stored private matches, filtered and paged (12.3–12.4). */
export async function startupList(filters: StartupFilters) {
  await refreshMatches();
  const [matches, decisions] = await Promise.all([
    db.companyMatch.findMany({ orderBy: { score: "desc" } }),
    db.companyDecision.findMany(),
  ]);
  const state = new Map(decisions.map((d) => [d.companyId, d.state]));
  const companies = await db.company.findMany({
    where: { id: { in: matches.map((m) => m.companyId) } },
    select: {
      id: true,
      name: true,
      domain: true,
      description: true,
      industries: true,
      stage: true,
      headquarters: true,
    },
  });
  const byId = new Map(companies.map((c) => [c.id, c]));
  const now = Date.now();
  const q = filters.q.toLowerCase();
  const rows = matches
    .map((m) => ({
      m,
      c: byId.get(m.companyId)!,
      d: m.details as MatchDetails,
    }))
    .filter(({ m, c, d }) => {
      if (!c) return false;
      const decided = state.get(c.id);
      if (
        filters.show === "dismissed"
          ? decided !== "dismissed"
          : decided === "dismissed"
      )
        return false;
      if (q && !`${c.name} ${c.description || ""}`.toLowerCase().includes(q))
        return false;
      if (filters.function && !d.functions.includes(filters.function))
        return false;
      if (filters.industry && !c.industries.includes(filters.industry))
        return false;
      if (filters.stage && c.stage !== filters.stage) return false;
      if (
        filters.location &&
        !d.locations.some((l) =>
          l.toLowerCase().includes(filters.location.toLowerCase()),
        )
      )
        return false;
      if (filters.workplace && !d.workplaces.includes(filters.workplace))
        return false;
      if (filters.hiring === "confirmed" && !m.kind.startsWith("vacancy"))
        return false;
      if (
        filters.hiring &&
        filters.hiring !== "confirmed" &&
        m.kind !== filters.hiring
      )
        return false;
      if (filters.seniority && !d.levels.includes(filters.seniority))
        return false;
      if (filters.sponsorship && d.sponsorship !== filters.sponsorship)
        return false;
      if (
        filters.recent &&
        (!d.lastActivityAt ||
          now - Date.parse(d.lastActivityAt) >
            Number(filters.recent) * 86400000)
      )
        return false;
      if (filters.strength === "strong" && m.score < 70) return false;
      if (filters.strength === "good" && m.score < 45) return false;
      return true;
    });
  const counts = Object.fromEntries(
    opportunityKinds.map((k) => [k, rows.filter((r) => r.m.kind === k).length]),
  );
  return {
    total: rows.length,
    // Only checked when empty: says why, instead of "no matches", when the
    // S2 storage stop means no companies could be added.
    storageFull: rows.length ? false : !(await companyCapacity()).writesAllowed,
    counts,
    page: filters.page,
    pageSize: PAGE,
    rows: rows
      .slice((filters.page - 1) * PAGE, filters.page * PAGE)
      .map(({ m, c, d }) => ({
        id: c.id,
        name: c.name,
        domain: c.domain,
        description: c.description,
        industries: c.industries,
        stage: c.stage,
        headquarters: c.headquarters,
        score: m.score,
        kind: m.kind as OpportunityKind,
        kindLabel: kindLabels[m.kind as OpportunityKind],
        reasons: d.reasons.slice(0, 2),
        sponsorship: d.sponsorship,
        openings: d.vacancies.length,
        decision: state.get(c.id) || null,
      })),
  };
}

/** Company detail plus this account's explanation (12.4). Scored fresh for the
 * one company so it always matches what is shown. */
export async function startupDetail(id: string) {
  const company = await companyDetail(id);
  if (!company) throw new AppError("not_found", 404);
  const [seeker, decision] = await Promise.all([
    loadSeeker(),
    db.companyDecision.findUnique({
      where: {
        workspaceId_companyId: {
          workspaceId: workspaceId(),
          companyId: company.id,
        },
      },
    }),
  ]);
  const [input] = await candidateCompanies(seeker, [company.id]);
  const match = input ? scoreCompany(seeker, input) : null;
  return {
    company,
    match: match ? { ...match, kindLabel: kindLabels[match.kind] } : null,
    decision: decision?.state || null,
  };
}

export async function decideCompany(
  companyId: string,
  state: "saved" | "dismissed" | null,
) {
  const exists = await db.company.findUnique({
    where: { id: companyId },
    select: { id: true },
  });
  if (!exists) throw new AppError("not_found", 404);
  const key = {
    workspaceId_companyId: { workspaceId: workspaceId(), companyId },
  };
  if (!state) {
    await db.companyDecision.deleteMany({ where: { companyId } });
    return { state: null };
  }
  await db.companyDecision.upsert({
    where: key,
    create: { workspaceId: workspaceId(), companyId, state },
    update: { state },
  });
  return { state };
}

/** Saved companies, for My Jobs (12.5). */
export async function savedStartups() {
  const saved = await db.companyDecision.findMany({
    where: { state: "saved" },
    orderBy: { updatedAt: "desc" },
  });
  const companies = await db.company.findMany({
    where: { id: { in: saved.map((s) => s.companyId) } },
    select: { id: true, name: true, domain: true, headquarters: true },
  });
  const matches = await db.companyMatch.findMany({
    where: { companyId: { in: saved.map((s) => s.companyId) } },
  });
  const kinds = new Map(
    matches.map((m) => [m.companyId, m.kind as OpportunityKind]),
  );
  return companies.map((c) => ({
    ...c,
    kindLabel: kinds.has(c.id) ? kindLabels[kinds.get(c.id)!] : null,
  }));
}
