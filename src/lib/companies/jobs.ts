import { authDb } from "../db";
import { AppError } from "../contracts";
import { companyProviders, provider, recordProviderOutcome } from "./providers";
import type { FetchDeps } from "./public-fetch";

/** Background work types. Payloads hold public inputs only (a URL or id). */
export type JobType = "company.submit" | "company.refresh";
const MAX_ATTEMPTS = 3;
const LEASE_MS = 120000;
const SUBMITS_PER_DAY = 10;
const REFRESHES_PER_DAY = 30;

async function underDailyLimit(
  type: JobType,
  requester: string,
  limit: number,
) {
  const count = await authDb.backgroundJob.count({
    where: {
      type,
      requester,
      createdAt: { gt: new Date(Date.now() - 86400000) },
    },
  });
  if (count >= limit) throw new AppError("rate_limited", 429);
}

/** Queues work once per idempotency key; a repeat returns the existing job. */
export async function enqueue(
  type: JobType,
  key: string,
  payload: Record<string, string>,
  requester: string | null,
) {
  const existing = await authDb.backgroundJob.findUnique({ where: { key } });
  if (existing) return existing;
  if (requester)
    await underDailyLimit(
      type,
      requester,
      type === "company.submit" ? SUBMITS_PER_DAY : REFRESHES_PER_DAY,
    );
  return authDb.backgroundJob
    .create({ data: { type, key, payload, requester } })
    .catch(async (e) => {
      if (e?.code === "P2002")
        return authDb.backgroundJob.findUniqueOrThrow({ where: { key } });
      throw e;
    });
}

export function submitKey(domain: string) {
  return `submit:${domain}:${new Date().toISOString().slice(0, 10)}`;
}
/** At most one refresh per company per hour, shared by every account. */
export function refreshKey(companyId: string) {
  return `refresh:${companyId}:${new Date().toISOString().slice(0, 13)}`;
}

export async function cancelJob(id: string) {
  const { count } = await authDb.backgroundJob.updateMany({
    where: { id, status: "queued" },
    data: { status: "cancelled" },
  });
  return count === 1;
}

async function perform(
  job: { type: string; payload: unknown },
  deps?: FetchDeps,
) {
  const payload = job.payload as Record<string, string>;
  if (job.type === "company.submit") {
    const p = provider("manual-url");
    try {
      const id = await p.fetchCompany!(payload.url, deps);
      await recordProviderOutcome(p.id);
      return id;
    } catch (e) {
      await recordProviderOutcome(p.id, e);
      throw e;
    }
  }
  if (job.type === "company.refresh") {
    const p = provider("manual-url");
    try {
      await p.refresh!(payload.companyId, deps);
      await recordProviderOutcome(p.id);
      return payload.companyId;
    } catch (e) {
      await recordProviderOutcome(p.id, e);
      throw e;
    }
  }
  throw new AppError("unknown_job", 400);
}

// Errors that will not change on retry.
const final = new Set([
  "unsafe_url",
  "robots_disallowed",
  "unsupported_content",
  "unknown_job",
  "provider_unavailable",
]);

/** Runs due jobs under per-job leases: bounded concurrency and time, retry
 * with backoff, codes only in `lastError`. Called by the existing cron. */
export async function runJobs(
  options: {
    limit?: number;
    timeBudgetMs?: number;
    keys?: string[];
    deps?: FetchDeps;
  } = {},
) {
  const started = Date.now();
  const now = new Date();
  const due = await authDb.backgroundJob.findMany({
    where: {
      status: { in: ["queued", "running"] },
      nextRunAt: { lte: now },
      OR: [{ leaseUntil: null }, { leaseUntil: { lt: now } }],
      ...(options.keys ? { key: { in: options.keys } } : {}),
    },
    orderBy: { nextRunAt: "asc" },
    take: Math.min(20, options.limit || 8),
  });
  const result = { done: 0, failed: 0, retried: 0, skipped: 0 };
  const queue = [...due];
  await Promise.all(
    Array.from({ length: 2 }, async () => {
      while (queue.length) {
        const job = queue.shift()!;
        if (Date.now() - started > (options.timeBudgetMs || 60000)) {
          result.skipped++;
          continue;
        }
        const claimed = await authDb.backgroundJob.updateMany({
          where: {
            id: job.id,
            status: { in: ["queued", "running"] },
            OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }],
          },
          data: {
            status: "running",
            leaseUntil: new Date(Date.now() + LEASE_MS),
            attempts: { increment: 1 },
          },
        });
        if (!claimed.count) continue;
        try {
          await perform(job, options.deps);
          await authDb.backgroundJob.update({
            where: { id: job.id },
            data: { status: "done", leaseUntil: null, lastError: null },
          });
          result.done++;
        } catch (e) {
          const code = e instanceof AppError ? e.code : "unexpected";
          const attempts = job.attempts + 1;
          const retry = !final.has(code) && attempts < MAX_ATTEMPTS;
          await authDb.backgroundJob.update({
            where: { id: job.id },
            data: {
              status: retry ? "queued" : "failed",
              leaseUntil: null,
              lastError: code,
              nextRunAt: new Date(Date.now() + 2 ** attempts * 60000),
            },
          });
          if (retry) result.retried++;
          else result.failed++;
        }
      }
    }),
  );
  return result;
}

/** One cron tick: seed a batch of catalogue employers, then run due jobs. */
export async function companyTick(deps?: FetchDeps) {
  let seeded = 0;
  let paused: string | undefined;
  const seed = companyProviders.find((p) => p.id === "catalog");
  try {
    seeded = (await seed?.discover?.(200)) || 0;
    await recordProviderOutcome("catalog");
  } catch (e) {
    await recordProviderOutcome("catalog", e);
    if (!(e instanceof AppError && e.code === "company_storage_full")) throw e;
    paused = e.code;
  }
  return {
    seeded,
    ...(paused ? { paused } : {}),
    ...(await runJobs({ deps })),
  };
}
