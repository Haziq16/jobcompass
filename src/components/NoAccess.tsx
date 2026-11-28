import Link from "next/link";
import { Compass } from "lucide-react";
import { SignOut } from "./AccountControls";

/** Shown to a signed-in account that this workspace does not admit (403). */
export default function NoAccess({ hosted }: { hosted: boolean }) {
  return (
    <main className="status-page" aria-labelledby="status-page-title">
      <Link className="brand" href="/">
        <Compass aria-hidden="true" /> JobCompass<span>.</span>
      </Link>
      <h1 id="status-page-title">You don’t have access to this workspace</h1>
      <p>
        You’re signed in, but this JobCompass workspace is private to its owner.
        Your session is still active; nothing was changed.
      </p>
      <div className="status-page-actions">
        {hosted ? (
          <>
            <SignOut />
            <Link href="/sign-in">Use a different account</Link>
          </>
        ) : (
          <p className="muted">
            Open JobCompass from this computer at http://127.0.0.1:3000.
          </p>
        )}
      </div>
    </main>
  );
}
