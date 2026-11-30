import { after } from "next/server";
import { z } from "@/lib/zod";
import { accountRequest } from "@/lib/account-request";
import { authorize } from "@/lib/authorization";
import { readJson } from "@/lib/http";
import { AppError } from "@/lib/contracts";
import { workspaceId } from "@/lib/workspace-context";
import { canUseStartups } from "@/lib/startup-access";
import { canonicalDomain } from "@/lib/companies/domain";
import { enqueue, refreshKey, runJobs, submitKey } from "@/lib/companies/jobs";
import { timed, timedJson } from "@/lib/request-context";
import {
  decideCompany,
  savedStartups,
  startupDetail,
  startupFilters,
  startupList,
} from "@/lib/companies/startups";
import {
  saveStartupProfile,
  startupProfile,
} from "@/lib/companies/startup-profile";
import { authDb } from "@/lib/db";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
type Context = { params: Promise<{ path?: string[] }> };

const testRun =
  process.env.JOBCOMPASS_TEST === "true" ||
  Boolean(process.env.JOBCOMPASS_BROWSER_CHECK_ID && !process.env.VERCEL);

/** Runs the queued job soon after the response, so a submission doesn't wait
 * for the next cron tick. The job's own lease stops double work. */
function runSoon(key: string) {
  if (testRun) return;
  after(() =>
    runJobs({ keys: [key], limit: 1, timeBudgetMs: 45000 }).catch(() =>
      console.error("company_job_failed"),
    ),
  );
}

function handler(req: Request, context: Context) {
  return accountRequest(req, async () => {
    const session = await authorize(req.headers, req.method);
    if (!canUseStartups(session?.user))
      throw new AppError("startups_unavailable", 403);
    const path = (await context.params).path || [];
    if (req.method === "GET" && !path[0]) {
      const params = Object.fromEntries(new URL(req.url).searchParams);
      return timedJson(
        await timed("db", () => startupList(startupFilters.parse(params))),
      );
    }
    if (req.method === "GET" && path[0] === "profile")
      return Response.json(await startupProfile());
    if (req.method === "GET" && path[0] === "saved")
      return Response.json(await savedStartups());
    if (req.method === "POST" && path[0] === "profile") {
      const data = z
        .object({
          values: z.unknown(),
          expectedRevision: z.number().int().min(0),
        })
        .strict()
        .parse(await readJson(req));
      return Response.json(
        await saveStartupProfile(data.values, data.expectedRevision),
      );
    }
    if (req.method === "POST" && path[0] === "decision") {
      const data = z
        .object({
          companyId: z.string().min(1).max(64),
          state: z.enum(["saved", "dismissed"]).nullable(),
        })
        .strict()
        .parse(await readJson(req));
      return Response.json(await decideCompany(data.companyId, data.state));
    }
    if (req.method === "GET" && path[0] && path[0] !== "jobs" && !path[1])
      return Response.json(await startupDetail(path[0]));
    if (req.method === "GET" && path[0] === "jobs" && path[1]) {
      const job = await authDb.backgroundJob.findFirst({
        // Status only; a shared submission may have been queued by someone else.
        where: { id: path[1] },
        select: { id: true, status: true, lastError: true, attempts: true },
      });
      if (!job) throw new AppError("not_found", 404);
      return Response.json(job);
    }
    if (req.method === "POST" && path[0] === "submit") {
      const { url } = z
        .object({ url: z.string().trim().min(4).max(2000) })
        .strict()
        .parse(await readJson(req));
      const full = /^https?:\/\//i.test(url) ? url : `https://${url}`;
      const domain = canonicalDomain(full);
      if (!domain) throw new AppError("unsafe_url", 400);
      const key = submitKey(domain);
      const job = await enqueue(
        "company.submit",
        key,
        { url: full },
        workspaceId(),
      );
      runSoon(key);
      return Response.json(
        { jobId: job.id, status: job.status },
        { status: 202 },
      );
    }
    if (req.method === "POST" && path[0] === "refresh") {
      const { companyId } = z
        .object({ companyId: z.string().min(1).max(64) })
        .strict()
        .parse(await readJson(req));
      const company = await authDb.company.findUnique({
        where: { id: companyId },
        select: { id: true, domain: true },
      });
      if (!company) throw new AppError("not_found", 404);
      if (!company.domain) throw new AppError("nothing_to_refresh", 409);
      const key = refreshKey(company.id);
      const job = await enqueue(
        "company.refresh",
        key,
        { companyId: company.id },
        workspaceId(),
      );
      runSoon(key);
      return Response.json(
        { jobId: job.id, status: job.status },
        { status: 202 },
      );
    }
    throw new AppError("not_found", 404);
  });
}
export { handler as GET, handler as POST };
