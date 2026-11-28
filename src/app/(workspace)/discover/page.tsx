import { Suspense } from "react";
import { redirect } from "next/navigation";
import DiscoveryHome from "@/components/workspace/DiscoveryHome";
import { legacyRedirect, type SearchParams } from "@/lib/legacy-routes";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  // List is now the default view, so `?view=list` bookmarks open plain /discover.
  if (params.view === "list")
    redirect(legacyRedirect("/discover", params, ["view"]));
  return (
    <Suspense fallback={<p role="status">Loading discovery…</p>}>
      <DiscoveryHome />
    </Suspense>
  );
}
