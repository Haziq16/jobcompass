import { Prisma } from "@prisma/client";
import { authDb } from "../db";
import { AppError } from "../contracts";
import { catalogBudget } from "../catalog-retention";
import { canonicalDomain } from "./domain";
import { EXTRACTOR, EXTRACTOR_VERSION, type ExtractedFact } from "./extract";

const MB = 1024 * 1024;
/** Facts not re-checked within this window are shown as stale. */
export const FRESH_DAYS = 90;
const companyTables = [
  "Company",
  "CompanyFact",
  "CompanySignal",
  "CompanySource",
  "CompanyMerge",
  "CompanyProviderState",
  "CompanyContact",
];

/** S2: company data has a hard cap inside the database budget, and never
 * grows once the database passes the backfill's 92% stop. */
export async function companyCapacity() {
  const capBytes = (Number(process.env.COMPANY_STORAGE_CAP_MB) || 25) * MB;
  const [row] = await authDb.$queryRaw<
    { db: bigint; companies: bigint; count: number }[]
  >`SELECT pg_database_size(current_database()) AS db,
      (SELECT COALESCE(SUM(pg_total_relation_size(c.oid)),0) FROM pg_class c
        WHERE c.relname IN (${Prisma.join(companyTables)}) AND c.relkind = 'r') AS companies,
      (SELECT COUNT(*)::int FROM "Company") AS count`;
  const { budgetBytes } = catalogBudget();
  const usedBytes = Number(row.db);
  const companyBytes = Number(row.companies);
  return {
    capBytes,
    companyBytes,
    companies: row.count,
    bytesPerCompany: row.count ? Math.round(companyBytes / row.count) : 0,
    databaseBytes: usedBytes,
    writesAllowed: companyBytes < capBytes && usedBytes < budgetBytes * 0.92,
  };
}

export async function assertCompanyRoom() {
  if (!(await companyCapacity()).writesAllowed)
    throw new AppError("company_storage_full", 507);
}

/** The existing company for a domain or applicant-tracking board, if any. */
export async function findCompany(input: {
  domain?: string | null;
  board?: string | null;
}) {
  const domain = input.domain ? canonicalDomain(input.domain) : null;
  if (domain) {
    const found = await authDb.company.findFirst({
      where: {
        status: "active",
        OR: [{ domain }, { altDomains: { has: domain } }],
      },
    });
    if (found) return found;
  }
  if (input.board) {
    const source = await authDb.companySource.findUnique({
      where: {
        provider_externalId: { provider: "catalog", externalId: input.board },
      },
      include: { company: true },
    });
    if (source?.company?.status === "active") return source.company;
    if (source?.company?.mergedIntoId)
      return authDb.company.findUnique({
        where: { id: source.company.mergedIntoId },
      });
  }
  return null;
}

/** Creates or reuses one company, deduplicated by domain and ATS board. */
export async function upsertCompany(input: {
  name: string;
  domain?: string | null;
  board?: string | null;
  boardUrl?: string | null;
}) {
  const domain = input.domain ? canonicalDomain(input.domain) : null;
  let company = await findCompany({ domain, board: input.board });
  if (!company) {
    await assertCompanyRoom();
    company = await authDb.company
      .create({ data: { name: input.name.slice(0, 200), domain } })
      .catch(async (e) => {
        // A concurrent run created it first.
        if (e?.code === "P2002" && domain)
          return authDb.company.findUniqueOrThrow({ where: { domain } });
        throw e;
      });
  } else if (domain && !company.domain) {
    company = await authDb.company.update({
      where: { id: company.id },
      data: { domain },
    });
  }
  if (input.board)
    await authDb.companySource.upsert({
      where: {
        provider_externalId: { provider: "catalog", externalId: input.board },
      },
      create: {
        provider: "catalog",
        externalId: input.board,
        url: input.boardUrl || "",
        companyId: company.id,
      },
      update: { companyId: company.id },
    });
  return company;
}

const columnFields = [
  "name",
  "description",
  "headquarters",
  "sizeRange",
  "careersUrl",
  "workplace",
  "sponsorship",
] as const;

/** Stores facts with their source, then refreshes the company's summary
 * columns from the most confident fact per field. */
export async function recordFacts(
  companyId: string,
  facts: ExtractedFact[],
  source: { url: string; type: string },
) {
  const now = new Date();
  for (const f of facts) {
    const values = {
      value: f.value.slice(0, 1000),
      basis: f.basis,
      checkedAt: now,
      quote: f.quote?.slice(0, 300) || null,
      confidence: f.confidence,
      version: EXTRACTOR_VERSION,
    };
    await authDb.companyFact.upsert({
      where: {
        companyId_field_sourceUrl: {
          companyId,
          field: f.field,
          sourceUrl: source.url,
        },
      },
      create: {
        ...values,
        companyId,
        field: f.field,
        sourceUrl: source.url,
        sourceType: source.type,
        eventAt: f.eventAt || null,
        extractor: EXTRACTOR,
      },
      update: values,
    });
  }
  const all = await authDb.companyFact.findMany({
    where: { companyId, field: { in: [...columnFields] } },
    orderBy: [{ confidence: "desc" }, { checkedAt: "desc" }],
  });
  const data: Record<string, string> = {};
  for (const f of all) if (!(f.field in data)) data[f.field] = f.value;
  const tags = await authDb.companyFact.findFirst({
    where: { companyId, field: "industries" },
    orderBy: { checkedAt: "desc" },
  });
  await authDb.company.update({
    where: { id: companyId },
    data: {
      ...data,
      ...(tags ? { industries: tags.value.split(",") } : {}),
      lastCheckedAt: now,
    },
  });
}

type Moved = {
  facts: string[];
  signals: string[];
  sources: string[];
  altDomains: string[];
  domain: string | null;
};

/** Merges a duplicate into another company. Logged and reversible: rows that
 * would collide stay on the old record, nothing is deleted. */
export async function mergeCompanies(
  fromId: string,
  intoId: string,
  reason: string,
) {
  if (fromId === intoId) throw new AppError("same_company", 400);
  return authDb.$transaction(async (tx) => {
    const from = await tx.company.findUniqueOrThrow({ where: { id: fromId } });
    const into = await tx.company.findUniqueOrThrow({ where: { id: intoId } });
    const key = (a: string, b: string) => `${a} ${b}`;
    const intoFacts = new Set(
      (
        await tx.companyFact.findMany({
          where: { companyId: intoId },
          select: { field: true, sourceUrl: true },
        })
      ).map((f) => key(f.field, f.sourceUrl)),
    );
    const intoSignals = new Set(
      (
        await tx.companySignal.findMany({
          where: { companyId: intoId },
          select: { kind: true, url: true },
        })
      ).map((s) => key(s.kind, s.url)),
    );
    const moved: Moved = {
      facts: (await tx.companyFact.findMany({ where: { companyId: fromId } }))
        .filter((f) => !intoFacts.has(key(f.field, f.sourceUrl)))
        .map((f) => f.id),
      signals: (
        await tx.companySignal.findMany({ where: { companyId: fromId } })
      )
        .filter((s) => !intoSignals.has(key(s.kind, s.url)))
        .map((s) => s.id),
      sources: (
        await tx.companySource.findMany({ where: { companyId: fromId } })
      ).map((s) => s.id),
      altDomains: [from.domain, ...from.altDomains].filter(
        (d): d is string => Boolean(d) && !into.altDomains.includes(d!),
      ),
      domain: from.domain,
    };
    await tx.companyFact.updateMany({
      where: { id: { in: moved.facts } },
      data: { companyId: intoId },
    });
    await tx.companySignal.updateMany({
      where: { id: { in: moved.signals } },
      data: { companyId: intoId },
    });
    await tx.companySource.updateMany({
      where: { id: { in: moved.sources } },
      data: { companyId: intoId },
    });
    // The old record releases its domain so the unique index stays valid.
    await tx.company.update({
      where: { id: fromId },
      data: { status: "merged", mergedIntoId: intoId, domain: null },
    });
    await tx.company.update({
      where: { id: intoId },
      data: { altDomains: [...into.altDomains, ...moved.altDomains] },
    });
    return tx.companyMerge.create({
      data: { fromId, intoId, reason: reason.slice(0, 200), snapshot: moved },
    });
  });
}

export async function undoMerge(mergeId: string) {
  return authDb.$transaction(async (tx) => {
    const merge = await tx.companyMerge.findUniqueOrThrow({
      where: { id: mergeId },
    });
    if (merge.undoneAt) return merge;
    const moved = merge.snapshot as Moved;
    await tx.companyFact.updateMany({
      where: { id: { in: moved.facts } },
      data: { companyId: merge.fromId },
    });
    await tx.companySignal.updateMany({
      where: { id: { in: moved.signals } },
      data: { companyId: merge.fromId },
    });
    await tx.companySource.updateMany({
      where: { id: { in: moved.sources } },
      data: { companyId: merge.fromId },
    });
    const into = await tx.company.findUniqueOrThrow({
      where: { id: merge.intoId },
    });
    await tx.company.update({
      where: { id: merge.intoId },
      data: {
        altDomains: into.altDomains.filter(
          (d) => !moved.altDomains.includes(d),
        ),
      },
    });
    await tx.company.update({
      where: { id: merge.fromId },
      data: { status: "active", mergedIntoId: null, domain: moved.domain },
    });
    return tx.companyMerge.update({
      where: { id: mergeId },
      data: { undoneAt: new Date() },
    });
  });
}

/** A fact's display basis: older than the freshness window means stale. */
export function factBasis(fact: { basis: string; checkedAt: Date }) {
  return Date.now() - fact.checkedAt.valueOf() > FRESH_DAYS * 86400000
    ? "stale"
    : fact.basis;
}
