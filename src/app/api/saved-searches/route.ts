import { accountRequest } from "@/lib/account-request";
import { readJson } from "@/lib/http";
import {
  createSavedSearch,
  deleteSavedSearch,
  listSavedSearches,
  updateSavedSearch,
} from "@/lib/saved-searches";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  return accountRequest(req, async () =>
    Response.json({ searches: await listSavedSearches() }),
  );
}
export function POST(req: Request) {
  return accountRequest(req, async () =>
    Response.json(await createSavedSearch(await readJson(req)), {
      status: 201,
    }),
  );
}
export function PATCH(req: Request) {
  return accountRequest(req, async () =>
    Response.json(await updateSavedSearch(await readJson(req))),
  );
}
export function DELETE(req: Request) {
  return accountRequest(req, async () =>
    Response.json(
      await deleteSavedSearch(new URL(req.url).searchParams.get("id") || ""),
    ),
  );
}
