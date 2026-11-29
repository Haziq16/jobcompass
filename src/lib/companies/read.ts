import { authDb } from "../db";
import { factBasis } from "./store";

/** One company with every displayed fact tied to its source and checked date,
 * and vacancies read live from the job catalogue. */
export async function companyDetail(id: string) {
  const company = await authDb.company.findUnique({
    where: { id },
    include: {
      facts: { orderBy: [{ field: "asc" }, { confidence: "desc" }] },
      signals: { orderBy: { discoveredAt: "desc" }, take: 20 },
      sources: true,
    },
  });
  if (!company) return null;
  if (company.status === "merged" && company.mergedIntoId)
    return companyDetail(company.mergedIntoId);
  const boards = company.sources
    .filter((s) => s.provider === "catalog")
    .map((s) => s.externalId);
  const vacancies = boards.length
    ? await authDb.catalogJob.findMany({
        where: { boardId: { in: boards }, active: true },
        select: {
          id: true,
          title: true,
          location: true,
          applyUrl: true,
          firstSeen: true,
          experienceLevel: true,
          workplace: true,
          jobFunction: true,
        },
        orderBy: { firstSeen: "desc" },
        take: 50,
      })
    : [];
  return {
    id: company.id,
    name: company.name,
    domain: company.domain,
    description: company.description,
    headquarters: company.headquarters,
    sizeRange: company.sizeRange,
    careersUrl: company.careersUrl,
    workplace: company.workplace,
    sponsorship: company.sponsorship,
    lastCheckedAt: company.lastCheckedAt,
    facts: company.facts.map((f) => ({
      field: f.field,
      value: f.value,
      basis: factBasis(f),
      sourceUrl: f.sourceUrl,
      sourceType: f.sourceType,
      checkedAt: f.checkedAt,
      eventAt: f.eventAt,
      quote: f.quote,
    })),
    signals: company.signals,
    sources: company.sources.map((s) => ({
      provider: s.provider,
      url: s.url,
      lastCheckedAt: s.lastCheckedAt,
    })),
    vacancies,
  };
}
