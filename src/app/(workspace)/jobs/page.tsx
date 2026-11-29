import { redirect } from "next/navigation";
import { legacyRedirect, type SearchParams } from "@/lib/legacy-routes";
// Phase 6.7: the job library is the My Jobs "All jobs" tab.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  redirect(legacyRedirect("/my-jobs", await searchParams, [], { tab: "all" }));
}
