import { redirect } from "next/navigation";
import { legacyRedirect, type SearchParams } from "@/lib/legacy-routes";
// Phase 6.7: the queue's lists are My Jobs tabs; `?state=` picks the tab.
const tabFor: Record<string, string> = {
  saved: "saved",
  passed: "passed",
  removed: "removed",
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const tab = tabFor[String(params.state)] || "queued";
  redirect(legacyRedirect("/my-jobs", params, ["state"], { tab }));
}
