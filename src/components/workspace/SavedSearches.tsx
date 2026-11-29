"use client";
import Link from "next/link";
import { useState } from "react";
import { Bookmark } from "lucide-react";
import { api, errorText, useResource } from "./client";

type Saved = {
  id: string;
  name: string;
  query: string;
  lastViewedAt: string;
  newCount: number | null;
};

/** Saved Discover searches (Phase 4.8). Email alerts are out of scope. */
export default function SavedSearches({
  query,
  suggestedName,
}: {
  /** The current Discover URL query. */
  query: string;
  suggestedName: string;
}) {
  const list = useResource<{ searches: Saved[] }>("saved-searches");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const searches = list.data?.searches || [];
  const clean = (q: string) => {
    const p = new URLSearchParams(q);
    p.delete("page");
    p.delete("job");
    p.sort();
    return p.toString();
  };
  const current = searches.find((s) => s.query === clean(query));
  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMessage("");
    try {
      await action();
      setMessage(done);
      list.refresh();
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="saved-searches">
      <summary>
        <Bookmark size={15} aria-hidden="true" /> Saved searches
        {searches.some((s) => s.newCount)
          ? ` · ${searches.reduce((n, s) => n + (s.newCount || 0), 0)} new`
          : ""}
      </summary>
      <div className="saved-searches-body">
        {current ? (
          <p className="muted">This search is saved as “{current.name}”.</p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(
                new FormData(e.currentTarget).get("name") || "",
              ).trim();
              void run(
                () => api("saved-searches", "POST", { name, query }),
                `Saved “${name}”.`,
              );
            }}
          >
            <label>
              Name this search
              <input
                name="name"
                defaultValue={suggestedName}
                maxLength={80}
                required
              />
            </label>
            <button disabled={busy}>Save this search</button>
          </form>
        )}
        {message && <p role="status">{message}</p>}
        {list.error && <p role="alert">{list.error}</p>}
        {searches.length > 0 && (
          <ul>
            {searches.map((s) => (
              <li key={s.id}>
                {renaming === s.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const name = String(
                        new FormData(e.currentTarget).get("name") || "",
                      ).trim();
                      setRenaming(null);
                      void run(
                        () =>
                          api("saved-searches", "PATCH", { id: s.id, name }),
                        "Renamed.",
                      );
                    }}
                  >
                    <input
                      name="name"
                      defaultValue={s.name}
                      maxLength={80}
                      aria-label="New name"
                      required
                    />
                    <button disabled={busy}>Save name</button>
                  </form>
                ) : (
                  <Link
                    href={s.query ? `/discover?${s.query}` : "/discover"}
                    onClick={() =>
                      void api("saved-searches", "PATCH", {
                        id: s.id,
                        viewed: true,
                      }).catch(() => {})
                    }
                  >
                    {s.name}
                    {s.newCount ? (
                      <strong>
                        {" "}
                        · {s.newCount.toLocaleString()} new since your last
                        visit
                      </strong>
                    ) : null}
                  </Link>
                )}
                <div>
                  <button onClick={() => setRenaming(s.id)} disabled={busy}>
                    Rename
                  </button>
                  <button
                    onClick={() =>
                      void run(
                        () => api(`saved-searches?id=${s.id}`, "DELETE"),
                        `Deleted “${s.name}”.`,
                      )
                    }
                    disabled={busy}
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="muted">
          Saved searches stay in your account. “New” counts jobs JobCompass
          first found since you last opened the search.
        </p>
      </div>
    </details>
  );
}
