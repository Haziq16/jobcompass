import { accountRequest } from "@/lib/account-request";
import { listCatalog } from "@/lib/catalog";
import { apiError } from "@/lib/http";
import { timed, timedJson } from "@/lib/request-context";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  return accountRequest(req, async () => {
    try {
      const result = await timed("db", () =>
        listCatalog(new URL(req.url).searchParams),
      );
      return timedJson(result);
    } catch (error) {
      return apiError(error);
    }
  });
}
