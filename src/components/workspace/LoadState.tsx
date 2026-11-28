"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { RefreshCw } from "lucide-react";
import type { ResourcePhase } from "./client";

/**
 * One loading/empty/error pattern for lists. Every state ends: after 8 s a
 * first load offers Retry and a way out; errors offer an inline Retry; a
 * refresh keeps the rows on screen and only shows a small status line.
 */
export default function LoadState({
  phase,
  error,
  onRetry,
  label,
  empty,
  leaveHref = "/my-jobs",
  leaveLabel = "Go to My Jobs",
}: {
  phase: ResourcePhase;
  error?: string;
  onRetry: () => void;
  /** What is loading, for example "jobs". */
  label: string;
  /** Shown when the load succeeded with nothing to show. */
  empty?: ReactNode;
  leaveHref?: string;
  leaveLabel?: string;
}) {
  if (phase === "loading")
    return (
      <p role="status" className="load-state">
        Loading {label}…
      </p>
    );
  if (phase === "slow")
    return (
      <div role="status" className="load-state load-state-slow">
        <p>Still loading {label}… This is taking longer than usual.</p>
        <div>
          <button onClick={onRetry}>
            <RefreshCw size={16} aria-hidden="true" /> Retry
          </button>
          <Link href={leaveHref}>{leaveLabel}</Link>
        </div>
      </div>
    );
  if (phase === "refreshing")
    return (
      <p role="status" className="load-state load-state-refreshing">
        Updating {label}…
      </p>
    );
  if (phase === "error")
    return (
      <div role="alert" className="load-state load-state-error">
        <p>{error || `Could not load ${label}.`}</p>
        <button onClick={onRetry}>
          <RefreshCw size={16} aria-hidden="true" /> Retry
        </button>
      </div>
    );
  if (phase === "empty" && empty) return <>{empty}</>;
  return null;
}
