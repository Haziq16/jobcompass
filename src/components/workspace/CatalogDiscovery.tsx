"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Globe2,
  MapPin,
  RefreshCw,
  Search,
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
function date(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
function freshness(job: Listing) {
  if (job.publishedAt) return `Published ${date(job.publishedAt)}`;
  return `${job.discoveredAfterBaseline ? "Newly found" : "First indexed"} ${date(job.firstSeen)}`;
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
  const detail = useResource<{ description: string | null; active: boolean }>(
    `catalog/${job.id}`,
  );
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="catalog-dialog"
      onCancel={onClose}
      aria-labelledby="catalog-detail-title"
    >
      <div className="catalog-dialog-top">
        <span>{job.employer}</span>
        <button onClick={onClose} aria-label="Close job details">
          <X size={20} />
        </button>
      </div>
      <h2 id="catalog-detail-title">{job.title}</h2>
      <p className="catalog-location">
        <MapPin size={16} />
        {job.location || "Location not supplied"}
      </p>
      <div className="catalog-tags">
        {job.remote === true && <span>Remote</span>}
        {job.employmentType && <span>{job.employmentType}</span>}
        <span>{job.board.platform}</span>
      </div>
      {job.salaryText && <p>{job.salaryText}</p>}
      <p className="muted">
        {freshness(job)}
        {!job.publishedAt && " · Publication date not supplied"}
        <br />
        {job.board.lastSuccessAt &&
          `Source checked ${new Date(job.board.lastSuccessAt).toLocaleString()}`}
      </p>
      <div className="catalog-detail-actions">
        {ai && (
          <Link href={`/assistant?source=catalog&jobId=${job.id}`}>
            Review with AI
          </Link>
        )}
        <a
          className="primary catalog-apply"
          href={job.applyUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          View employer posting <ArrowUpRight size={16} />
        </a>
        <button onClick={() => void onSave(job)} disabled={saving || job.saved}>
          {job.saved ? <Check size={16} /> : <Bookmark size={16} />}{" "}
          {job.saved ? "Saved" : saving ? "Saving…" : "Save job"}
        </button>
        {job.personalJobId && (
          <Link href={`/jobs?job=${job.personalJobId}`}>
            Open in job library
          </Link>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {detail.loading ? (
        <p role="status">Loading job description…</p>
      ) : detail.error ? (
        <p role="alert">
          Could not load the description. You can still view the employer
          posting.
        </p>
      ) : (
        <>
          {detail.data?.active === false && (
            <p role="status">
              This role is no longer in the latest employer feed. Check the
              employer posting before applying.
            </p>
          )}
          <h3>About this opportunity</h3>
          <div className="catalog-description">
            {detail.data?.description ||
              "The employer did not supply a description. View the original posting for full details."}
          </div>
          <p className="muted">
            Always check the employer posting for complete details, location
            eligibility and current availability.
          </p>
        </>
      )}
    </dialog>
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
  const listed = selectedId
    ? data?.jobs.find((job) => job.id === selectedId) ||
      (linked?.id === selectedId ? linked : null)
    : null;
  const selected =
    listed && savedNow[listed.id]
      ? { ...listed, saved: true, personalJobId: savedNow[listed.id] }
      : listed;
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
  function update(values: Record<string, string>, keepPage = false) {
    const next = new URLSearchParams(url);
    if (!keepPage) next.delete("page");
    next.delete("job");
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    router.push(`/discover?${next.toString()}`, { scroll: false });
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
  const clearHref = forYou ? "/discover?view=for-you" : "/discover";
  const activeFilters = Boolean(
    params.get("q") ||
    params.get("location") ||
    params.get("remote") ||
    params.get("employer") ||
    params.get("since") ||
    params.get("platform"),
  );
  return (
    <section
      id="catalog-discovery"
      className="catalog-page"
      aria-labelledby="catalog-title"
    >
      <header className="catalog-heading">
        <div>
          <h1 id="catalog-title">Discover jobs</h1>
          <p>
            Explore opportunities straight from employers. Find your fit and
            make the first move.
          </p>
        </div>
        <span className="catalog-world">
          <Globe2 size={16} /> Worldwide
        </span>
      </header>
      <div className="catalog-metrics" aria-label="Catalogue status">
        <div>
          <strong>{data ? data.stats.total.toLocaleString() : "—"}</strong>
          <span>open opportunities</span>
        </div>
        <div>
          <strong>{data ? data.stats.companies.toLocaleString() : "—"}</strong>
          <span>company boards</span>
        </div>
        <div className="catalog-refresh-status">
          <span
            className={`catalog-status-dot${data?.stats.refreshing ? " scanning" : ""}`}
          />
          <div>
            <strong>
              {data?.stats.refreshing
                ? "Checking employer feeds"
                : "Automatic updates"}
            </strong>
            <span>
              {data?.stats.lastFinishedAt
                ? `Last scan ${new Date(data.stats.lastFinishedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`
                : "Preparing the catalogue"}
            </span>
          </div>
          <button
            onClick={refresh}
            aria-label="Reload catalogue results"
            title="Reload results"
          >
            <RefreshCw size={17} />
          </button>
        </div>
      </div>
      <JobSearchForm
        query={params.get("q") || ""}
        location={params.get("location") || ""}
        onSearch={(q, location) => update({ q, location })}
      />
      <div className="catalog-personalization">
        <div>
          <strong>
            {forYou
              ? "Your CV. Your preferences. Better matches."
              : "Search roles, skills and companies"}
          </strong>
          <p>
            {forYou
              ? data?.personalization.hasSignals
                ? "Ranked across every matching employer listing using your saved CV and target roles. Location and recency help break ties."
                : "Add a CV or target roles to your profile to personalize this feed."
              : "Search understands common role variants such as developer and engineer. Results prioritize relevant titles."}
          </p>
        </div>
        <Link href="/profile">Edit my job preferences ↗</Link>
      </div>
      {forYou && data?.personalization.hasSignals && (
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
      <details className="catalog-filter-disclosure">
        <summary>Filters{activeFilters ? " · Active" : ""}</summary>
        <div className="catalog-filters">
          <label>
            Company
            <select
              value={params.get("employer") || ""}
              onChange={(e) => update({ employer: e.target.value })}
            >
              <option value="">All companies</option>
              {data?.employers.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Freshness
            <select
              value={params.get("since") || ""}
              onChange={(e) => update({ since: e.target.value })}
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
              value={params.get("freshness") || "posted"}
              onChange={(e) => update({ freshness: e.target.value })}
            >
              <option value="posted">Employer publication date</option>
              <option value="found">
                Newly discovered after initial import
              </option>
            </select>
          </label>
          <label>
            Source
            <select
              aria-label="Job source"
              value={params.get("platform") || ""}
              onChange={(e) => update({ platform: e.target.value })}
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
              checked={params.get("remote") === "true"}
              onChange={(e) =>
                update({ remote: e.target.checked ? "true" : "" })
              }
            />
            Remote roles
          </label>
          {activeFilters && (
            <button
              className="catalog-clear"
              onClick={() => router.replace(clearHref, { scroll: false })}
            >
              Clear filters
            </button>
          )}
        </div>
        <p className="catalog-freshness-note">
          Sources refresh automatically in batches. Timing varies by employer,
          pending checks and source availability; check the source timestamp on
          a listing. Remote roles may have location restrictions.
        </p>
        <p className="catalog-date-note">
          Latest uses publication dates when supplied, or discovery time for
          newly detected roles. Initial imports are labelled “First indexed” and
          aren’t counted as newly posted.
        </p>
      </details>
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
      <div className="catalog-results-heading">
        <h2>
          {loading
            ? "Finding opportunities…"
            : data
              ? `${data.total.toLocaleString()} ${activeFilters ? "matching" : "available"} jobs`
              : "Opportunities"}
        </h2>
        <label>
          <span>Sort by</span>
          <select
            value={
              params.get("sort") ||
              (forYou ? "match" : params.get("q") ? "relevance" : "latest")
            }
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
      {saveError && <p role="alert">{saveError}</p>}
      {data?.stats.failed ? (
        <p className="catalog-date-note">
          {data.stats.failed} employer{" "}
          {data.stats.failed === 1 ? "feed is" : "feeds are"} temporarily
          unavailable. Previously confirmed listings remain visible for up to 48
          hours.
        </p>
      ) : null}
      <div className="catalog-grid" aria-busy={loading}>
        {loading && !data
          ? Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="catalog-skeleton" />
            ))
          : data?.jobs.map((job) => (
              <article className="catalog-card" key={job.id}>
                <div className="catalog-card-top">
                  <span className="catalog-company-initial" aria-hidden="true">
                    {job.employer.slice(0, 1)}
                  </span>
                  <div>
                    <p>{job.employer}</p>
                    <small>{job.board.platform}</small>
                  </div>
                  <button
                    className={job.saved ? "is-saved" : ""}
                    aria-label={
                      job.saved ? `${job.title} saved` : `Save ${job.title}`
                    }
                    disabled={job.saved || saving !== null}
                    onClick={() => void save(job)}
                  >
                    {job.saved ? <Check size={19} /> : <Bookmark size={19} />}
                  </button>
                </div>
                <h3>
                  <button onClick={() => openJob(job)}>{job.title}</button>
                </h3>
                <p className="catalog-location">
                  <MapPin size={15} />
                  {job.location || "Location not supplied"}
                </p>
                <div className="catalog-tags">
                  {job.remote === true && <span>Remote</span>}
                  {job.employmentType && <span>{job.employmentType}</span>}
                </div>
                {job.salaryText && (
                  <p className="catalog-salary">{job.salaryText}</p>
                )}
                <div className="catalog-card-bottom">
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
                            No direct profile terms found. You can still explore
                            this role.
                          </li>
                        )}
                      </ul>
                      <p>
                        Text overlap is not a qualification or work-eligibility
                        decision.
                      </p>
                    </details>
                  )}
                  <small>{freshness(job)}</small>
                  <button onClick={() => openJob(job)}>
                    View job <ArrowUpRight size={15} />
                  </button>
                </div>
              </article>
            ))}
      </div>
      {!loading && data?.total === 0 && (
        <div className="catalog-empty">
          <Search size={28} />
          <h3>
            {activeFilters
              ? "No matches with these filters"
              : "The catalogue is getting ready"}
          </h3>
          <p>
            {activeFilters
              ? "Try a broader title or location, or remove a freshness filter. Not every employer supplies a publication date."
              : "New employer feeds are being checked. Reload the results shortly."}
          </p>
          {activeFilters && (
            <button
              onClick={() => router.replace(clearHref, { scroll: false })}
            >
              Clear filters
            </button>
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
    </section>
  );
}
