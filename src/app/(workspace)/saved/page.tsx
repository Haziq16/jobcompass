import { redirect } from "next/navigation";
import { legacyRedirect, type SearchParams } from "@/lib/legacy-routes";
// Phase 6.7: the saved shortlist now lives in My Jobs.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  redirect(
    legacyRedirect("/my-jobs", await searchParams, [], { tab: "saved" }),
  );
}
