// Display rules for catalogue rows and the Discover header. Pure functions so
// the wording for unknown values is tested, never guessed.

export const FILTER_KEYS = [
  "employer",
  "since",
  "freshness",
  "platform",
  "remote",
] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

const platforms: Record<string, string> = {
  greenhouse: "Greenhouse",
  lever: "Lever",
  "lever-eu": "Lever EU",
  ashby: "Ashby",
  workable: "Workable",
  recruitee: "Recruitee",
};
const windows: Record<string, string> = {
  "1h": "Last hour",
  "24h": "Last 24 hours",
  "7d": "Last 7 days",
};

/** Active filters as removable chips. `freshness` only modifies `since`. */
export function activeFilters(params: URLSearchParams) {
  const chips: { key: FilterKey; label: string }[] = [];
  const employer = params.get("employer");
  if (employer) chips.push({ key: "employer", label: `Company: ${employer}` });
  const since = params.get("since");
  if (since && windows[since])
    chips.push({
      key: "since",
      label: `${windows[since]}${params.get("freshness") === "found" ? " (found)" : ""}`,
    });
  const platform = params.get("platform");
  if (platform)
    chips.push({
      key: "platform",
      label: `Source: ${platforms[platform] || platform}`,
    });
  if (params.get("remote") === "true")
    chips.push({ key: "remote", label: "Remote roles" });
  return chips;
}

/** "Showing 1–30 of 3,005 jobs matching your search". */
export function countLabel(
  total: number,
  page: number,
  pageSize: number,
  searching: boolean,
) {
  if (total === 0)
    return searching ? "No jobs match this search" : "No jobs yet";
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const range =
    first > total
      ? `${total.toLocaleString("en-US")} ${total === 1 ? "job" : "jobs"}`
      : `Showing ${first.toLocaleString("en-US")}–${last.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} ${total === 1 ? "job" : "jobs"}`;
  return searching ? `${range} matching your search` : range;
}

type Place = { location: string | null; remote: boolean | null };

/** Location and remote scope, saying "not stated" instead of guessing. */
export function locationLabel(job: Place) {
  const location = job.location?.trim();
  if (job.remote === true)
    return location && !/^remote$/i.test(location)
      ? `Remote · ${location}`
      : "Remote · region not stated";
  return location || "Location not stated";
}

export function timeAgo(value: string, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - Date.parse(value)) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.round(hours / 24);
  if (days < 60) return `${days} ${days === 1 ? "day" : "days"} ago`;
  return new Date(value).toLocaleDateString("en-GB", {
    month: "short",
    year: "numeric",
  });
}

type Dated = {
  publishedAt: string | null;
  firstSeen: string;
  discoveredAfterBaseline: boolean;
};

/** "Posted" only when the feed supplies a date; otherwise when it was found. */
export function dateSignal(job: Dated, now = Date.now()) {
  if (job.publishedAt) return `Posted ${timeAgo(job.publishedAt, now)}`;
  if (job.discoveredAfterBaseline)
    return `Found ${timeAgo(job.firstSeen, now)}`;
  return `First indexed ${timeAgo(job.firstSeen, now)}`;
}

/** The one extra fact that tells similar rows apart. */
export function rowSignal(
  job: Dated & {
    salaryText: string | null;
    recommendation?: { reasons: string[] };
  },
  forYou: boolean,
  now = Date.now(),
) {
  if (forYou && job.recommendation?.reasons[0])
    return job.recommendation.reasons[0];
  if (job.salaryText?.trim()) return job.salaryText.trim();
  return dateSignal(job, now);
}

/** What the chosen order means, shown beside the count. */
export function sortMeaning(sort: string) {
  return (
    {
      match:
        "Best match first: your CV and target roles, then location and date.",
      relevance: "Most relevant titles and companies first, then newest.",
      latest: "Newest first, by the employer's posting date when supplied.",
      found: "Most recently added to JobCompass first.",
    }[sort] || "Newest first, by the employer's posting date when supplied."
  );
}
