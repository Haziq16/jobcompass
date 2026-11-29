import { db } from "./db";
import { safeUrl } from "./contracts";

// One read model for My Jobs (Phase 6.2). It reads the account's own rows
// (shortlist saves, swipe decisions, job sources and applications) and merges
// a swipe decision with a saved job only when they share a real identity: the
// catalogue providerId stored on the job's source, or the same apply URL.
// Nothing is rewritten; both origins and both sets of controls stay.

export const applicationStages = [
  "preparing",
  "applied",
  "interview",
  "offer",
  "closed",
] as const;
export type ApplicationStage = (typeof applicationStages)[number];
const stageOf: Record<string, ApplicationStage> = {
  Saved: "preparing",
  Preparing: "preparing",
  Applied: "applied",
  Interview: "interview",
  Offer: "offer",
  Rejected: "closed",
  Withdrawn: "closed",
};
export const stageLabels: Record<ApplicationStage, string> = {
  preparing: "Preparing",
  applied: "Applied",
  interview: "Interview",
  offer: "Offer",
  closed: "Closed",
};

export type NextAction =
  | { kind: "handoff"; label: string }
  | { kind: "prepare"; label: string }
  | { kind: "stage"; label: string }
  | { kind: "none"; label: string };

export type MyJobRow = {
  /** Workspace job id when there is a saved copy, else the catalogue id. */
  id: string;
  source: "workspace" | "catalog";
  jobId: string | null;
  catalogId: string | null;
  title: string;
  employer: string;
  location: string | null;
  applyUrl: string | null;
  origins: ("Shortlist" | "Swipe" | "Library")[];
  date: string;
  stage: string;
  notes: string | null;
  tags: string[];
  saved: boolean;
  skipped: boolean;
  decision: {
    id: string;
    catalogId: string;
    state: string;
    priority: number;
    revision: number;
  } | null;
  application: {
    id: string;
    status: string;
    notes: string;
    url: string | null;
    appliedAt: string | null;
    followUpAt: string | null;
  } | null;
  nextAction: NextAction;
};

const LIMIT = 1000;

function nextAction(row: Omit<MyJobRow, "nextAction">): NextAction {
  const status = row.application?.status;
  if (status === "Applied") return { kind: "stage", label: "Record a reply" };
  if (status === "Interview")
    return { kind: "stage", label: "Record the outcome" };
  if (status === "Offer")
    return { kind: "stage", label: "Record your decision" };
  if (status === "Rejected" || status === "Withdrawn")
    return { kind: "none", label: "Closed" };
  if (status === "Preparing" || status === "Saved")
    return row.applyUrl
      ? { kind: "handoff", label: "Open employer form" }
      : { kind: "prepare", label: "Continue preparing" };
  if (row.decision?.state === "queued" || row.saved)
    return { kind: "prepare", label: "Prepare application" };
  return row.applyUrl
    ? { kind: "handoff", label: "Open employer form" }
    : { kind: "none", label: "No next step" };
}

function applyUrlOf(
  sources: {
    applyLinks: unknown;
    primaryUrl: string | null;
    sourceUrl: string | null;
  }[],
) {
  const links = sources.flatMap((s) =>
    Array.isArray(s.applyLinks)
      ? (s.applyLinks as { url?: string; direct?: boolean }[])
      : [],
  );
  links.sort((a, b) => Number(Boolean(b.direct)) - Number(Boolean(a.direct)));
  return (
    links.map((l) => safeUrl(l.url)).find(Boolean) ||
    sources.map((s) => safeUrl(s.primaryUrl)).find(Boolean) ||
    sources.map((s) => safeUrl(s.sourceUrl)).find(Boolean) ||
    null
  );
}

/** Every job the account has kept, merged by identity. Bounded per source. */
export async function myJobRows(): Promise<MyJobRow[]> {
  const [jobs, decisions] = await Promise.all([
    db.job.findMany({
      where: { hidden: false },
      select: {
        id: true,
        title: true,
        employer: true,
        location: true,
        firstSeen: true,
        skippedAt: true,
        saved: { select: { notes: true, tags: true, createdAt: true } },
        application: {
          select: {
            id: true,
            status: true,
            notes: true,
            url: true,
            appliedAt: true,
            followUpAt: true,
            updatedAt: true,
          },
        },
        sources: {
          select: {
            providerId: true,
            primaryUrl: true,
            sourceUrl: true,
            applyLinks: true,
          },
        },
      },
      orderBy: { firstSeen: "desc" },
      take: LIMIT,
    }),
    db.matchDecision.findMany({
      where: { state: { in: ["queued", "saved", "passed", "removed"] } },
      orderBy: [{ priority: "desc" }, { updatedAt: "desc" }],
      take: LIMIT,
    }),
  ]);
  const rows: MyJobRow[] = [];
  const byProvider = new Map<string, MyJobRow>();
  const byUrl = new Map<string, MyJobRow>();
  for (const job of jobs) {
    const applyUrl = applyUrlOf(job.sources);
    const base = {
      id: job.id,
      source: "workspace" as const,
      jobId: job.id,
      catalogId: null,
      title: job.title,
      employer: job.employer,
      location: job.location,
      applyUrl,
      origins: [job.saved ? "Shortlist" : "Library"] as MyJobRow["origins"],
      date: (
        job.application?.updatedAt ||
        job.saved?.createdAt ||
        job.firstSeen
      ).toISOString(),
      stage: job.application
        ? stageLabels[stageOf[job.application.status] || "preparing"]
        : job.saved
          ? "Saved"
          : job.skippedAt
            ? "Skipped"
            : "In library",
      notes: job.saved?.notes ?? null,
      tags: job.saved?.tags || [],
      saved: Boolean(job.saved),
      skipped: Boolean(job.skippedAt),
      decision: null,
      application: job.application
        ? {
            id: job.application.id,
            status: job.application.status,
            notes: job.application.notes,
            url: job.application.url,
            appliedAt: job.application.appliedAt?.toISOString() || null,
            followUpAt: job.application.followUpAt?.toISOString() || null,
          }
        : null,
    };
    const row = { ...base, nextAction: nextAction(base) };
    rows.push(row);
    for (const s of job.sources) byProvider.set(s.providerId, row);
    if (applyUrl) byUrl.set(applyUrl, row);
  }
  for (const d of decisions) {
    const snapshot = d.snapshot as {
      title?: string;
      employer?: string;
      location?: string | null;
    };
    const decision = {
      id: d.id,
      catalogId: d.catalogId,
      state: d.state,
      priority: d.priority,
      revision: d.revision,
    };
    const linked = byProvider.get(d.providerId) || byUrl.get(d.applyUrl);
    if (linked) {
      linked.decision = decision;
      linked.catalogId = d.catalogId;
      if (!linked.origins.includes("Swipe")) linked.origins.push("Swipe");
      if (d.state === "passed") linked.skipped = true;
      if (!linked.application && d.state === "queued")
        linked.stage = "To apply";
      linked.nextAction = nextAction(linked);
      continue;
    }
    const base = {
      id: d.catalogId,
      source: "catalog" as const,
      jobId: null,
      catalogId: d.catalogId,
      title: snapshot.title || "Untitled role",
      employer: snapshot.employer || "Unknown employer",
      location: snapshot.location || null,
      applyUrl: safeUrl(d.applyUrl),
      origins: ["Swipe"] as MyJobRow["origins"],
      date: d.updatedAt.toISOString(),
      stage:
        d.state === "queued"
          ? "To apply"
          : d.state === "saved"
            ? "Saved"
            : d.state === "removed"
              ? "Removed"
              : "Skipped",
      notes: null,
      tags: [],
      saved: d.state === "saved",
      skipped: d.state === "passed",
      decision,
      application: null,
    };
    rows.push({ ...base, nextAction: nextAction(base) });
  }
  return rows;
}

export type CollectionTab =
  "saved" | "queued" | "applications" | "passed" | "removed" | "all";

/** Rows for one My Jobs tab. Applications are grouped Preparing → Closed. */
export function collection(
  rows: MyJobRow[],
  tab: CollectionTab,
  stage?: ApplicationStage | null,
) {
  const active = (r: MyJobRow) => !r.skipped || r.application;
  if (tab === "saved")
    return rows.filter((r) => r.saved && !r.application && active(r));
  if (tab === "queued")
    return rows
      .filter((r) => r.decision?.state === "queued" && !r.application)
      .sort(
        (a, b) => (b.decision?.priority || 0) - (a.decision?.priority || 0),
      );
  if (tab === "passed") return rows.filter((r) => r.skipped && !r.application);
  // A Swipe-only job the person removed lives only in the Removed tab.
  const removed = (r: MyJobRow) =>
    r.decision?.state === "removed" && !r.application;
  if (tab === "removed") return rows.filter(removed);
  if (tab === "applications") {
    const order = (r: MyJobRow) =>
      applicationStages.indexOf(stageOf[r.application!.status] || "preparing");
    return rows
      .filter(
        (r) =>
          r.application && (!stage || stageOf[r.application.status] === stage),
      )
      .sort((a, b) => order(a) - order(b) || b.date.localeCompare(a.date));
  }
  return rows.filter((r) => r.jobId || !removed(r));
}

export function collectionCounts(rows: MyJobRow[]) {
  const counts: Record<string, number> = {
    saved: collection(rows, "saved").length,
    queued: collection(rows, "queued").length,
    applications: collection(rows, "applications").length,
    passed: collection(rows, "passed").length,
    removed: collection(rows, "removed").length,
    all: collection(rows, "all").length,
  };
  for (const stage of applicationStages)
    counts[stage] = collection(rows, "applications", stage).length;
  return counts;
}
