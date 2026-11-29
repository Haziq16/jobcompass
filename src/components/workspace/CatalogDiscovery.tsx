"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  api,
  errorCode,
  errorText,
  useResource,
  writeThenConfirm,
} from "./client";
import JobSearchForm from "./JobSearchForm";
import DirectDiscovery from "./DirectDiscovery";
import { usePersonalAi } from "./PersonalAiContext";
import { catalogQuery } from "./navigation";
import LoadState from "./LoadState";
import {
  activeFilters,
  countLabel,
  dateSignal,
  FILTER_KEYS,
  locationLabel,
  rowSignal,
  sortMeaning,
  timeAgo,
  type FilterKey,
} from "@/lib/catalog-display";

type Listing = {
  id: string;
  title: string;
  employer: string;
  location: string | null;
  remote: boolean | null;
  employmentType: string | null;
  salaryText: string | null;
  publishedAt: string | null;
  firstSeen: string;
  discoveredAfterBaseline: boolean;
  applyUrl: string;
  sourceUrl: string;
  saved: boolean;
  personalJobId: string | null;
  board: { platform: string; lastSuccessAt: string | null };
  recommendation?: { label: string; reasons: string[]; skills: string[] };
};
type Result = {
  jobs: Listing[];
  total: number;
  page: number;
  pages: number;
  employers: string[];
  personalization: {
    active: boolean;
    hasSignals: boolean;
    titles: string[];
    skills: { term: string; source: string }[];
    hasCv: boolean;
  };
  stats: {
    total: number;
    companies: number;
    configured: number;
    failed: number;
    lastFinishedAt: string | null;
    refreshing: boolean;
  };
};
/** How often Discover asks whether a newer catalogue scan finished. */
const FRESHNESS_CHECK_MS = 120_000;
/** List and detail sit side by side from this width; below it detail is full-height. */
const SIDE_BY_SIDE = "(min-width: 1100px)";
const PAGE_SIZE = 30;
function date(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
function CatalogDetail({
  job,
  onClose,
  onSave,
  saving,
  error,
}: {
  job: Listing;
  onClose: () => void;
  onSave: (job: Listing) => Promise<void>;
  saving: boolean;
  error: string;
}) {
  const { enabled: ai } = usePersonalAi();
  const ref = useRef<HTMLDialogElement>(null);
  const [inline, setInline] = useState(false);
  const detail = useResource<{ description: string | null; active: boolean }>(
    `catalog/${job.id}`,
  );
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // Desktop: a non-modal panel beside the list, so the list stays usable
    // while the detail loads. Phone: a full-height modal with Back.
    const sideBySide = window.matchMedia(SIDE_BY_SIDE).matches;
    setInline(sideBySide);
    if (sideBySide) dialog.show();
    else dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => {
    if (!inline) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) onClose();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [inline, onClose]);
  const retired = detail.data?.active === false;
  return (
    <dialog
      ref={ref}
      className="catalog-dialog"
      data-inline={inline ? "true" : undefined}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      aria-labelledby="catalog-detail-title"
    >
      <div className="catalog-dialog-top">
        <button
          className="catalog-detail-back"
          onClick={onClose}
          aria-label="Close job details"
        >
          <ArrowLeft size={18} aria-hidden="true" />
          <span>Back to results</span>
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <header className="catalog-detail-header">
        <p className="catalog-detail-employer">{job.employer}</p>
        <h2 id="catalog-detail-title">{job.title}</h2>
        <p className="catalog-location">{locationLabel(job)}</p>
        <div className="catalog-detail-actions">
          <button
            onClick={() => void onSave(job)}
            disabled={saving || job.saved}
          >
            {job.saved ? <Check size={16} /> : <Bookmark size={16} />}{" "}
            {job.saved ? "Saved" : saving ? "Saving…" : "Save job"}
          </button>
          <a
            className="primary catalog-apply"
            href={job.applyUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open employer page <ArrowUpRight size={16} />
          </a>
          {job.personalJobId && (
            <Link href={`/jobs?job=${job.personalJobId}`}>
              Open in job library
            </Link>
          )}
          {ai && (
            <Link href={`/assistant?source=catalog&jobId=${job.id}`}>
              Review with AI
            </Link>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
      </header>
      {retired && (
        <p role="status" className="catalog-retired">
          This role is no longer in the latest employer feed. Check the employer
          page before applying.
          {job.personalJobId &&
            " Your saved copy and notes stay in your job library."}
        </p>
      )}
      <section aria-labelledby="catalog-overview-title">
        <h3 id="catalog-overview-title">Overview</h3>
        <dl className="catalog-overview">
          <div>
            <dt>Workplace</dt>
            <dd>
              {job.remote === true
                ? "Remote"
                : job.remote === false
                  ? "Not listed as remote"
                  : "Not stated"}
            </dd>
          </div>
          <div>
            <dt>Job type</dt>
            <dd>{job.employmentType || "Not stated"}</dd>
          </div>
          <div>
            <dt>Salary</dt>
            <dd>{job.salaryText || "Salary not listed"}</dd>
          </div>
          <div>
            <dt>Posted</dt>
            <dd>
              {job.publishedAt
                ? date(job.publishedAt)
                : "Not supplied by the employer"}
            </dd>
          </div>
        </dl>
      </section>
      <section aria-labelledby="catalog-description-title">
        <h3 id="catalog-description-title">About this opportunity</h3>
        {detail.loading ? (
          <p role="status">Loading job description…</p>
        ) : detail.error ? (
          <p role="alert">
            Could not load the description. {detail.error} You can still open
            the employer page.
          </p>
        ) : (
          <div className="catalog-description">
            {detail.data?.description ||
              "The employer did not supply a description. Open the employer page for full details."}
          </div>
        )}
      </section>
      <section aria-labelledby="catalog-source-title">
        <h3 id="catalog-source-title">Source and freshness</h3>
        <ul className="catalog-source">
          <li>Listed on {job.board.platform}</li>
          <li>
            {job.discoveredAfterBaseline ? "First found" : "First indexed"}{" "}
            {date(job.firstSeen)}
          </li>
          {job.board.lastSuccessAt && (
            <li>
              Last confirmed in the employer feed{" "}
              {timeAgo(job.board.lastSuccessAt)}
            </li>
          )}
        </ul>
        <p className="muted">
          Always check the employer page for complete details, location
          eligibility and current availability.
        </p>
      </section>
    </dialog>
  );
}
function FilterPanel({
  params,
  employers,
  onApply,
  onClear,
}: {
  params: URLSearchParams;
  employers: string[];
  onApply: (values: Record<FilterKey, string>) => void;
  onClear: () => void;
}) {
  const [draft, setDraft] = useState(
    () =>
      Object.fromEntries(
        FILTER_KEYS.map((key) => [key, params.get(key) || ""]),
      ) as Record<FilterKey, string>,
  );
  const set = (key: FilterKey, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));
  return (
    <form
      id="catalog-filter-panel"
      className="catalog-filters"
      aria-label="Filters"
      onSubmit={(event) => {
        event.preventDefault();
        onApply(draft);
      }}
    >
      <label>
        Company
        <select
          value={draft.employer}
          onChange={(e) => set("employer", e.target.value)}
        >
          <option value="">All companies</option>
          {employers.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <label>
        Date
        <select
          value={draft.since}
          onChange={(e) => set("since", e.target.value)}
        >
          <option value="">Any time</option>
          <option value="1h">Last hour</option>
          <option value="24h">Last 24 hours</option>
          <option value="7d">Last 7 days</option>
        </select>
      </label>
      <label>
        Date filter uses
        <select
          value={draft.freshness || "posted"}
          onChange={(e) =>
            set("freshness", e.target.value === "posted" ? "" : e.target.value)
          }
        >
          <option value="posted">Employer publication date</option>
          <option value="found">Newly discovered after initial import</option>
        </select>
      </label>
      <label>
        Source
        <select
          aria-label="Job source"
          value={draft.platform}
          onChange={(e) => set("platform", e.target.value)}
        >
          <option value="">All sources</option>
          <option value="greenhouse">Greenhouse</option>
          <option value="lever">Lever</option>
          <option value="ashby">Ashby</option>
          <option value="lever-eu">Lever EU</option>
          <option value="workable">Workable</option>
          <option value="recruitee">Recruitee</option>
        </select>
      </label>
      <label className="catalog-remote">
        <input
          type="checkbox"
          checked={draft.remote === "true"}
          onChange={(e) => set("remote", e.target.checked ? "true" : "")}
        />
        Remote roles
      </label>
      <div className="catalog-filter-actions">
        <button type="submit" className="primary">
          Apply filters
        </button>
        <button type="button" onClick={onClear}>
          Clear filters
        </button>
      </div>
      <p className="catalog-freshness-note">
        Not every employer supplies a publication date. Remote roles may still
        have location restrictions.
      </p>
    </form>
  );
}
export default function CatalogDiscovery({
  forYou = false,
}: {
  forYou?: boolean;
}) {
  const router = useRouter(),
    params = useSearchParams();
  const url = params.toString();
  const { data, error, loading, phase, refresh } = useResource<Result>(
    `catalog?${catalogQuery(params, forYou)}`,
  );
  const selectedId = params.get("job");
  const openedHere = useRef(false);
  // A direct link can name a job that is not on the current results page.
  const [linked, setLinked] = useState<Listing | null>(null);
  // Saves confirmed in this visit, shown before the list reloads.
  const [savedNow, setSavedNow] = useState<Record<string, string>>({});
  const [filtersOpen, setFiltersOpen] = useState(false);
  const withSaves = (job: Listing) =>
    savedNow[job.id]
      ? { ...job, saved: true, personalJobId: savedNow[job.id] }
      : job;
  const listed = selectedId
    ? data?.jobs.find((job) => job.id === selectedId) ||
      (linked?.id === selectedId ? linked : null)
    : null;
  const selected = listed ? withSaves(listed) : null;
  useEffect(() => {
    if (!selectedId || !data || data.jobs.some((job) => job.id === selectedId))
      return;
    let current = true;
    api<Listing>(`catalog/${selectedId}`)
      .then((job) => {
        if (current) setLinked(job);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [selectedId, data]);
  useEffect(() => {
    if (!selectedId) openedHere.current = false;
  }, [selectedId]);
  function openJob(job: Listing) {
    setSaveError("");
    const next = new URLSearchParams(url);
    next.set("job", job.id);
    // Switching jobs while one is open replaces the entry, so Back still
    // returns to the list rather than to the previous job.
    if (selectedId) {
      router.replace(`/discover?${next.toString()}`, { scroll: false });
      return;
    }
    openedHere.current = true;
    router.push(`/discover?${next.toString()}`, { scroll: false });
  }
  function closeJob() {
    // Opening pushed a history entry, so going back restores the list exactly.
    if (openedHere.current) {
      openedHere.current = false;
      router.back();
      return;
    }
    const next = new URLSearchParams(url);
    next.delete("job");
    const query = next.toString();
    router.replace(query ? `/discover?${query}` : "/discover", {
      scroll: false,
    });
  }
  const [saving, setSaving] = useState<string | null>(null),
    [notice, setNotice] = useState(""),
    [saveError, setSaveError] = useState("");
  // The scheduler refreshes employer feeds; browsing never starts that work.
  // A one-row check says when a newer scan finished, and the list only
  // reloads when the person asks, so rows never reorder while they read.
  const shownScan = data?.stats.lastFinishedAt || null;
  const [newerScan, setNewerScan] = useState(false);
  useEffect(() => {
    setNewerScan(false);
    if (!shownScan) return;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      api<{ lastFinishedAt: string | null }>("catalog/freshness")
        .then((fresh) => {
          if (
            fresh.lastFinishedAt &&
            Date.parse(fresh.lastFinishedAt) > Date.parse(shownScan)
          )
            setNewerScan(true);
        })
        .catch(() => {});
    };
    const timer = setInterval(check, FRESHNESS_CHECK_MS);
    return () => clearInterval(timer);
  }, [shownScan]);
  /** Changes the search; any change of filters or sort starts again at page 1. */
  function update(values: Record<string, string>, keepPage = false) {
    const next = new URLSearchParams(url);
    if (!keepPage) next.delete("page");
    next.delete("job");
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const query = next.toString();
    router.push(query ? `/discover?${query}` : "/discover", { scroll: false });
  }
  async function save(job: Listing) {
    setSaving(job.id);
    setSaveError("");
    setNotice("");
    try {
      // Saving is idempotent, but a lost reply is still confirmed by reading
      // the listing back instead of replaying the save.
      const { result } = await writeThenConfirm(
        () => api<{ jobId: string }>(`catalog/${job.id}`, "POST"),
        async () => {
          const state = await api<{
            saved: boolean;
            personalJobId: string | null;
          }>(`catalog/${job.id}`);
          return state.saved && state.personalJobId
            ? { jobId: state.personalJobId }
            : null;
        },
      );
      setSavedNow((current) => ({ ...current, [job.id]: result.jobId }));
      setNotice(`Saved ${job.title} to your private shortlist.`);
      refresh();
    } catch (e) {
      setSaveError(
        errorCode(e) === "listing_unavailable"
          ? "This listing is no longer available in the current catalogue."
          : `Could not save this job. ${errorText(e)}`,
      );
    } finally {
      setSaving(null);
    }
  }
  const filters = activeFilters(params);
  const searching = Boolean(
    params.get("q") || params.get("location") || filters.length,
  );
  function clearFilters() {
    setFiltersOpen(false);
    update(Object.fromEntries(FILTER_KEYS.map((key) => [key, ""])));
  }
  const sort =
    params.get("sort") ||
    (forYou ? "match" : params.get("q") ? "relevance" : "latest");
  return (
    <section
      id="catalog-discovery"
      className="catalog-page"
      aria-labelledby="catalog-title"
    >
      <header className="catalog-heading">
        <h1 id="catalog-title">Discover jobs</h1>
        <details className="catalog-status">
          <summary>
            Catalogue status
            {data?.stats.lastFinishedAt &&
              ` · last scan ${timeAgo(data.stats.lastFinishedAt)}`}
          </summary>
          <div className="catalog-status-body">
            <p>
              <strong>
                {data ? data.stats.total.toLocaleString() : "—"} jobs
              </strong>{" "}
              listed across {data ? data.stats.companies.toLocaleString() : "—"}{" "}
              employer boards (whole catalogue). Search results count only the
              jobs JobCompass has indexed within its storage limit, so they can
              be fewer.
            </p>
            <p>
              {data?.stats.refreshing
                ? "Checking employer feeds now."
                : data?.stats.lastFinishedAt
                  ? `Feeds refresh automatically in batches. The last scan finished ${new Date(data.stats.lastFinishedAt).toLocaleString()}.`
                  : "The catalogue is being prepared."}
              {data?.stats.failed
                ? ` ${data.stats.failed} ${data.stats.failed === 1 ? "feed is" : "feeds are"} temporarily unavailable.`
                : ""}
            </p>
            <p className="catalog-date-note">
              “Posted” uses the employer’s date when supplied. Otherwise rows
              say when JobCompass first found the job; initial imports are
              labelled “First indexed” and aren’t counted as newly posted.
            </p>
            <button onClick={refresh}>
              <RefreshCw size={16} aria-hidden="true" /> Reload results
            </button>
          </div>
        </details>
      </header>
      <JobSearchForm
        query={params.get("q") || ""}
        location={params.get("location") || ""}
        onSearch={(q, location) => update({ q, location })}
      />
      {forYou && (
        <div className="catalog-personalization">
          {data?.personalization.hasSignals ? (
            <p>
              Ranked by your saved CV and target roles; location and recency
              break ties. <Link href="/profile">Edit preferences</Link>
            </p>
          ) : (
            <p>
              For you needs a CV or target roles to rank jobs. Until then, the
              newest jobs come first.{" "}
              <Link href="/profile">Set up your profile</Link>
            </p>
          )}
          {data?.personalization.hasSignals && (
            <div
              className="catalog-signal-chips"
              aria-label="Your matching signals"
            >
              {data.personalization.titles.slice(0, 4).map((t) => (
                <span key={t}>Role · {t}</span>
              ))}
              {data.personalization.skills.slice(0, 8).map((s) => (
                <span key={s.term}>
                  {s.source === "cv" ? "CV" : "Profile"} · {s.term}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="catalog-toolbar">
        <button
          className="catalog-filters-button"
          aria-expanded={filtersOpen}
          aria-controls="catalog-filter-panel"
          onClick={() => setFiltersOpen((open) => !open)}
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
          Filters{filters.length ? ` (${filters.length})` : ""}
        </button>
        {filters.length > 0 && (
          <ul className="catalog-chips" aria-label="Active filters">
            {filters.map((filter) => (
              <li key={filter.key}>
                <button
                  onClick={() => update({ [filter.key]: "" })}
                  aria-label={`Remove filter: ${filter.label}`}
                >
                  {filter.label} <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
            <li>
              <button className="catalog-chip-clear" onClick={clearFilters}>
                Clear all
              </button>
            </li>
          </ul>
        )}
        <label className="catalog-sort">
          <span>Sort by</span>
          <select
            value={sort}
            onChange={(e) => update({ sort: e.target.value })}
          >
            <option value="match" disabled={!forYou}>
              Best match for me
            </option>
            <option value="relevance">Search relevance</option>
            <option value="latest">Latest opportunities</option>
            <option value="found">Most recently indexed</option>
          </select>
        </label>
      </div>
      {filtersOpen && (
        <FilterPanel
          key={url}
          params={params}
          employers={data?.employers || []}
          onApply={(values) => {
            setFiltersOpen(false);
            update(values);
          }}
          onClear={clearFilters}
        />
      )}
      <div className="catalog-results-heading">
        <h2 aria-live="polite">
          {loading && !data
            ? "Finding opportunities…"
            : data
              ? countLabel(data.total, data.page, PAGE_SIZE, searching)
              : "Opportunities"}
        </h2>
        <p className="catalog-sort-note">{sortMeaning(sort)}</p>
      </div>
      {newerScan && (
        <div className="catalog-new-jobs" role="status">
          <span>New jobs found.</span>
          <button
            onClick={() => {
              setNewerScan(false);
              refresh();
            }}
          >
            Refresh
          </button>
        </div>
      )}
      <LoadState
        phase={phase === "loading" ? "ready" : phase}
        error={
          error &&
          `Could not load jobs. ${error} Your saved jobs are still available.`
        }
        onRetry={refresh}
        label="jobs"
      />
      {notice && (
        <p className="catalog-notice" role="status">
          {notice} <Link href="/saved">View shortlist</Link>
        </p>
      )}
      {saveError && !selected && <p role="alert">{saveError}</p>}
      {data?.stats.failed ? (
        <p className="catalog-degraded">
          {data.stats.failed} employer{" "}
          {data.stats.failed === 1 ? "feed is" : "feeds are"} temporarily
          unavailable. Search still works on indexed jobs, and listings
          confirmed in the last 48 hours stay visible.
        </p>
      ) : null}
      <div
        className="catalog-results"
        data-detail={selected ? "open" : undefined}
      >
        <ol className="catalog-grid" aria-busy={loading} aria-label="Jobs">
          {loading && !data
            ? Array.from({ length: 6 }, (_, i) => (
                <li key={i} className="catalog-skeleton" />
              ))
            : data?.jobs.map((raw) => {
                const job = withSaves(raw);
                const signal = rowSignal(job, forYou);
                const when = dateSignal(job);
                return (
                  <li
                    className="catalog-card"
                    key={job.id}
                    aria-current={selected?.id === job.id ? "true" : undefined}
                  >
                    <div className="catalog-row-text">
                      <h3>
                        <button onClick={() => openJob(job)}>
                          {job.title}
                        </button>
                      </h3>
                      <p className="catalog-row-employer">{job.employer}</p>
                      <p className="catalog-location">{locationLabel(job)}</p>
                      <p className="catalog-row-signal">
                        {job.saved && (
                          <span className="catalog-saved-badge">
                            <Check size={13} aria-hidden="true" /> Saved
                          </span>
                        )}
                        <span>{signal}</span>
                        {signal !== when && <small>{when}</small>}
                      </p>
                      {forYou && job.recommendation && (
                        <details className="catalog-match-details">
                          <summary>{job.recommendation.label}</summary>
                          <ul>
                            {job.recommendation.reasons.length ? (
                              job.recommendation.reasons.map((reason) => (
                                <li key={reason}>{reason}</li>
                              ))
                            ) : (
                              <li>
                                No direct profile terms found. You can still
                                explore this role.
                              </li>
                            )}
                          </ul>
                          <p>
                            Text overlap is not a qualification or
                            work-eligibility decision.
                          </p>
                        </details>
                      )}
                    </div>
                    <button
                      className={`catalog-row-save${job.saved ? " is-saved" : ""}`}
                      aria-label={
                        job.saved ? `${job.title} saved` : `Save ${job.title}`
                      }
                      disabled={job.saved || saving !== null}
                      onClick={() => void save(job)}
                    >
                      {job.saved ? <Check size={19} /> : <Bookmark size={19} />}
                    </button>
                  </li>
                );
              })}
        </ol>
        {selected && (
          <CatalogDetail
            key={selected.id}
            job={selected}
            onClose={closeJob}
            onSave={save}
            saving={saving === selected.id}
            error={saveError}
          />
        )}
      </div>
      {!loading && data?.total === 0 && (
        <div className="catalog-empty">
          <Search size={28} aria-hidden="true" />
          {searching ? (
            <>
              <h3>Try a broader search</h3>
              <p>
                Try a broader title or remove a filter. Not every employer
                supplies a publication date or location.
              </p>
              <div className="catalog-empty-actions">
                {params.get("location") && (
                  <button onClick={() => update({ location: "" })}>
                    Clear location
                  </button>
                )}
                {filters.map((filter) => (
                  <button
                    key={filter.key}
                    onClick={() => update({ [filter.key]: "" })}
                  >
                    Remove filter: {filter.label}
                  </button>
                ))}
                {params.get("q") && (
                  <button onClick={() => update({ q: "" })}>
                    Clear search words
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <h3>The catalogue is getting ready</h3>
              <p>
                New employer feeds are being checked. Reload the results
                shortly.
              </p>
            </>
          )}
        </div>
      )}
      {data && data.pages > 1 && (
        <nav className="catalog-pagination" aria-label="Discovery pages">
          <button
            disabled={loading || data.page <= 1}
            onClick={() => update({ page: String(data.page - 1) }, true)}
          >
            <ChevronLeft size={17} />
            Previous
          </button>
          <span>
            Page {data.page.toLocaleString()} of {data.pages.toLocaleString()}
          </span>
          <button
            disabled={loading || data.page >= data.pages}
            onClick={() => update({ page: String(data.page + 1) }, true)}
          >
            Next
            <ChevronRight size={17} />
          </button>
        </nav>
      )}
      <details className="catalog-custom-board">
        <summary>Looking for a specific company? Import another board</summary>
        <DirectDiscovery />
      </details>
    </section>
  );
}
