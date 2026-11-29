// Display rules for catalogue rows and the Discover header. Pure functions so
// the wording for unknown values is tested, never guessed.

/** Every URL key that narrows the search; "Clear all" removes them all. */
export const FILTER_KEYS = [
  "employer",
  "since",
  "freshness",
  "after",
  "platform",
  "remote",
  "experience",
  "workplace",
  "region",
  "type",
  "team",
  "country",
  "city",
  "salaryMin",
  "currency",
  "salaryOnly",
  "visa",
  "languages",
  "education",
  "skills",
  "company",
  "source",
  "exclude",
  "excludeIn",
  "hide",
  "known",
] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

export const optionLabels: Record<string, Record<string, string>> = {
  experience: {
    intern: "Internship",
    graduate: "Graduate",
    entry: "Entry level",
    mid: "Mid level",
    senior: "Senior",
    lead: "Lead or above",
  },
  workplace: { remote: "Remote", hybrid: "Hybrid", onsite: "On-site" },
  type: {
    fulltime: "Full-time",
    parttime: "Part-time",
    contract: "Contract",
    temporary: "Temporary",
    internship: "Internship",
  },
  team: {
    engineering: "Engineering",
    data: "Data",
    design: "Design",
    product: "Product",
    project_management: "Project management",
    marketing: "Marketing",
    sales: "Sales",
    customer_success: "Customer success",
    operations: "Operations",
    finance: "Finance",
    people: "People",
    legal: "Legal and compliance",
    healthcare: "Healthcare",
    education: "Education",
    hospitality: "Hospitality",
    trades: "Skilled trades",
    other: "Other",
  },
  visa: {
    sponsors: "Mentions visa sponsorship",
    "hide-no": "Hide jobs that rule out sponsorship",
  },
  education: {
    none: "No degree",
    high_school: "High school",
    bachelor: "Bachelor's",
    master: "Master's",
    doctorate: "Doctorate",
  },
  hide: { saved: "Saved", applied: "Applied", skipped: "Skipped" },
  source: {
    greenhouse: "Greenhouse",
    lever: "Lever",
    "lever-eu": "Lever EU",
    ashby: "Ashby",
    workable: "Workable",
    recruitee: "Recruitee",
  },
};
const platforms = optionLabels.source;
const windows: Record<string, string> = {
  "1h": "Last hour",
  "24h": "Last 24 hours",
  "7d": "Last 7 days",
};
const listOf = (params: URLSearchParams, key: string) =>
  params
    .getAll(key)
    .flatMap((v) => v.split(","))
    .map((v) => v.trim())
    .filter(Boolean);

export type FilterChip = {
  key: FilterKey;
  label: string;
  /** URL changes that remove just this chip. */
  remove: Record<string, string>;
};

/** Active filters as removable chips, one per chosen value. */
export function activeFilters(params: URLSearchParams): FilterChip[] {
  const chips: FilterChip[] = [];
  const single = (key: FilterKey, label: string, extra: string[] = []) =>
    chips.push({
      key,
      label,
      remove: Object.fromEntries([key, ...extra].map((k) => [k, ""])),
    });
  const multi = (
    key: FilterKey,
    prefix: string,
    labels?: Record<string, string>,
  ) => {
    const values = listOf(params, key);
    for (const value of values)
      chips.push({
        key,
        label: `${prefix}${labels?.[value] || value}`,
        remove: { [key]: values.filter((v) => v !== value).join(",") },
      });
  };
  const employer = params.get("employer");
  if (employer) single("employer", `Company: ${employer}`);
  multi("company", "Company: ");
  const since = params.get("since");
  if (since && windows[since])
    single(
      "since",
      `${windows[since]}${params.get("freshness") === "found" ? " (found)" : ""}`,
      ["freshness"],
    );
  if (params.get("after") && !Number.isNaN(Date.parse(params.get("after")!)))
    single("after", "New since last visit");
  const platform = params.get("platform");
  if (platform)
    single("platform", `Source: ${platforms[platform] || platform}`);
  multi("source", "Source: ", platforms);
  if (params.get("remote") === "true") single("remote", "Remote roles");
  multi("experience", "", optionLabels.experience);
  multi("workplace", "", optionLabels.workplace);
  if (params.get("region"))
    single("region", `Remote region: ${params.get("region")}`);
  multi("type", "", optionLabels.type);
  multi("team", "Team: ", optionLabels.team);
  multi("country", "Country: ");
  if (params.get("city")) single("city", `City: ${params.get("city")}`);
  const minimum = Number(params.get("salaryMin"));
  if (minimum > 0 && params.get("currency"))
    single(
      "salaryMin",
      `Salary from ${minimum.toLocaleString("en-US")} ${params.get("currency")} a year`,
      ["currency"],
    );
  if (params.get("salaryOnly") === "true")
    single("salaryOnly", "Only with salary");
  const visa = params.get("visa");
  if (visa && optionLabels.visa[visa]) single("visa", optionLabels.visa[visa]);
  multi("languages", "Speaks: ");
  const education = params.get("education");
  if (education && optionLabels.education[education])
    single("education", `Education: ${optionLabels.education[education]}`);
  multi("skills", "Skill: ");
  multi("exclude", "Not: ");
  multi("hide", "Hide ", optionLabels.hide);
  return chips;
}

/** "Showing 1–30 of 3,005 jobs matching your search". */
export function countLabel(
  total: number,
  page: number,
  pageSize: number,
  searching: boolean,
  /** The server stopped counting at `total`; there are more. */
  capped = false,
) {
  if (total === 0)
    return searching ? "No jobs match this search" : "No jobs yet";
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const range =
    first > total
      ? `${total.toLocaleString("en-US")} ${total === 1 ? "job" : "jobs"}`
      : `Showing ${first.toLocaleString("en-US")}–${last.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}${capped ? "+" : ""} ${total === 1 ? "job" : "jobs"}`;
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

type RowFacts = {
  experienceLevel?: string | null;
  workplace?: string | null;
  remoteRegion?: string | null;
  salaryText?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  salaryPeriod?: string | null;
  sponsorship?: string | null;
  topSkills?: string[];
};
const periods: Record<string, string> = {
  year: "a year",
  month: "a month",
  week: "a week",
  day: "a day",
  hour: "an hour",
};
const money = (value: number) =>
  value >= 1000
    ? `${Math.round(value / 100) / 10}k`.replace(".0k", "k")
    : value.toLocaleString("en-US");

/** Salary as stated: the feed's own text first, else the parsed range. */
export function salaryLabel(job: RowFacts) {
  if (job.salaryText?.trim()) return job.salaryText.trim();
  if (job.salaryMin && job.salaryCurrency && job.salaryPeriod) {
    const range =
      job.salaryMax && job.salaryMax !== job.salaryMin
        ? `${money(job.salaryMin)}–${money(job.salaryMax)}`
        : money(job.salaryMin);
    return `${job.salaryCurrency} ${range} ${periods[job.salaryPeriod] || ""}`.trim();
  }
  return "Salary not listed";
}

/** Short facts for a result row (Phase 4.9). Unknown level/workplace is omitted. */
export function rowFacts(job: RowFacts) {
  const facts: string[] = [];
  const level =
    job.experienceLevel && optionLabels.experience[job.experienceLevel];
  if (level) facts.push(level);
  const place = job.workplace && optionLabels.workplace[job.workplace];
  if (place)
    facts.push(
      job.workplace === "remote" && job.remoteRegion
        ? `Remote (${job.remoteRegion})`
        : place,
    );
  facts.push(salaryLabel(job));
  if (job.sponsorship === "mentions") facts.push("Mentions visa sponsorship");
  if (job.sponsorship === "no") facts.push("No visa sponsorship");
  return facts;
}
