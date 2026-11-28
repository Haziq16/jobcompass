import {
  BriefcaseBusiness,
  Search,
  Settings,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react";

export type NavAccess = { matches: boolean; ai: boolean };
export type NavEntry = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Other path prefixes that belong to this section. */
  includes: string[];
  /** Tools are secondary entries shown below the main places. */
  group: "main" | "tools";
  visible?: (access: NavAccess) => boolean;
};

/**
 * The single source of truth for workspace navigation. The sidebar, the
 * mobile menu and the page title in the top bar all read from this list, so a
 * label never differs between them.
 */
export const navigation: NavEntry[] = [
  {
    href: "/discover",
    label: "Discover",
    icon: Search,
    includes: [],
    group: "main",
  },
  {
    href: "/my-jobs",
    label: "My Jobs",
    icon: BriefcaseBusiness,
    includes: [
      "/queue",
      "/saved",
      "/jobs",
      "/applications",
      "/prepare",
      "/apply",
    ],
    group: "main",
  },
  {
    href: "/profile",
    label: "Profile",
    icon: UserRound,
    includes: ["/application-profile"],
    group: "main",
  },
  {
    href: "/settings",
    label: "Settings",
    icon: Settings,
    includes: ["/ats-methodology"],
    group: "main",
  },
  {
    href: "/assistant",
    label: "AI Studio",
    icon: Sparkles,
    includes: [],
    group: "tools",
    visible: (access) => access.ai,
  },
];

/** Sub-pages that keep a more specific title inside their section. */
const pageTitles: [prefix: string, title: string][] = [
  ["/queue", "To apply"],
  ["/saved", "Saved (job library)"],
  ["/jobs", "Job library"],
  ["/applications", "Applications"],
  ["/prepare", "Application preparation"],
  ["/apply", "Fill application"],
  ["/application-profile", "Application profile"],
  ["/ats-methodology", "ATS check methodology"],
];

function matches(pathname: string, prefix: string) {
  return pathname === prefix || pathname.startsWith(prefix + "/");
}

export function visibleNavigation(access: NavAccess) {
  return navigation.filter((entry) => !entry.visible || entry.visible(access));
}

export function activeSection(pathname: string) {
  return navigation.find(
    (entry) =>
      matches(pathname, entry.href) ||
      entry.includes.some((prefix) => matches(pathname, prefix)),
  );
}

export function pageTitle(pathname: string) {
  const section = activeSection(pathname);
  const page = pageTitles.find(([prefix]) => matches(pathname, prefix));
  if (section && page) return { section: section.label, page: page[1] };
  return { section: section?.label || "Workspace", page: null };
}

export type DiscoverView = "all" | "for-you" | "swipe";

/**
 * Reads the Discover view from the URL. List ("All jobs") is the default for
 * everyone. `?view=list` and the older `?forYou=true` keep working.
 */
export function discoverView(
  params: URLSearchParams,
  matches: boolean,
): DiscoverView {
  const view = params.get("view");
  if (view === "swipe" && matches) return "swipe";
  if (view === "for-you" || params.get("forYou") === "true") return "for-you";
  return "all";
}

export function discoverViewHref(params: URLSearchParams, view: DiscoverView) {
  // Keep the search words when switching; filters and pages belong to a view.
  const next = new URLSearchParams();
  for (const key of ["q", "location"]) {
    const value = params.get(key);
    if (value) next.set(key, value);
  }
  if (view !== "all") next.set("view", view);
  const query = next.toString();
  return query ? `/discover?${query}` : "/discover";
}

/** Turns the Discover URL into the catalogue API query for the chosen view. */
export function catalogQuery(params: URLSearchParams, forYou: boolean) {
  const query = new URLSearchParams(params);
  query.delete("view");
  query.delete("job");
  if (forYou) {
    query.set("forYou", "true");
    if (!query.get("sort")) query.set("sort", "match");
  } else query.delete("forYou");
  return query.toString();
}
