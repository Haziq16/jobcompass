"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import CatalogDiscovery from "./CatalogDiscovery";
import MatchWorkspace from "./MatchWorkspace";
import { useMatchAccess, useStartupAccess } from "./MatchAccess";
import dynamic from "next/dynamic";
import {
  discoverView,
  discoverViewHref,
  type DiscoverView,
} from "./navigation";

// Own chunk: the owner-only Startups screen doesn't slow the job list's load.
const StartupDiscovery = dynamic(() => import("./StartupDiscovery"));

export default function DiscoveryHome() {
  const params = useSearchParams();
  const matches = useMatchAccess();
  const startups = useStartupAccess();
  const view = discoverView(params, matches, startups);
  const views: [DiscoverView, string][] = [
    ["all", "All jobs"],
    ["for-you", "For you"],
    ...(matches ? [["swipe", "Swipe"] as [DiscoverView, string]] : []),
    ...(startups ? [["startups", "Startups"] as [DiscoverView, string]] : []),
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
      ) : view === "startups" ? (
        <StartupDiscovery />
      ) : (
        <CatalogDiscovery forYou={view === "for-you"} />
      )}
    </>
  );
}
