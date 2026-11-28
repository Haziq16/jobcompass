import { accountRequest } from "@/lib/account-request";
import { authDb } from "@/lib/db";
import { timed } from "@/lib/request-context";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/**
 * A one-row read that tells Discover whether the shared catalogue finished a
 * newer scan than the results on screen. It never starts refresh work.
 */
export function GET(req: Request) {
  return accountRequest(req, async () => {
    const sync = await timed("db", () =>
      authDb.catalogSync.findUnique({
        where: { id: "global" },
        select: { finishedAt: true, leaseUntil: true },
      }),
    );
    return Response.json({
      lastFinishedAt: sync?.finishedAt || null,
      refreshing: Boolean(sync && sync.leaseUntil > new Date()),
    });
  });
}
