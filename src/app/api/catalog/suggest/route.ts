import { accountRequest } from "@/lib/account-request";
import { catalogSuggestions } from "@/lib/catalog-suggest";
import { timed, timedJson } from "@/lib/request-context";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  return accountRequest(req, async () => {
    const params = new URL(req.url).searchParams;
    const field = params.get("field") === "location" ? "location" : "query";
    return timedJson({
      suggestions: await timed("db", () =>
        catalogSuggestions(params.get("q") || "", field),
      ),
    });
  });
}
