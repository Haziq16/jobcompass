"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import CatalogDiscovery from "./CatalogDiscovery";
import MatchWorkspace from "./MatchWorkspace";
import { useMatchAccess } from "./MatchAccess";
import {
  discoverView,
  discoverViewHref,
  type DiscoverView,
} from "./navigation";

export default function DiscoveryHome() {
  const params = useSearchParams();
  const matches = useMatchAccess();
  const view = discoverView(params, matches);
  const views: [DiscoverView, string][] = [
    ["all", "All jobs"],
    ["for-you", "For you"],
    ...(matches ? [["swipe", "Swipe"] as [DiscoverView, string]] : []),
  ];
  return (
    <>
      <nav className="discover-view-switch" aria-label="Discover views">
        {views.map(([key, label]) => (
          <Link
            key={key}
            href={discoverViewHref(params, key)}
            aria-current={view === key ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
      {view === "swipe" ? (
        <MatchWorkspace />
      ) : (
        <CatalogDiscovery forYou={view === "for-you"} />
      )}
    </>
  );
}
