import { accountRequest } from "@/lib/account-request";
import { authorize } from "@/lib/authorization";
import { canUseMatches } from "@/lib/match-access";
import { jobWorkspace } from "@/lib/job-workspace";
import { z } from "@/lib/zod";
import { db } from "@/lib/db";
import { workspaceId } from "@/lib/workspace-context";
import { AppError } from "@/lib/contracts";
import { readJson } from "@/lib/http";
import { updateStudioApplication } from "@/lib/studio-application";
import { timed, timedJson } from "@/lib/request-context";
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  return accountRequest(req, async () => {
    const session = await authorize(req.headers, "GET");
    const params = new URL(req.url).searchParams;
    if (params.has("decision")) {
      if (!canUseMatches(session?.user))
        throw new AppError("matching_unavailable", 403);
      const catalogId = z
        .string()
        .regex(/^[a-f0-9]{64}$/)
        .parse(params.get("decision"));
      return Response.json({
        decision: await db.matchDecision.findUnique({
          where: {
            workspaceId_catalogId: { workspaceId: workspaceId(), catalogId },
          },
          select: { state: true, revision: true },
        }),
      });
    }
    return timedJson(
      await timed("db", () =>
        jobWorkspace(
          new URL(req.url).searchParams,
          canUseMatches(session?.user),
        ),
      ),
    );
  });
}
/**
 * "Did you submit? · Mark as Applied" after the employer hand-off (6.5). The
 * person confirms; JobCompass never submits. Repeating it keeps the first
 * Applied time and adds no second event.
 */
export function POST(req: Request) {
  return accountRequest(req, async () => {
    const data = z
      .object({
        action: z.literal("confirm_applied"),
        source: z.enum(["catalog", "workspace"]),
        id: z.string().min(1).max(100),
      })
      .strict()
      .parse(await readJson(req));
    if (data.source === "catalog" && !/^[a-f0-9]{64}$/.test(data.id))
      throw new AppError("not_found", 404);
    const result = await updateStudioApplication(
      data.source,
      data.id,
      "confirm_submission",
    );
    return Response.json({ application: result.application });
  });
}
