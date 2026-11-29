"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Check, SlidersHorizontal, Search } from "lucide-react";
import {
  api,
  errorCode,
  errorText as describeError,
  useResource,
} from "./client";
import MatchPreferences from "./MatchPreferences";
import MatchCard, { MatchDetails } from "./MatchCard";
import { passReasons } from "@/lib/match-contracts";
import type {
  MatchListing,
  MatchSettings,
  MatchCollection,
} from "./match-types";
import { useMatchAccess } from "./MatchAccess";
type Deck = { jobs: MatchListing[]; total: number };
const errorText = (e: unknown) => {
  const text = errorCode(e);
  return text === "revision_conflict"
    ? "This changed in another tab. Reload to use the latest version."
    : text === "listing_unavailable"
      ? "This listing is no longer confirmed available. Reload to continue."
      : `Could not save your change. Your current job is still here. ${describeError(e)}`;
};
function Deck({
  onChange,
  onUndo,
  canUndo,
  onDecided,
  revision,
  onPreferences,
}: {
  onChange: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onDecided: (id: string, message: string) => void;
  revision: number;
  onPreferences: () => void;
}) {
  const params = useSearchParams(),
    router = useRouter();
  const resource = useResource<Deck>(`matches/deck?${params.toString()}`);
  const refreshDeck = resource.refresh;
  const [hidden, setHidden] = useState<string[]>([]),
    [selected, setSelected] = useState<MatchListing | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pending = useRef<{ key: string; id: string } | null>(null);
  const jobs = (resource.data?.jobs || []).filter(
    (j) => !hidden.includes(j.id),
  );
  const job = jobs[0];
  const [reason, setReason] = useState<(typeof passReasons)[number] | null>(
    null,
  );
  const prevRevision = useRef(revision);
  useEffect(() => {
    if (prevRevision.current !== revision) {
      prevRevision.current = revision;
      setHidden([]);
      refreshDeck();
    }
  }, [revision, refreshDeck]);
  async function decide(state: "queued" | "saved" | "passed", target = job) {
    if (!target || busy || resource.loading) return;
    setBusy(true);
    setError("");
    const key =
      target.id + ":" + state + ":" + (state === "passed" ? reason : "");
    if (pending.current?.key !== key)
      pending.current = { key, id: crypto.randomUUID() };
    try {
      const result = await api<{ actionId: string }>(
        "matches/decision",
        "POST",
        {
          requestId: pending.current.id,
          catalogId: target.id,
          state,
          reason: state === "passed" ? reason : null,
          expectedRevision: target.decisionRevision,
        },
      );
      pending.current = null;
      setHidden((v) => [...v, target.id]);
      setSelected(null);
      onDecided(
        result.actionId,
        state === "queued"
          ? `Queued ${target.title}. Nothing was sent to the employer. Open the application to prepare it and submit it yourself.`
          : state === "saved"
            ? `Saved ${target.title} for later.`
            : `Passed ${target.title}.`,
      );
      setReason(null);
      onChange();
      if (jobs.length <= 1) resource.refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  function search(form: FormData) {
    const next = new URLSearchParams(params);
    for (const key of ["q", "location", "remote"]) {
      const value = String(form.get(key) || "");
      if (value) next.set(key, value);
      else next.delete(key);
    }
    router.replace("/discover?" + next.toString(), { scroll: false });
  }
  return (
    <>
      <details
        className="swipe-search-disclosure"
        open={Boolean(params.get("q") || params.get("location"))}
      >
        <summary>
          <Search size={16} /> Search your matches{" "}
          <span>Role, company or location</span>
        </summary>
        <form
          className="match-search"
          onSubmit={(e) => {
            e.preventDefault();
            search(new FormData(e.currentTarget));
          }}
        >
          <label>
            <span>Search within your matches</span>
            <input
              name="q"
              defaultValue={params.get("q") || ""}
              placeholder="Role, skill or company"
            />
          </label>
          <label>
            <span>Location</span>
            <input
              name="location"
              defaultValue={params.get("location") || ""}
              placeholder="Any location"
            />
          </label>
          <button type="submit">
            <Search size={17} />
            Search
          </button>
          <button
            type="button"
            onClick={() => router.replace("/discover?view=swipe")}
          >
            Clear
          </button>
        </form>
      </details>
      <div className="match-layout">
        <div>
          {error && (
            <div role="alert" className="match-error">
              <p>{error}</p>
              <button
                onClick={() => {
                  setError("");
                  resource.refresh();
                }}
              >
                Reload matches
              </button>
            </div>
          )}
          {resource.error ? (
            <div className="match-empty" role="alert">
              <h2>We couldn’t load your matches</h2>
              <p>
                {resource.error} Your queue and saved decisions are still
                available.
              </p>
              <button onClick={resource.refresh}>Retry matches</button>
            </div>
          ) : resource.loading ? (
            <div className="match-loading" role="status">
              <div />
              <h2>
                {resource.phase === "slow"
                  ? "Still loading your matches…"
                  : "Finding your next opportunity…"}
              </h2>
              <p>
                {resource.phase === "slow"
                  ? "This is taking longer than usual."
                  : "Checking your preferences against employer listings."}
              </p>
              {resource.phase === "slow" && (
                <p>
                  <button onClick={resource.refresh}>Retry</button>{" "}
                  <Link href="/discover">Browse all jobs instead</Link>
                </p>
              )}
            </div>
          ) : job ? (
            <MatchCard
              job={job}
              nextTitle={jobs[1]?.title}
              busy={busy}
              onDecision={(state) => void decide(state)}
              onDetails={() => setSelected(job)}
              onUndo={onUndo}
              canUndo={canUndo}
            />
          ) : (
            <div className="match-empty">
              <Check size={30} />
              <h2>
                {resource.data?.total
                  ? "You’ve finished this batch"
                  : "No suitable jobs in this deck"}
              </h2>
              <p>
                {resource.data?.total
                  ? "Your decisions are saved. Load another batch to keep exploring."
                  : "Your strict preferences or search may exclude the available listings. We won’t fill the deck with unrelated jobs."}
              </p>
              <div>
                <button
                  className="primary"
                  onClick={() => {
                    setHidden([]);
                    resource.refresh();
                  }}
                >
                  Check for more jobs
                </button>
                <button onClick={onPreferences}>Adjust preferences</button>
                {canUndo && (
                  <button onClick={onUndo}>Undo last decision</button>
                )}
              </div>
              <Link href="/my-jobs?tab=queued">View application queue</Link>
            </div>
          )}
        </div>
        <aside className="match-side-panel">
          <h2>A closer look</h2>
          <p>
            Your decisions shape the search. Keep the roles you want to pursue;
            pass on the ones that don’t fit.
          </p>
          <Link className="match-queue-link" href="/my-jobs?tab=queued">
            Open application queue
            <ArrowRight size={17} />
          </Link>
          {job && job.otherSkills.length > 0 && (
            <section className="swipe-skill-context">
              <h3>Also in this role</h3>
              <div>
                {job.otherSkills.slice(0, 8).map((skill) => (
                  <span key={skill}>{skill}</span>
                ))}
              </div>
              <p>
                These skills appear in the posting. They aren’t confirmed CV
                experience.
              </p>
            </section>
          )}
          <section>
            <h3>Optional reason for your next pass</h3>
            <p>
              Specific feedback helps reorder future matches. A pass alone only
              hides this listing.
            </p>
            <label>
              Pass reason
              <select
                aria-label="Pass reason"
                value={reason || ""}
                onChange={(e) => setReason(e.target.value as typeof reason)}
                disabled={busy}
              >
                <option value="">No reason</option>
                {passReasons.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
          </section>
          <section>
            <details className="swipe-matching-explainer">
              <summary>How matching works</summary>
              <p>
                Target roles and skill mentions lead. Location and recency
                contribute. Explicit employer, role and location feedback gently
                lowers similar matches.
              </p>
              <p>
                Salary and eligibility gaps remain visible. There is no
                interview-probability score.
              </p>
              <button onClick={onPreferences}>
                <SlidersHorizontal size={16} />
                Matching preferences
              </button>
            </details>
          </section>
          {resource.data && (
            <p className="match-count">
              {Math.max(
                0,
                resource.data.total - hidden.length,
              ).toLocaleString()}{" "}
              undecided listings match these settings.
            </p>
          )}
        </aside>
      </div>
      {selected && (
        <MatchDetails
          job={selected}
          onClose={() => setSelected(null)}
          onQueue={() => void decide("queued", selected)}
          onSave={() => void decide("saved", selected)}
          busy={busy}
        />
      )}
    </>
  );
}
function EnabledMatchWorkspace() {
  const router = useRouter();
  const settings = useResource<MatchSettings>("matches/settings");
  const collection = useResource<MatchCollection>(
    "matches/collection?state=queued&page=1",
  );
  const [setup, setSetup] = useState(false),
    [notice, setNotice] = useState(""),
    [failure, setFailure] = useState(""),
    [lastAction, setLastAction] = useState<string | null>(null),
    [revision, setRevision] = useState(0),
    [undoBusy, setUndoBusy] = useState(false);
  const action = lastAction || collection.data?.lastActionId || null;
  async function undo() {
    if (!action || undoBusy) return;
    setUndoBusy(true);
    setFailure("");
    try {
      await api("matches/undo", "POST", { actionId: action });
      setLastAction(null);
      setNotice(
        "Last decision undone. Your deck and collections have been updated.",
      );
      setRevision((v) => v + 1);
      collection.refresh();
    } catch (e) {
      setFailure(errorText(e));
    } finally {
      setUndoBusy(false);
    }
  }
  function decided(id: string, message: string) {
    setLastAction(id);
    setNotice(message);
    setFailure("");
  }
  async function reset() {
    setFailure("");
    try {
      await api("matches/reset-learning", "POST", {});
      setRevision((v) => v + 1);
      collection.refresh();
      setNotice(
        "Feedback influence reset. Your queue, saved jobs and passed listings are unchanged.",
      );
    } catch (e) {
      setFailure(errorText(e));
    }
  }
  const showSetup =
    setup || Boolean(settings.data && !settings.data.preferences);
  return (
    <section
      className="match-workspace swipe-discovery"
      aria-labelledby="match-page-title"
    >
      <header className="match-page-heading">
        <div>
          <h1 id="match-page-title">Find your next role</h1>
          <p>A good fit starts with one decision.</p>
        </div>
        <div className="match-view-switch" aria-label="Discovery views">
          <Link href="/my-jobs?tab=queued">
            To apply <span>{collection.data?.counts.queued || 0}</span>
          </Link>
          {settings.data?.preferences && (
            <button
              className="swipe-preferences"
              onClick={() => setSetup(true)}
            >
              <SlidersHorizontal size={16} />
              <span>Preferences</span>
            </button>
          )}
        </div>
      </header>
      <div className="match-live-region" role="status" aria-live="polite">
        {notice}
      </div>
      {failure && (
        <p role="alert" className="match-error">
          {failure}
        </p>
      )}
      {settings.error ? (
        <div role="alert" className="match-empty">
          <h2>Could not load matching preferences</h2>
          <button onClick={settings.refresh}>Retry preferences</button>
        </div>
      ) : settings.loading ? (
        <p role="status">Loading your matching profile…</p>
      ) : showSetup && settings.data ? (
        <MatchPreferences
          key={settings.data.revision}
          settings={settings.data}
          onSaved={() => {
            setSetup(false);
            settings.refresh();
            setRevision((v) => v + 1);
            setNotice("Preferences saved. Your deck now uses these settings.");
          }}
          onCancel={() =>
            settings.data?.preferences
              ? setSetup(false)
              : router.push("/discover")
          }
        />
      ) : (
        <Deck
          key={settings.data?.revision}
          onChange={collection.refresh}
          onUndo={() => void undo()}
          canUndo={Boolean(action) && !undoBusy}
          onDecided={decided}
          revision={revision}
          onPreferences={() => setSetup(true)}
        />
      )}
      {settings.data?.preferences && !showSetup && (
        <details className="match-learning-settings">
          <summary>Your matching preferences and feedback</summary>
          <p>
            Strict rules:{" "}
            {[
              settings.data.preferences.roleStrict ? "target titles" : null,
              settings.data.preferences.locationStrict ? "locations" : null,
              settings.data.preferences.arrangementStrict
                ? "work arrangement"
                : null,
              settings.data.preferences.salaryStrict
                ? "comparable salary"
                : null,
            ]
              .filter(Boolean)
              .join(", ") || "none"}
            .{" "}
            {settings.data.preferences.allowUnknown
              ? "Missing details stay visible."
              : "Missing details for selected strict filters are excluded."}
          </p>
          <p>
            Only explicit Employer, Wrong role and Location pass reasons
            influence ranking. Other reasons remain in your history. A swipe
            alone does not change your preferences.
          </p>
          <div>
            <button onClick={() => setSetup(true)}>Edit preferences</button>
            <button onClick={() => void reset()}>
              Reset feedback influence
            </button>
            <Link href="/my-jobs?tab=passed">Inspect passed jobs</Link>
          </div>
        </details>
      )}
    </section>
  );
}

export default function MatchWorkspace() {
  const enabled = useMatchAccess();
  return enabled ? (
    <EnabledMatchWorkspace />
  ) : (
    <section>
      <h1>Swipe matching is in private preview</h1>
      <p>Your existing discovery and saved jobs are available.</p>
      <Link href="/discover">Explore jobs</Link>
    </section>
  );
}
