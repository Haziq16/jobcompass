"use client";
import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { api, useResource } from "./client";
import { optionLabels } from "@/lib/catalog-display";

// Discover filter bar (Phase 4.4). Each button opens its group; nothing
// changes until Apply. On phones one button opens a full-height sheet with
// every group and a "Show N jobs" button. All state lives in the URL.

export type Group =
  | "experience"
  | "visa"
  | "salary"
  | "workplace"
  | "type"
  | "team"
  | "date"
  | "more";
const GROUPS: [Group, string][] = [
  ["experience", "Experience"],
  ["visa", "Visa"],
  ["salary", "Salary"],
  ["workplace", "Workplace"],
  ["type", "Job type"],
  ["team", "Team"],
  ["date", "Date posted"],
  ["more", "More filters"],
];
/** URL keys each group owns, for its "(n)" badge and its Clear. */
const KEYS: Record<Group, string[]> = {
  experience: ["experience"],
  visa: ["visa"],
  salary: ["salaryMin", "currency", "salaryOnly"],
  workplace: ["workplace", "region", "remote"],
  type: ["type"],
  team: ["team"],
  date: ["since", "freshness", "after"],
  more: [
    "company",
    "employer",
    "source",
    "platform",
    "country",
    "city",
    "languages",
    "education",
    "skills",
    "exclude",
    "excludeIn",
    "hide",
  ],
};
/** Groups whose "Only jobs that show this" maps to `known=`. */
const KNOWN: Partial<Record<Group, string>> = {
  experience: "experience",
  visa: "visa",
  workplace: "workplace",
  type: "type",
  team: "team",
};
const CURRENCIES = ["USD", "GBP", "EUR", "CAD", "AUD", "SGD", "INR", "CHF"];
const LAST_VISIT_KEY = "jobcompass-discover-last-visit";

type Counts = Record<string, Record<string, number>> | null;
type Draft = Record<string, string>;

const listOf = (value: string | undefined) =>
  (value || "").split(",").filter(Boolean);
const toggle = (value: string | undefined, option: string) => {
  const list = listOf(value);
  return (
    list.includes(option) ? list.filter((v) => v !== option) : [...list, option]
  ).join(",");
};
function activeCount(params: URLSearchParams, group: Group) {
  return KEYS[group].reduce((n, key) => {
    const value = params.get(key);
    if (
      !value ||
      key === "freshness" ||
      key === "currency" ||
      key === "excludeIn"
    )
      return n;
    return n + Math.max(1, listOf(value).length);
  }, 0);
}

function Option({
  checked,
  onChange,
  label,
  count,
  type = "checkbox",
  name,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  count?: number;
  type?: "checkbox" | "radio";
  name?: string;
}) {
  return (
    <label className="filter-option">
      <input type={type} name={name} checked={checked} onChange={onChange} />
      <span>{label}</span>
      {count !== undefined && <small>{count.toLocaleString()}</small>}
    </label>
  );
}

function GroupFields({
  group,
  draft,
  set,
  counts,
  employers,
}: {
  group: Group;
  draft: Draft;
  set: (values: Draft) => void;
  counts: Counts;
  employers: string[];
}) {
  const known = KNOWN[group];
  const strict = known ? listOf(draft.known).includes(known) : false;
  const options = (key: string, countGroup = key) =>
    Object.entries(optionLabels[key]).map(([value, label]) => (
      <Option
        key={value}
        label={label}
        count={counts?.[countGroup]?.[value]}
        checked={listOf(draft[key]).includes(value)}
        onChange={() => set({ [key]: toggle(draft[key], value) })}
      />
    ));
  const strictBox = known && (
    <label className="filter-option filter-strict">
      <input
        type="checkbox"
        checked={strict}
        onChange={() => set({ known: toggle(draft.known, known) })}
      />
      <span>Only jobs that show this</span>
      {counts?.[known]?.unknown !== undefined && (
        <small>{counts[known].unknown.toLocaleString()} don’t say</small>
      )}
    </label>
  );
  if (
    group === "experience" ||
    group === "workplace" ||
    group === "type" ||
    group === "team"
  )
    return (
      <fieldset>
        <legend>{GROUPS.find(([g]) => g === group)![1]}</legend>
        {options(group)}
        {group === "workplace" && (
          <label className="filter-field">
            Remote region
            <input
              value={draft.region || ""}
              onChange={(e) => set({ region: e.target.value })}
              placeholder="For example Europe or United States"
            />
          </label>
        )}
        {strictBox}
      </fieldset>
    );
  if (group === "visa")
    return (
      <fieldset>
        <legend>Visa sponsorship</legend>
        {Object.entries(optionLabels.visa).map(([value, label]) => (
          <Option
            key={value}
            type="radio"
            name="visa"
            label={label}
            checked={draft.visa === value}
            onChange={() => set({ visa: value })}
          />
        ))}
        <Option
          type="radio"
          name="visa"
          label="Any"
          checked={!draft.visa}
          onChange={() => set({ visa: "" })}
        />
        {strictBox}
        <p className="filter-help">
          Based on what the listing says. Unclear wording counts as not stated.
        </p>
      </fieldset>
    );
  if (group === "salary")
    return (
      <fieldset>
        <legend>Salary</legend>
        <div className="filter-row">
          <label className="filter-field">
            At least (per year)
            <input
              inputMode="numeric"
              value={draft.salaryMin || ""}
              onChange={(e) =>
                set({ salaryMin: e.target.value.replace(/[^\d]/g, "") })
              }
              placeholder="50000"
            />
          </label>
          <label className="filter-field">
            Currency
            <select
              value={draft.currency || "USD"}
              onChange={(e) => set({ currency: e.target.value })}
            >
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
        </div>
        <Option
          label="Only jobs that list a salary"
          count={
            counts?.salary
              ? Object.entries(counts.salary)
                  .filter(([k]) => k !== "unknown")
                  .reduce((n, [, v]) => n + v, 0)
              : undefined
          }
          checked={draft.salaryOnly === "true"}
          onChange={() =>
            set({ salaryOnly: draft.salaryOnly === "true" ? "" : "true" })
          }
        />
        <p className="filter-help">
          Hourly, daily and monthly pay is compared as a yearly amount. Other
          currencies are never converted.
        </p>
      </fieldset>
    );
  if (group === "date")
    return (
      <fieldset>
        <legend>Date posted</legend>
        {[
          ["", "Any time"],
          ["1h", "Last hour"],
          ["24h", "Last 24 hours"],
          ["7d", "Last 7 days"],
        ].map(([value, label]) => (
          <Option
            key={value}
            type="radio"
            name="since"
            label={label}
            checked={(draft.since || "") === value}
            onChange={() => set({ since: value })}
          />
        ))}
        <label className="filter-field">
          Date filter uses
          <select
            value={draft.freshness || "posted"}
            onChange={(e) =>
              set({
                freshness: e.target.value === "posted" ? "" : e.target.value,
              })
            }
          >
            <option value="posted">Employer publication date</option>
            <option value="found">When JobCompass first found it</option>
          </select>
        </label>
        <LastVisit draft={draft} set={set} />
      </fieldset>
    );
  return (
    <fieldset>
      <legend>More filters</legend>
      <label className="filter-field">
        Company
        <select
          value={draft.company || draft.employer || ""}
          onChange={(e) => set({ company: e.target.value, employer: "" })}
        >
          <option value="">All companies</option>
          {employers.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <label className="filter-field">
        City
        <input
          value={draft.city || ""}
          onChange={(e) => set({ city: e.target.value })}
        />
      </label>
      <label className="filter-field">
        Country
        <input
          value={draft.country || ""}
          onChange={(e) => set({ country: e.target.value })}
          placeholder="For example Germany"
        />
      </label>
      <label className="filter-field">
        Languages you can work in
        <input
          value={draft.languages || ""}
          onChange={(e) => set({ languages: e.target.value })}
          placeholder="English, German"
        />
      </label>
      <label className="filter-field">
        Your education
        <select
          value={draft.education || ""}
          onChange={(e) => set({ education: e.target.value })}
        >
          <option value="">Any requirement</option>
          {Object.entries(optionLabels.education).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="filter-field">
        Skills (all of)
        <input
          value={draft.skills || ""}
          onChange={(e) => set({ skills: e.target.value })}
          placeholder="Python, SQL"
        />
      </label>
      <label className="filter-field">
        Exclude words
        <input
          value={draft.exclude || ""}
          onChange={(e) => set({ exclude: e.target.value })}
          placeholder="agency, night shift"
        />
      </label>
      <Option
        label="Also exclude words found in the description"
        checked={draft.excludeIn === "all"}
        onChange={() =>
          set({ excludeIn: draft.excludeIn === "all" ? "" : "all" })
        }
      />
      <div className="filter-sub">
        <span>Source</span>
        {options("source")}
      </div>
      <div className="filter-sub">
        <span>Hide jobs you have</span>
        {options("hide")}
      </div>
    </fieldset>
  );
}

function LastVisit({ draft, set }: { draft: Draft; set: (v: Draft) => void }) {
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => {
    try {
      setLast(localStorage.getItem(LAST_VISIT_KEY));
    } catch {
      setLast(null);
    }
  }, []);
  if (!last && !draft.after) return null;
  return (
    <Option
      label="New since your last visit"
      checked={Boolean(draft.after)}
      onChange={() => set({ after: draft.after ? "" : last || "" })}
    />
  );
}

/** Remembers this visit so the next one can offer "New since your last visit". */
export function useLastVisit() {
  useEffect(() => {
    const now = new Date().toISOString();
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(LAST_VISIT_KEY, now);
      } catch {
        // Private windows may block storage; the option is then not offered.
      }
    }, 5000);
    return () => clearTimeout(timer);
  }, []);
}

export default function FilterBar({
  params,
  apiQuery,
  employers,
  onApply,
}: {
  params: URLSearchParams;
  /** The current catalogue query, used for option counts. */
  apiQuery: string;
  employers: string[];
  onApply: (values: Draft) => void;
}) {
  const [open, setOpen] = useState<Group | "all" | null>(null);
  const [draft, setDraft] = useState<Draft>({});
  const [preview, setPreview] = useState<number | null>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const counts = useResource<{ counts: Counts }>(`catalog/facets?${apiQuery}`);
  const allKeys = [...new Set(Object.values(KEYS).flat()), "known"];
  function start(group: Group | "all") {
    setDraft(Object.fromEntries(allKeys.map((k) => [k, params.get(k) || ""])));
    setOpen(open === group ? null : group);
  }
  const set = (values: Draft) => setDraft((d) => ({ ...d, ...values }));
  function apply() {
    const values = { ...draft };
    if (!values.salaryMin) values.currency = "";
    else if (!values.currency) values.currency = "USD";
    setOpen(null);
    onApply(values);
  }
  function clear(group: Group | "all") {
    const keys = group === "all" ? allKeys : [...KEYS[group]];
    const values = Object.fromEntries(keys.map((k) => [k, ""]));
    if (group !== "all" && KNOWN[group])
      values.known = listOf(params.get("known") || "")
        .filter((g) => g !== KNOWN[group])
        .join(",");
    setOpen(null);
    onApply(values);
  }
  useEffect(() => {
    const dialog = sheet.current;
    if (!dialog) return;
    if (open === "all" && !dialog.open) dialog.showModal();
    if (open !== "all" && dialog.open) dialog.close();
  }, [open]);
  // The phone sheet previews how many jobs the draft would show.
  useEffect(() => {
    if (open !== "all") return;
    const query = new URLSearchParams(apiQuery);
    for (const [key, value] of Object.entries(draft))
      if (value) query.set(key, value);
      else query.delete(key);
    if (query.get("salaryMin") && !query.get("currency"))
      query.set("currency", "USD");
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api<{ total: number }>(`catalog?${query}`, "GET", undefined, {
        signal: controller.signal,
      })
        .then((r) => setPreview(r.total))
        .catch(() => setPreview(null));
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, draft, apiQuery]);
  const total = GROUPS.reduce((n, [g]) => n + activeCount(params, g), 0);
  const fields = (group: Group) => (
    <GroupFields
      group={group}
      draft={draft}
      set={set}
      counts={counts.data?.counts || null}
      employers={employers}
    />
  );
  return (
    <div className="filter-bar">
      <button
        className="filter-bar-sheet-button"
        aria-haspopup="dialog"
        onClick={() => start("all")}
      >
        <SlidersHorizontal size={16} aria-hidden="true" />
        Filters{total ? ` (${total})` : ""}
      </button>
      <ul className="filter-bar-groups" aria-label="Filters">
        {GROUPS.map(([group, label]) => {
          const n = activeCount(params, group);
          return (
            <li key={group}>
              <button
                aria-expanded={open === group}
                aria-controls={`filter-panel-${group}`}
                className={n ? "is-active" : undefined}
                onClick={() => start(group)}
              >
                {label}
                {n ? ` (${n})` : ""}
              </button>
            </li>
          );
        })}
      </ul>
      {open && open !== "all" && (
        <form
          id={`filter-panel-${open}`}
          className="filter-panel"
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(null);
          }}
        >
          {fields(open)}
          <div className="filter-actions">
            <button type="submit" className="primary">
              Apply filters
            </button>
            <button type="button" onClick={() => clear(open)}>
              Clear
            </button>
          </div>
          {counts.data && !counts.data.counts && (
            <p className="filter-help">
              Counts are unavailable right now; filters still work.
            </p>
          )}
        </form>
      )}
      <dialog
        ref={sheet}
        className="filter-sheet"
        aria-labelledby="filter-sheet-title"
        onCancel={(e) => {
          e.preventDefault();
          setOpen(null);
        }}
      >
        {open === "all" && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              apply();
            }}
          >
            <header>
              <h2 id="filter-sheet-title">Filters</h2>
              <button
                type="button"
                aria-label="Close filters"
                onClick={() => setOpen(null)}
              >
                <X size={20} />
              </button>
            </header>
            <div className="filter-sheet-body">
              {GROUPS.map(([group]) => (
                <div key={group}>{fields(group)}</div>
              ))}
            </div>
            <footer>
              <button type="button" onClick={() => clear("all")}>
                Clear all
              </button>
              <button type="submit" className="primary">
                {preview === null
                  ? "Show jobs"
                  : `Show ${preview.toLocaleString()} ${preview === 1 ? "job" : "jobs"}`}
              </button>
            </footer>
          </form>
        )}
      </dialog>
    </div>
  );
}
