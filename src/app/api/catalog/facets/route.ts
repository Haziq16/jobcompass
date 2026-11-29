import { accountRequest } from "@/lib/account-request";
import { facetCounts } from "@/lib/catalog-facet-counts";
import { timed, timedJson } from "@/lib/request-context";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Option counts for the Discover filter bar; `counts` is null when too slow. */
export function GET(req: Request) {
  return accountRequest(req, async () =>
    timedJson({
      counts: await timed("db", () =>
        facetCounts(new URL(req.url).searchParams),
      ),
    }),
  );
}
