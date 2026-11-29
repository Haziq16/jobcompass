"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { api, errorCode, errorText } from "./client";
import type { MyJobRow } from "@/lib/my-jobs";
import { statuses } from "@/lib/contracts";

/**
 * Stage actions for one My Jobs record (Phase 6.4–6.5). A job saved from
 * Discover and from Swipe shows both sets of controls. JobCompass never
 * submits: "Mark as Applied" only records what the person confirms.
 */
export default function MyJobActions({
  row,
  onChanged,
}: {
  row: MyJobRow;
  onChanged: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [askApplied, setAskApplied] = useState(false);
  const leftForEmployer = useRef(false);
  const requestIds = useRef(new Map<string, string>());
  useEffect(() => {
    const back = () => {
      if (leftForEmployer.current && document.visibilityState === "visible") {
        leftForEmployer.current = false;
        setAskApplied(true);
      }
    };
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.removeEventListener("focus", back);
      document.removeEventListener("visibilitychange", back);
    };
  }, []);
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    // Quick Browse keys: "s" saves or unsaves, "x" skips or restores.
    const target = e.target as HTMLElement;
    if (busy || e.metaKey || e.ctrlKey || e.altKey || !row.jobId) return;
    if (target.closest("input, textarea, select, [contenteditable]")) return;
    if (e.key === "s")
      void patchJob(
        { saved: !row.saved },
        row.saved ? "Removed from Saved." : "Saved.",
      );
    else if (e.key === "x" && !row.application)
      void patchJob(
        { skipped: !row.skipped },
        row.skipped ? "Restored." : "Skipped.",
      );
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setError("");
    try {
      await action();
      onChanged(done);
    } catch (e) {
      setError(
        errorCode(e) === "revision_conflict" ||
          errorCode(e) === "application_state_changed"
          ? "This job changed in another tab or on another device. Reload to see its current state."
          : errorText(e),
      );
    } finally {
      setBusy(false);
    }
  }
  const decide = (state: "queued" | "saved" | "passed" | "removed") => {
    const d = row.decision!;
    const key = `${d.id}:${d.revision}:${state}`;
    const requestId = requestIds.current.get(key) || crypto.randomUUID();
    requestIds.current.set(key, requestId);
    return run(
      () =>
        api("matches/decision", "POST", {
          requestId,
          catalogId: d.catalogId,
          state,
          reason: null,
          expectedRevision: d.revision,
        }),
      {
        queued: "Moved to To apply. Nothing was submitted.",
        saved: "Saved for later.",
        passed: "Skipped.",
        removed: "Removed from My Jobs.",
      }[state],
    );
  };
  const patchJob = (patch: object, done: string) =>
    run(() => api(`jobs/${row.jobId}`, "PATCH", patch), done);
  const saveApplication = (
    change: {
      status?: string;
      url?: string | null;
      followUpAt?: string | null;
    },
    done: string,
  ) => {
    const status = change.status || row.application!.status;
    return run(
      () =>
        api(`applications/${row.jobId}`, "PATCH", {
          status,
          notes: row.application?.notes || "",
          url: row.application?.url || null,
          appliedAt:
            row.application?.appliedAt ||
            (status === "Applied" ? new Date().toISOString() : null),
          followUpAt: row.application?.followUpAt || null,
          ...change,
        }),
      done,
    );
  };
  const setStage = (status: string) =>
    saveApplication({ status }, `Stage set to ${status}.`);
  const prepareHref = `/prepare?source=${row.source}&jobId=${encodeURIComponent(row.id)}`;
  return (
    <section className="my-job-actions" aria-label="Actions for this job">
      <p className="my-job-origins">
        In My Jobs from: {row.origins.join(" and ")} · {row.stage}
      </p>
      <div className="my-job-primary">
        {row.applyUrl && row.application?.status !== "Applied" && (
          <a
            className="job-workspace-primary"
            href={row.applyUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              leftForEmployer.current = true;
              setAskApplied(false);
            }}
          >
            Open employer form <ArrowUpRight size={16} />
          </a>
        )}
        {!row.application ||
        ["Saved", "Preparing"].includes(row.application.status) ? (
          <Link href={prepareHref}>Prepare application</Link>
        ) : null}
        {!askApplied &&
          (!row.application ||
            ["Saved", "Preparing"].includes(row.application.status)) && (
            <button
              className="my-job-already"
              disabled={busy}
              onClick={() => setAskApplied(true)}
            >
              I already applied
            </button>
          )}
        {!row.application && row.jobId && (
          <button
            className="my-job-already"
            disabled={busy}
            onClick={() =>
              void run(
                () => api(`workspace/prepare/${row.jobId}`, "POST", {}),
                "Now tracked in Applications as Preparing.",
              )
            }
          >
            Track application
          </button>
        )}
        {row.application && (
          <Link href={`/applications/${row.application.id}`}>
            Application timeline
          </Link>
        )}
      </div>
      {askApplied && (
        <div className="my-job-handoff" role="alert">
          <p>Did you submit your application on the employer site?</p>
          <button
            disabled={busy}
            onClick={() =>
              void run(
                () =>
                  api("job-workspace", "POST", {
                    action: "confirm_applied",
                    source: row.source,
                    id: row.id,
                  }),
                "Marked as Applied. JobCompass did not submit anything for you.",
              ).then(() => setAskApplied(false))
            }
          >
            Mark as Applied
          </button>
          <button disabled={busy} onClick={() => setAskApplied(false)}>
            Not yet
          </button>
        </div>
      )}
      {row.application && row.jobId && (
        <label className="my-job-field">
          Stage
          <select
            value={row.application.status}
            disabled={busy}
            onChange={(e) => void setStage(e.target.value)}
          >
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      )}
      {row.application && row.jobId && (
        <form
          className="my-job-notes"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const date = String(form.get("followUpAt") || "");
            void saveApplication(
              {
                url: String(form.get("url") || "").trim() || null,
                followUpAt: date ? new Date(date).toISOString() : null,
              },
              "Tracker details saved.",
            );
          }}
        >
          <label className="my-job-field">
            Application link
            <input
              name="url"
              type="url"
              defaultValue={row.application.url || ""}
              placeholder="https://"
            />
          </label>
          <label className="my-job-field">
            Follow up on
            <input
              name="followUpAt"
              type="date"
              defaultValue={row.application.followUpAt?.slice(0, 10) || ""}
            />
          </label>
          <button disabled={busy}>Save tracker details</button>
        </form>
      )}
      {row.decision && !row.application && (
        <div className="my-job-row-actions">
          {row.decision.state !== "queued" && (
            <button disabled={busy} onClick={() => void decide("queued")}>
              Move to To apply
            </button>
          )}
          {row.decision.state !== "saved" && (
            <button disabled={busy} onClick={() => void decide("saved")}>
              Save for later
            </button>
          )}
          {row.decision.state !== "passed" && (
            <button disabled={busy} onClick={() => void decide("passed")}>
              Skip
            </button>
          )}
          {row.decision.state !== "removed" && (
            <button disabled={busy} onClick={() => void decide("removed")}>
              Remove
            </button>
          )}
          {row.decision.state === "queued" && (
            <span className="my-job-priority">
              Priority {row.decision.priority}
              <button
                aria-label="Raise priority"
                disabled={busy}
                onClick={() =>
                  void run(
                    () =>
                      api("matches/priority", "POST", {
                        id: row.decision!.id,
                        priority: Math.min(2, row.decision!.priority + 1),
                        expectedRevision: row.decision!.revision,
                      }),
                    "Priority raised.",
                  )
                }
              >
                +
              </button>
              <button
                aria-label="Lower priority"
                disabled={busy}
                onClick={() =>
                  void run(
                    () =>
                      api("matches/priority", "POST", {
                        id: row.decision!.id,
                        priority: Math.max(0, row.decision!.priority - 1),
                        expectedRevision: row.decision!.revision,
                      }),
                    "Priority lowered.",
                  )
                }
              >
                −
              </button>
            </span>
          )}
        </div>
      )}
      {row.jobId && (
        <div className="my-job-row-actions">
          {row.saved ? (
            <button
              disabled={busy}
              onClick={() =>
                void patchJob({ saved: false }, "Removed from Saved.")
              }
            >
              Unsave
            </button>
          ) : (
            <button
              disabled={busy}
              onClick={() => void patchJob({ saved: true }, "Saved.")}
            >
              Save
            </button>
          )}
          {!row.application && (
            <button
              disabled={busy}
              onClick={() =>
                void patchJob(
                  { skipped: !row.skipped },
                  row.skipped ? "Restored." : "Skipped.",
                )
              }
            >
              {row.skipped ? "Restore" : "Skip"}
            </button>
          )}
        </div>
      )}
      {row.jobId && row.saved && (
        <form
          className="my-job-notes"
          onSubmit={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            void patchJob(
              {
                notes: String(form.get("notes") || ""),
                tags: String(form.get("tags") || "")
                  .split(",")
                  .map((t) => t.trim())
                  .filter(Boolean),
              },
              "Notes saved.",
            );
          }}
        >
          <label className="my-job-field">
            Notes
            <textarea name="notes" defaultValue={row.notes || ""} rows={3} />
          </label>
          <label className="my-job-field">
            Tags
            <input name="tags" defaultValue={row.tags.join(", ")} />
          </label>
          <button disabled={busy}>Save notes</button>
        </form>
      )}
      {error && (
        <p role="alert" className="job-workspace-message">
          {error}
        </p>
      )}
    </section>
  );
}
