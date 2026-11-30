"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { api, useResource } from "./client";
import { useMatchAccess, useStartupAccess } from "./MatchAccess";
import LoadState from "./LoadState";
import MyJobActions from "./MyJobActions";
import MatchPreferences from "./MatchPreferences";
import type { MatchSettings } from "./match-types";
import type { jobWorkspace } from "@/lib/job-workspace";
import { opportunityStatusLabel } from "@/lib/application-progress";
import VerdictPanel, { VerdictBadge, VerdictEmpty } from "./VerdictPanel";

type Data = Awaited<ReturnType<typeof jobWorkspace>>;
const tabs = [
  ["matching", "Matching jobs"],
  ["saved", "Saved"],
  ["queued", "To apply"],
  ["applications", "Applications"],
  ["passed", "Skipped"],
  ["removed", "Removed"],
  ["all", "All jobs"],
] as const;
const stages = [
  ["", "All stages"],
  ["preparing", "Preparing"],
  ["applied", "Applied"],
  ["interview", "Interview"],
  ["offer", "Offer"],
  ["closed", "Closed"],
] as const;
/** Old tab links open the matching application stage. */
const legacyTabs: Record<string, string> = {
  applied: "applied",
  interviews: "interview",
  offers: "offer",
};
const shortDate = (value: string) =>
  new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
export default function JobWorkspace() {
  const router = useRouter(),
    params = useSearchParams();
  const matches = useMatchAccess();
  const startups = useStartupAccess();
  const rawTab = params.get("tab") || (matches ? "matching" : "saved");
  const tab = legacyTabs[rawTab] ? "applications" : rawTab;
  const stage = legacyTabs[rawTab] || params.get("stage") || "";
  // `?job=` is the shared selected-job parameter; `?selected=` is the older name.
  const selectedId = params.get("job") || params.get("selected");
  const verdictFilter = params.get("verdict") || "";
  const verdictSort = params.get("sort") === "verdict";
  const query = new URLSearchParams({
    tab,
    ...(stage ? { stage } : {}),
    page: params.get("page") || "1",
    q: params.get("q") || "",
    ...(verdictFilter ? { verdict: verdictFilter } : {}),
    ...(verdictSort ? { sort: "verdict" } : {}),
  });
  const resource = useResource<Data>(`job-workspace?${query}`);
  const refresh = resource.refresh;
  const [search, setSearch] = useState(params.get("q") || ""),
    [preferences, setPreferences] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const request = useRef<{ key: string; id: string } | null>(null);
  const data = resource.data;
  const selected =
    data?.rows.find((row) => row.id === selectedId) || data?.rows[0];
  function navigate(values: Record<string, string | null>) {
    const next = new URLSearchParams(params.toString());
    next.delete("selected");
    for (const [key, value] of Object.entries(values))
      if (value === null) next.delete(key);
      else next.set(key, value);
    router.push(`/my-jobs?${next}`, { scroll: false });
  }
  async function decide(state: "queued" | "saved" | "passed") {
    if (!selected?.match || busy) return;
    const job = selected.match,
      key = `${job.id}:${state}`;
    if (request.current?.key !== key)
      request.current = { key, id: crypto.randomUUID() };
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("matches/decision", "POST", {
        requestId: request.current.id,
        catalogId: job.id,
        state,
        reason: null,
        expectedRevision: job.decisionRevision,
      });
      setNotice(
        state === "queued"
          ? "Added to Queue. Prepare and submit the application yourself when ready."
          : state === "saved"
            ? "Saved for later."
            : "Skipped. You can find this job in Skipped.",
      );
      request.current = null;
      refresh();
    } catch {
      setError(
        "Could not confirm this change. Refresh to check the saved state before trying again.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (preferences && data?.settings)
    return (
      <MatchPreferences
        settings={data.settings as unknown as MatchSettings}
        onSaved={() => {
          setPreferences(false);
          refresh();
        }}
        onCancel={() => setPreferences(false)}
      />
    );
  return (
    <div className="job-workspace">
      <header className="job-workspace-heading">
        <div>
          <h1>My Jobs</h1>
          <p>
            Your matches, application documents and next steps in one place.
          </p>
        </div>
        <div className="job-workspace-tools">
          {data?.matchingAvailable ? (
            <>
              <Link href="/discover?view=swipe">Swipe jobs</Link>
              <button
                onClick={() => setPreferences(true)}
                disabled={!data.settings}
              >
                <SlidersHorizontal size={16} /> Preferences
              </button>
            </>
          ) : (
            <Link href="/discover">Discover jobs</Link>
          )}
        </div>
      </header>
      <nav className="job-workspace-tabs" aria-label="Job stages">
        {tabs
          .filter(([key]) => key !== "matching" || matches)
          .map(([key, label]) => (
            <Link
              key={key}
              href={`/my-jobs?tab=${key}`}
              aria-current={tab === key ? "page" : undefined}
            >
              {label}
              {data && key !== "matching" && <span>{data.counts[key]}</span>}
            </Link>
          ))}
      </nav>
      {tab === "applications" && (
        <nav className="job-workspace-stages" aria-label="Application stages">
          {stages.map(([key, label]) => (
            <Link
              key={key || "all"}
              href={`/my-jobs?tab=applications${key ? `&stage=${key}` : ""}`}
              aria-current={stage === key ? "page" : undefined}
            >
              {label}
              {data && (
                <span>{key ? data.counts[key] : data.counts.applications}</span>
              )}
            </Link>
          ))}
        </nav>
      )}
      <form
        className="job-workspace-search"
        onSubmit={(e) => {
          e.preventDefault();
          navigate({ q: search, page: "1", job: null });
        }}
      >
        <label htmlFor="my-jobs-query">
          {tab === "matching" ? "Search matching jobs" : "Search my jobs"}
        </label>
        <div>
          <Search size={17} />
          <input
            id="my-jobs-query"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              tab === "matching"
                ? "Role, skill or company"
                : "Role, company or place"
            }
            disabled={tab === "matching" && !data?.matchingAvailable}
          />
          <button disabled={tab === "matching" && !data?.matchingAvailable}>
            Search
          </button>
        </div>
      </form>
      <div className="job-workspace-verdict-tools">
        <label>
          Verdict
          <select
            aria-label="Filter by verdict"
            value={verdictFilter}
            onChange={(e) =>
              navigate({
                verdict: e.target.value || null,
                page: "1",
                job: null,
              })
            }
          >
            <option value="">All jobs</option>
            <option value="apply">Apply</option>
            <option value="maybe">Maybe</option>
            <option value="skip">Skip</option>
            <option value="none">No verdict yet</option>
          </select>
        </label>
        <label>
          Order
          <select
            aria-label="Order jobs"
            value={verdictSort ? "verdict" : ""}
            onChange={(e) =>
              navigate({
                sort: e.target.value || null,
                page: "1",
                job: null,
              })
            }
          >
            <option value="">Default order</option>
            <option value="verdict">Verdict score, highest first</option>
          </select>
        </label>
      </div>
      {error && (
        <div role="alert" className="job-workspace-message">
          {error}
          <button onClick={refresh}>Refresh</button>
        </div>
      )}
      <LoadState
        phase={resource.phase}
        error={
          resource.error && `Your jobs could not be loaded. ${resource.error}`
        }
        onRetry={refresh}
        label="your jobs"
        leaveHref="/discover"
        leaveLabel="Go to Discover"
      />
      {notice && (
        <p role="status" className="job-workspace-message">
          {notice}
        </p>
      )}
      {tab === "saved" && startups && <SavedStartups />}
      {data && tab === "matching" && !data.settings?.preferences && (
        <section className="job-workspace-empty">
          <h2>
            {data.matchingAvailable
              ? "Tell JobCompass what you’re looking for"
              : "Find your next opportunity"}
          </h2>
          <p>
            {data.matchingAvailable
              ? "Choose roles, skills, locations and requirements to create your matching feed."
              : "Browse employer listings, save a private shortlist and track your applications here. Swipe matching is currently an owner preview."}
          </p>
          {data.matchingAvailable ? (
            <button onClick={() => setPreferences(true)}>
              Set job preferences
            </button>
          ) : (
            <Link href="/discover">Browse the worldwide catalogue</Link>
          )}
        </section>
      )}
      {data && (tab !== "matching" || data.settings?.preferences) && (
        <>
          <p className="job-workspace-count">
            {data.total.toLocaleString()}{" "}
            {tab === "matching" ? "matching opportunities" : "jobs"}
            {tab === "matching" &&
              " · Based on your CV, preferences and explicit feedback"}
            {data.capped &&
              " · Verdict filtering covers the first part of this list only"}
          </p>
          {!data.rows.length ? (
            <section className="job-workspace-empty">
              <h2>
                {verdictFilter
                  ? "No jobs with this verdict"
                  : "No jobs here yet"}
              </h2>
              <p>
                {verdictFilter
                  ? "Verdicts come from AI reviews you run in AI Studio. Choose All jobs to see everything in this list."
                  : tab === "matching"
                    ? "Try broader preferences or a different search. Your requirements remain yours to control."
                    : "Jobs appear here as you save them, apply and record outcomes."}
              </p>
              <Link href="/my-jobs">Find matching jobs</Link>
            </section>
          ) : (
            <div className="job-workspace-split">
              <section
                className="job-workspace-list"
                aria-label="Jobs"
                aria-keyshortcuts="ArrowUp ArrowDown"
                onKeyDown={(e) => {
                  // Quick Browse keys: arrows move through the list.
                  const step =
                    e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
                  if (!step) return;
                  e.preventDefault();
                  const at = data.rows.findIndex((r) => r.id === selected?.id);
                  const next = data.rows[at + step];
                  if (!next) return;
                  navigate({ job: next.id });
                  (
                    e.currentTarget.children[at + step] as
                      HTMLElement | undefined
                  )?.focus();
                }}
              >
                {data.rows.map((row) => (
                  <button
                    key={row.id}
                    className="job-workspace-row"
                    aria-pressed={selected?.id === row.id}
                    onClick={() => navigate({ job: row.id })}
                  >
                    <span className="job-workspace-employer">
                      {row.employer}
                    </span>
                    <strong>{row.title}</strong>
                    <span>{row.location || "Location not specified"}</span>
                    <small>
                      {row.myJob
                        ? `${row.myJob.stage} · ${shortDate(row.myJob.date)} · Next: ${row.myJob.nextAction.label}`
                        : row.match?.recommendation.label ||
                          opportunityStatusLabel(row.status)}
                    </small>
                    <VerdictBadge
                      decision={row.verdict?.decision}
                      score={row.verdict?.score}
                    />
                  </button>
                ))}
              </section>
              {selected && (
                <section
                  className="job-workspace-detail"
                  aria-label="Selected job"
                >
                  <header>
                    <p>{selected.employer}</p>
                    <h2>{selected.title}</h2>
                    <p>{selected.location || "Location not specified"}</p>
                    {selected.match?.salaryText && (
                      <p>{selected.match.salaryText}</p>
                    )}
                  </header>
                  {selected.verdict?.record ? (
                    <VerdictPanel
                      record={selected.verdict.record}
                      reviewedAt={selected.verdict.reviewedAt}
                    />
                  ) : (
                    <VerdictEmpty
                      studioHref={`/assistant?source=${selected.source}&jobId=${encodeURIComponent(selected.id)}`}
                    />
                  )}
                  {selected.match && (
                    <>
                      <section>
                        <h3>Why this job</h3>
                        <ul>
                          {selected.match.recommendation.reasons.map(
                            (reason) => (
                              <li key={reason}>{reason}</li>
                            ),
                          )}
                        </ul>
                        <p className="job-workspace-status">
                          {selected.match.readiness?.label}
                        </p>
                        {selected.match.readiness?.reasons.map((reason) => (
                          <p key={reason}>{reason}</p>
                        ))}
                      </section>
                      <section>
                        <h3>Skills in this role</h3>
                        <div className="job-workspace-skills">
                          {selected.match.recommendation.skills.map((skill) => (
                            <span key={skill}>
                              <Check size={13} />
                              {skill}
                            </span>
                          ))}
                          {selected.match.otherSkills.map((skill) => (
                            <span key={skill}>{skill}</span>
                          ))}
                        </div>
                        <p>
                          Skill mentions guide preparation; they do not certify
                          proficiency.
                        </p>
                      </section>
                    </>
                  )}
                  {selected.detail && (
                    <p className="job-workspace-message">{selected.detail}</p>
                  )}
                  {selected.myJob && (
                    <MyJobActions
                      key={selected.myJob.id + selected.myJob.date}
                      row={selected.myJob}
                      onChanged={(message) => {
                        setNotice(message);
                        refresh();
                      }}
                    />
                  )}
                  <div
                    className="job-workspace-actions"
                    hidden={Boolean(selected.myJob)}
                  >
                    <Link
                      className="job-workspace-primary"
                      href={`/prepare?source=${selected.source}&jobId=${encodeURIComponent(selected.id)}`}
                    >
                      Prepare application <ArrowRight size={16} />
                    </Link>
                    {selected.source === "catalog" && tab !== "matching" && (
                      <Link href={`/apply/${selected.id}`}>
                        Fill application
                      </Link>
                    )}
                    {selected.applicationId && (
                      <Link href={`/applications/${selected.applicationId}`}>
                        Application timeline
                      </Link>
                    )}
                  </div>
                  {selected.match && !selected.myJob && (
                    <section className="job-workspace-decision">
                      <div>
                        <button
                          onClick={() => decide("passed")}
                          disabled={busy}
                        >
                          <X size={16} /> Skip
                        </button>
                        <button onClick={() => decide("saved")} disabled={busy}>
                          <Bookmark size={16} /> Save
                        </button>
                        <button
                          onClick={() => decide("queued")}
                          disabled={busy}
                        >
                          {busy ? "Saving…" : "Add to queue"}
                        </button>
                      </div>
                    </section>
                  )}
                  {selected.description && (
                    <section>
                      <h3>About this role</h3>
                      <p className="job-workspace-description">
                        {selected.description}
                      </p>
                    </section>
                  )}
                  {selected.applyUrl && (
                    <a
                      href={selected.applyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      View original employer posting
                    </a>
                  )}
                </section>
              )}
            </div>
          )}
          <nav className="job-workspace-pagination" aria-label="Job pages">
            <button
              disabled={data.page === 1 || resource.loading}
              onClick={() =>
                navigate({ page: String(data.page - 1), job: null })
              }
            >
              <ArrowLeft size={16} /> Previous
            </button>
            <span>Page {data.page}</span>
            <button
              disabled={
                data.page * data.pageSize >= data.total || resource.loading
              }
              onClick={() =>
                navigate({ page: String(data.page + 1), job: null })
              }
            >
              Next <ArrowRight size={16} />
            </button>
          </nav>
        </>
      )}
    </div>
  );
}

/** Companies saved from Discover → Startups (12.5). */
function SavedStartups() {
  const saved = useResource<
    {
      id: string;
      name: string;
      headquarters: string | null;
      kindLabel: string | null;
    }[]
  >("companies/saved");
  if (!saved.data?.length) return null;
  return (
    <section
      className="job-workspace-saved-startups"
      aria-label="Saved startups"
    >
      <h2>Saved startups</h2>
      <ul>
        {saved.data.map((c) => (
          <li key={c.id}>
            <Link href="/discover?view=startups">{c.name}</Link>
            <span className="muted">
              {[c.kindLabel, c.headquarters].filter(Boolean).join(" · ")}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
