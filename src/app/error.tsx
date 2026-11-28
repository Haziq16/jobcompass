"use client";
import Link from "next/link";
import { Compass } from "lucide-react";

/**
 * Shown when a page or the workspace layout fails on the server, for example
 * when the database can't be reached while reading the session. It is not a
 * sign-in problem, so it never sends the person to the sign-in page.
 */
export default function Error({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const reference =
    error instanceof Error && "digest" in error
      ? String((error as Error & { digest?: string }).digest || "")
      : "";
  return (
    <main className="status-page" aria-labelledby="status-page-title">
      <Link className="brand" href="/">
        <Compass aria-hidden="true" /> JobCompass<span>.</span>
      </Link>
      <h1 id="status-page-title">Can’t reach JobCompass right now</h1>
      <p>
        This is usually brief. Your saved jobs, notes and applications are safe;
        you are still signed in.
      </p>
      <div className="status-page-actions">
        <button className="primary" onClick={() => retry()}>
          Retry
        </button>
        <button onClick={() => window.location.reload()}>Reload page</button>
      </div>
      {reference && (
        <p className="muted">
          If this keeps happening, quote reference <code>{reference}</code>.
        </p>
      )}
    </main>
  );
}
