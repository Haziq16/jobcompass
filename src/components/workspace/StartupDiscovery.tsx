"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Bookmark, X } from "lucide-react";
import { api, errorCode, errorText, useResource } from "./client";
import LoadState from "./LoadState";
import StartupOutreach from "./StartupOutreach";
import { experienceLevels, jobFunctions } from "@/lib/job-facets";
import {
  industries,
  industryLabels,
  kindLabels,
  opportunityKinds,
  stageLabels,
  stages,
  type OpportunityKind,
} from "@/lib/companies/taxonomy";

type Row = {
  id: string;
  name: string;
  domain: string | null;
  description: string | null;
  industries: string[];
  stage: string | null;
  headquarters: string | null;
  score: number;
  kind: OpportunityKind;
  kindLabel: string;
  reasons: { text: string; evidence: { label: string; url: string } }[];
  sponsorship: string;
  openings: number;
  decision: "saved" | "dismissed" | null;
};
type List = {
  total: number;
  counts: Record<OpportunityKind, number>;
  page: number;
  pageSize: number;
  rows: Row[];
  storageFull: boolean;
};
type Detail = {
  company: {
    id: string;
    name: string;
    domain: string | null;
    description: string | null;
    careersUrl: string | null;
    lastCheckedAt: string | null;
    facts: {
      field: string;
      value: string;
      basis: string;
      sourceUrl: string;
      checkedAt: string;
      quote: string | null;
    }[];
    signals: {
      id: string;
      title: string;
      url: string;
      eventAt: string | null;
    }[];
  };
  match: {
    kind: OpportunityKind;
    kindLabel: string;
    details: {
      reasons: Row["reasons"];
      gaps: string[];
      uncertain: string[];
      excluded: string[];
      vacancies: {
        id: string;
        title: string;
        url: string;
        location: string | null;
      }[];
      sponsorship: string;
    };
  } | null;
  decision: Row["decision"];
};
type Profile = {
  values: {
    github: string;
    linkedin: string;
    portfolio: string;
    industries: string[];
    excludedIndustries: string[];
    stages: string[];
    languages: string[];
    timezoneWindow: number | null;
  };
  revision: number;
  suggested: { github: string; linkedin: string };
  base: { titles: string[]; skills: string[]; locations: string[] };
};

const label = (s: string) => s.replace(/_/g, " ");
const date = (s: string | null) =>
  s
    ? new Date(s).toLocaleDateString(undefined, { dateStyle: "medium" })
    : "never";
const filterFields: [string, string, [string, string][]][] = [
  [
    "hiring",
    "Hiring",
    [
      ["confirmed", "Confirmed openings only"],
      ...opportunityKinds.map((k) => [k, kindLabels[k]] as [string, string]),
    ],
  ],
  [
    "function",
    "Function",
    jobFunctions.filter((f) => f !== "other").map((f) => [f, label(f)]),
  ],
  ["industry", "Industry", industries.map((i) => [i, industryLabels[i]])],
  ["stage", "Stage", stages.map((s) => [s, stageLabels[s]])],
  [
    "workplace",
    "Workplace",
    [
      ["remote", "Remote"],
      ["hybrid", "Hybrid"],
      ["onsite", "On-site"],
    ],
  ],
  [
    "seniority",
    "Seniority",
    experienceLevels.filter((l) => l !== "unknown").map((l) => [l, label(l)]),
  ],
  [
    "sponsorship",
    "Sponsorship",
    [
      ["mentions", "Mentions sponsorship"],
      ["no", "No sponsorship"],
      ["unknown", "Unknown"],
    ],
  ],
  [
    "recent",
    "Activity",
    [
      ["7", "Last 7 days"],
      ["30", "Last 30 days"],
      ["90", "Last 90 days"],
    ],
  ],
  [
    "strength",
    "Match",
    [
      ["strong", "Strong"],
      ["good", "Good or better"],
    ],
  ],
];

/** Discover → Startups (Phase 12): companies where the person's background
 * fits, each labelled with what is actually confirmed. */
export default function StartupDiscovery() {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const query = new URLSearchParams({ ...filters, page: String(page) });
  for (const [k, v] of [...query]) if (!v) query.delete(k);
  const list = useResource<List>(`companies?${query}`, {
    isEmpty: (d) => d.total === 0,
  });
  const profile = useResource<Profile>("companies/profile");
  const set = (key: string, value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  async function decide(id: string, state: Row["decision"]) {
    setMessage("");
    try {
      await api("companies/decision", "POST", { companyId: id, state });
      setMessage(
        state === "saved"
          ? "Saved to My Jobs."
          : state
            ? "Dismissed."
            : "Restored.",
      );
      list.refresh();
    } catch (e) {
      setMessage(errorText(e));
    }
  }
  const noProfile =
    profile.data &&
    !profile.data.base.titles.length &&
    !profile.data.base.skills.length;
  const data = list.data;
  return (
    <section className="startups" aria-label="Startups">
      <StartupProfileForm resource={profile} onSaved={list.refresh} />
      <div className="startups-filters">
        <label className="filter-field">
          <span>Search</span>
          <input
            value={filters.q || ""}
            onChange={(e) => set("q", e.target.value)}
            placeholder="Company or product"
          />
        </label>
        <label className="filter-field">
          <span>Location</span>
          <input
            value={filters.location || ""}
            onChange={(e) => set("location", e.target.value)}
            placeholder="City or country"
          />
        </label>
        {filterFields.map(([key, name, options]) => (
          <label key={key} className="filter-field">
            <span>{name}</span>
            <select
              value={filters[key] || ""}
              onChange={(e) => set(key, e.target.value)}
            >
              <option value="">Any</option>
              {options.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
        ))}
        <button
          type="button"
          className="startups-chip"
          aria-pressed={filters.show === "dismissed"}
          onClick={() =>
            set("show", filters.show === "dismissed" ? "" : "dismissed")
          }
        >
          Show dismissed
        </button>
      </div>
      {message && (
        <p role="status" className="job-workspace-message">
          {message}
        </p>
      )}
      {data && (
        <p className="startups-counts">
          {data.total} {data.total === 1 ? "company" : "companies"}
          {opportunityKinds
            .filter((k) => data.counts[k])
            .map((k) => ` · ${data.counts[k]} ${kindLabels[k].toLowerCase()}`)}
        </p>
      )}
      <div className="startups-split">
        <div>
          <LoadState
            phase={list.phase}
            error={list.error}
            onRetry={list.refresh}
            label="startups"
            empty={
              noProfile ? (
                <p className="job-workspace-empty">
                  Add job titles or skills in{" "}
                  <Link href="/profile">Profile</Link> so we can match companies
                  to your background.
                </p>
              ) : data?.storageFull ? (
                <p className="job-workspace-empty">
                  The company database is at its storage limit, so no new
                  companies can be added yet. Existing job search is unaffected.
                </p>
              ) : (
                <p className="job-workspace-empty">
                  No companies match these filters yet. Try fewer filters, or
                  check again after the next company refresh.
                </p>
              )
            }
          />
          {data && data.total > 0 && (
            <ol className="startups-list">
              {data.rows.map((r) => (
                <li
                  key={r.id}
                  className={selected === r.id ? "active" : undefined}
                >
                  <button
                    type="button"
                    className="startups-row"
                    onClick={() => setSelected(r.id)}
                  >
                    <strong>{r.name}</strong>
                    <span className={`startups-kind startups-kind-${r.kind}`}>
                      {r.kindLabel}
                    </span>
                    {r.description && (
                      <span className="muted">{r.description}</span>
                    )}
                    {r.reasons[0] && <span>{r.reasons[0].text}</span>}
                    <span className="muted">
                      {[
                        r.headquarters,
                        r.openings
                          ? `${r.openings} relevant opening${r.openings === 1 ? "" : "s"}`
                          : "",
                        r.sponsorship === "unknown"
                          ? "Sponsorship unknown"
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </button>
                  <Decision
                    state={r.decision}
                    name={r.name}
                    onDecide={(s) => decide(r.id, s)}
                  />
                </li>
              ))}
            </ol>
          )}
          {data && data.total > data.pageSize && (
            <nav
              className="job-workspace-pagination"
              aria-label="Startup pages"
            >
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <span>
                Page {page} of {Math.ceil(data.total / data.pageSize)}
              </span>
              <button
                type="button"
                disabled={page * data.pageSize >= data.total}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </nav>
          )}
        </div>
        {selected && (
          <CompanyDetail
            key={selected}
            id={selected}
            onClose={() => setSelected(null)}
            onDecide={(s) => decide(selected, s)}
          />
        )}
      </div>
    </section>
  );
}

function Decision({
  state,
  name,
  onDecide,
}: {
  state: Row["decision"];
  name: string;
  onDecide: (s: Row["decision"]) => void;
}) {
  return (
    <div className="startups-decision">
      <button
        type="button"
        aria-pressed={state === "saved"}
        aria-label={`${state === "saved" ? "Unsave" : "Save"} ${name}`}
        onClick={() => onDecide(state === "saved" ? null : "saved")}
      >
        <Bookmark size={16} aria-hidden />{" "}
        {state === "saved" ? "Saved" : "Save"}
      </button>
      <button
        type="button"
        aria-label={`${state === "dismissed" ? "Restore" : "Dismiss"} ${name}`}
        onClick={() => onDecide(state === "dismissed" ? null : "dismissed")}
      >
        <X size={16} aria-hidden />{" "}
        {state === "dismissed" ? "Restore" : "Dismiss"}
      </button>
    </div>
  );
}

function CompanyDetail({
  id,
  onClose,
  onDecide,
}: {
  id: string;
  onClose: () => void;
  onDecide: (s: Row["decision"]) => Promise<void>;
}) {
  const detail = useResource<Detail>(`companies/${encodeURIComponent(id)}`);
  const d = detail.data;
  if (!d)
    return (
      <aside className="startups-detail">
        <LoadState
          phase={detail.phase}
          error={
            detail.errorCode === "not_found"
              ? "This company's source is no longer available."
              : detail.error
          }
          onRetry={detail.refresh}
          label="company"
        />
      </aside>
    );
  const { company, match } = d;
  const fact = (field: string) => company.facts.find((f) => f.field === field);
  const description = fact("description");
  return (
    <aside className="startups-detail" aria-label={company.name}>
      <header>
        <h2>{company.name}</h2>
        <button type="button" onClick={onClose} aria-label="Close company">
          <X size={18} aria-hidden />
        </button>
      </header>
      {match ? (
        <p className={`startups-kind startups-kind-${match.kind}`}>
          {match.kindLabel}
        </p>
      ) : (
        <p className="muted">Not a match for your profile right now.</p>
      )}
      <h3>What they build</h3>
      {description ? (
        <p>
          {description.value}{" "}
          <Source url={description.sourceUrl} checked={description.checkedAt} />
        </p>
      ) : (
        <p className="muted">Not stated on their public pages.</p>
      )}
      {match && (
        <>
          <h3>Why you might fit</h3>
          <ul>
            {match.details.reasons.map((r) => (
              <li key={r.text}>
                {r.text}{" "}
                <a href={r.evidence.url} target="_blank" rel="noreferrer">
                  {r.evidence.label}
                </a>
              </li>
            ))}
          </ul>
          {match.details.gaps.length > 0 && (
            <>
              <h3>Gaps</h3>
              <ul>
                {match.details.gaps.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ul>
            </>
          )}
          <h3>Openings</h3>
          {match.details.vacancies.length ? (
            <ul>
              {match.details.vacancies.map((v) => (
                <li key={v.id}>
                  <a href={v.url} target="_blank" rel="noreferrer">
                    {v.title} <ArrowUpRight size={14} aria-hidden />
                  </a>
                  {v.location && <span className="muted"> · {v.location}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No confirmed opening that fits you.</p>
          )}
          <h3>Can they hire someone in your situation?</h3>
          <p>
            {match.details.sponsorship === "mentions"
              ? "Their listings mention visa sponsorship."
              : match.details.sponsorship === "no"
                ? "Their listings say they don't sponsor visas."
                : "Sponsorship unknown."}
          </p>
          {(match.details.uncertain.length > 0 ||
            match.details.excluded.length > 0) && (
            <>
              <h3>What's uncertain</h3>
              <ul>
                {[...match.details.excluded, ...match.details.uncertain].map(
                  (u) => (
                    <li key={u}>{u}</li>
                  ),
                )}
              </ul>
            </>
          )}
        </>
      )}
      {company.signals.length > 0 && (
        <>
          <h3>Recent signals</h3>
          <ul>
            {company.signals.slice(0, 5).map((s) => (
              <li key={s.id}>
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.title}
                </a>
                {s.eventAt && (
                  <span className="muted"> · {date(s.eventAt)}</span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>Next step</h3>
      <p>
        {match?.details.vacancies[0] ? (
          <>Open the best-fitting opening above and apply on their site.</>
        ) : company.careersUrl ? (
          <>
            Check their{" "}
            <a href={company.careersUrl} target="_blank" rel="noreferrer">
              careers page
            </a>{" "}
            or save the company to follow it.
          </>
        ) : (
          <>Save the company to follow it.</>
        )}
      </p>
      <StartupOutreach
        companyId={company.id}
        fallbackUrl={
          company.careersUrl || match?.details.vacancies[0]?.url || null
        }
      />
      <Decision
        state={d.decision}
        name={company.name}
        onDecide={async (s) => {
          await onDecide(s);
          detail.refresh();
        }}
      />
      <p className="muted">
        Company facts last checked {date(company.lastCheckedAt)}.
      </p>
    </aside>
  );
}

function Source({ url, checked }: { url: string; checked: string }) {
  return (
    <span className="muted">
      (
      <a href={url} target="_blank" rel="noreferrer">
        source
      </a>
      , checked {date(checked)})
    </span>
  );
}

const toggle = (list: string[], v: string) =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

function StartupProfileForm({
  resource,
  onSaved,
}: {
  resource: ReturnType<typeof useResource<Profile>>;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState<Profile["values"] | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  // Raw text so a trailing comma survives while typing.
  const [langText, setLangText] = useState<string | null>(null);
  const p = resource.data;
  if (!p) return null;
  const v = draft || p.values;
  const edit = (patch: Partial<Profile["values"]>) =>
    setDraft({ ...v, ...patch });
  async function save() {
    setBusy(true);
    setMessage("");
    try {
      await api("companies/profile", "POST", {
        values: v,
        expectedRevision: p!.revision,
      });
      setDraft(null);
      setLangText(null);
      setMessage("Saved. Matches updated.");
      resource.refresh();
      onSaved();
    } catch (e) {
      setMessage(
        errorCode(e) === "revision_conflict"
          ? "This was changed in another tab. Reloaded the latest version; make your change again."
          : errorText(e),
      );
      if (errorCode(e) === "revision_conflict") {
        setDraft(null);
        resource.refresh();
      }
    } finally {
      setBusy(false);
    }
  }
  const checks = (
    key: "industries" | "excludedIndustries" | "stages",
    options: [string, string][],
  ) => (
    <div className="startups-checks">
      {options.map(([value, text]) => (
        <button
          key={value}
          type="button"
          className="startups-chip"
          aria-pressed={v[key].includes(value)}
          onClick={() => edit({ [key]: toggle(v[key], value) })}
        >
          {text}
        </button>
      ))}
    </div>
  );
  return (
    <details className="startups-profile">
      <summary>Your startup profile</summary>
      <p className="muted">
        Matching uses your <Link href="/profile">Profile</Link>
        {p.base.titles.length ? ` (${p.base.titles.join(", ")})` : ""}, job
        preferences and confirmed application facts. Everything below is
        optional.
      </p>
      {(["linkedin", "github", "portfolio"] as const).map((key) => {
        const suggestion = key === "portfolio" ? "" : p.suggested[key];
        return (
          <label key={key} className="filter-field">
            <span>
              {key === "linkedin"
                ? "LinkedIn"
                : key === "github"
                  ? "GitHub"
                  : "Portfolio"}
            </span>
            <input
              type="url"
              value={v[key]}
              onChange={(e) => edit({ [key]: e.target.value })}
              placeholder="https://"
            />
            {suggestion && !v[key] && (
              <button type="button" onClick={() => edit({ [key]: suggestion })}>
                Use {suggestion} from your CV
              </button>
            )}
          </label>
        );
      })}
      <fieldset>
        <legend>Industries you'd like</legend>
        {checks(
          "industries",
          industries.map((i) => [i, industryLabels[i]]),
        )}
      </fieldset>
      <fieldset>
        <legend>Industries to leave out</legend>
        {checks(
          "excludedIndustries",
          industries.map((i) => [i, industryLabels[i]]),
        )}
      </fieldset>
      <fieldset>
        <legend>Stages</legend>
        {checks(
          "stages",
          stages.map((s) => [s, stageLabels[s]]),
        )}
      </fieldset>
      <label className="filter-field">
        <span>Languages you work in</span>
        <input
          value={langText ?? v.languages.join(", ")}
          onChange={(e) => {
            setLangText(e.target.value);
            edit({
              languages: e.target.value
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
            });
          }}
          placeholder="English, Malay"
        />
      </label>
      <label className="filter-field">
        <span>Time-zone window (hours either side)</span>
        <input
          type="number"
          min={0}
          max={12}
          value={v.timezoneWindow ?? ""}
          onChange={(e) =>
            edit({
              timezoneWindow:
                e.target.value === "" ? null : Number(e.target.value),
            })
          }
        />
      </label>
      <button
        type="button"
        className="primary"
        disabled={busy || !draft}
        onClick={save}
      >
        {busy ? "Saving…" : "Save startup profile"}
      </button>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
