import { authDb } from "../db";
import { FRESH_DAYS, companyCapacity } from "./store";

/** Storage, freshness and failure counts. Codes only: never page contents,
 * URLs or account identifiers. AI usage is zero by design (S1: rules only). */
export async function companyOperations() {
  const staleBefore = new Date(Date.now() - FRESH_DAYS * 86400000);
  const [capacity, facts, staleFacts, jobErrors, providers, sourceFailures] =
    await Promise.all([
      companyCapacity(),
      authDb.companyFact.count(),
      authDb.companyFact.count({ where: { checkedAt: { lt: staleBefore } } }),
      authDb.backgroundJob.groupBy({
        by: ["status", "lastError"],
        _count: true,
      }),
      authDb.companyProviderState.findMany({
        select: {
          provider: true,
          failures: true,
          lastErrorCode: true,
          lastSuccessAt: true,
          lastFailureAt: true,
        },
      }),
      authDb.companySource.count({ where: { failures: { gt: 0 } } }),
    ]);
  return {
    storage: capacity,
    facts,
    staleFacts,
    sourceFailures,
    jobs: jobErrors.map((j) => ({
      status: j.status,
      error: j.lastError,
      count: j._count,
    })),
    providers,
    aiCalls: 0,
  };
}
