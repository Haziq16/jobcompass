"use client";
import { useRef, useState } from "react";
import { api, errorText, useResource } from "./client";
import LoadState from "./LoadState";
import { usePersonalAi } from "./PersonalAiContext";
import { errorMessage } from "@/lib/error-messages";

type Contact = {
  id: string;
  name: string;
  role: string | null;
  profileUrl: string | null;
  email: string | null;
  emailStatus: string | null;
  sourceUrl: string;
  checkedAt: string;
};
type Draft = {
  id: string;
  action: string;
  state: string;
  error: string | null;
  subject: string;
  content: string;
  revision: number;
  decision: string | null;
  approvedAt: string | null;
  createdAt: string;
};
type OutreachRecord = {
  id: string;
  contactId: string;
  state: string;
  events: {
    id: string;
    state: string;
    message: string | null;
    createdAt: string;
  }[];
  drafts: Draft[];
};
type Data = { contacts: Contact[]; records: OutreachRecord[] };

// Mirrors outreachStates in src/lib/companies/outreach.ts (server-only module).
const states = [
  "Discovered",
  "Saved",
  "Researching",
  "Draft ready",
  "Approved",
  "Sent",
  "Replied",
  "Interviewing",
  "Rejected",
  "Archived",
];
const tones: [string, string][] = [
  ["shorten", "Shorter"],
  ["warmer", "Warmer"],
  ["more_formal", "More formal"],
  ["more_direct", "More direct"],
];
const when = (s: string) =>
  new Date(s).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

/** 13.1–13.4: who to contact, a private draft written with the person's own
 * AI key, approval, and manual tracking. Copy and mail links only; nothing is
 * sent from JobCompass. */
export default function StartupOutreach({
  companyId,
  fallbackUrl,
}: {
  companyId: string;
  /** Careers page or an opening, shown when no published email exists. */
  fallbackUrl: string | null;
}) {
  const data = useResource<Data>(
    `companies/outreach/${encodeURIComponent(companyId)}`,
  );
  const ai = usePersonalAi();
  const [contactId, setContactId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [edit, setEdit] = useState<{ subject: string; content: string } | null>(
    null,
  );
  const request = useRef<{ input: string; id: string } | null>(null);
  if (!data.data)
    return (
      <LoadState
        phase={data.phase}
        error={data.error}
        onRetry={data.refresh}
        label="contacts"
      />
    );
  const { contacts, records } = data.data;
  const chosen = contactId ?? contacts[0]?.id ?? "";
  const contact = contacts.find((c) => c.id === chosen) || null;
  const record = records.find((r) => r.contactId === chosen) || null;
  const latest = record?.drafts.find((d) => d.state === "succeeded") || null;
  const lastFailure =
    record?.drafts[0] && record.drafts[0].state !== "succeeded"
      ? record.drafts[0]
      : null;
  const aiReady =
    ai.enabled &&
    Boolean(ai.config.model) &&
    (ai.config.saved || ai.config.apiKey);

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMessage("");
    try {
      await action();
      setMessage(done);
      data.refresh();
    } catch (e) {
      setMessage(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  function draft(action: string) {
    // One key per distinct request, so a double click never pays twice.
    const input = `${chosen}:${action}:${latest?.id || ""}:${latest?.revision || 0}`;
    if (request.current?.input !== input)
      request.current = { input, id: crypto.randomUUID() };
    const key = request.current.id;
    return run(async () => {
      const result = await api<Draft>("companies/outreach/draft", "POST", {
        companyId,
        contactId: chosen,
        action,
        ...(action === "write" ? {} : { fromDraftId: latest!.id }),
        requestKey: key,
        provider: ai.config.provider,
        model: ai.config.model,
        ...(ai.config.saved
          ? { useSavedConnection: true }
          : { apiKey: ai.config.apiKey }),
      });
      request.current = null;
      setEdit(null);
      if (result.state !== "succeeded")
        throw new Error(
          result.error
            ? errorMessage(result.error)
            : "No draft was produced. No automatic retry was made.",
        );
    }, "Draft ready. Check it, edit it, then approve it.");
  }
  const text = latest ? `${latest.subject}\n\n${latest.content}` : "";
  const approved = Boolean(
    latest?.decision === "approved" && latest.approvedAt,
  );

  return (
    <section className="startups-outreach" aria-label="Contacts and outreach">
      <h3>Who to contact</h3>
      {contacts.length ? (
        <ul className="startups-contacts">
          {contacts.map((c) => (
            <li key={c.id}>
              <label>
                <input
                  type="radio"
                  name={`contact-${companyId}`}
                  checked={chosen === c.id}
                  onChange={() => {
                    setContactId(c.id);
                    setEdit(null);
                  }}
                />
                <span>
                  <strong>{c.name}</strong>
                  {c.role && ` · ${c.role}`}
                </span>
              </label>
              <span className="muted">
                {c.email
                  ? `${c.email} (published on their site)`
                  : "No published email"}
                {c.profileUrl && (
                  <>
                    {" · "}
                    <a href={c.profileUrl} target="_blank" rel="noreferrer">
                      Public profile
                    </a>
                  </>
                )}
                {" · "}
                <a href={c.sourceUrl} target="_blank" rel="noreferrer">
                  source
                </a>
                , checked {when(c.checkedAt)}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No named contacts on their public pages.</p>
      )}
      {!contacts.some((c) => c.email) && fallbackUrl && (
        <p>
          No published email. Use their{" "}
          <a href={fallbackUrl} target="_blank" rel="noreferrer">
            careers page or an opening
          </a>{" "}
          instead.
        </p>
      )}

      <h3>Track</h3>
      <label className="filter-field">
        <span>Status{contact ? ` with ${contact.name}` : ""}</span>
        <select
          value={record?.state || "Discovered"}
          disabled={busy}
          onChange={(e) =>
            run(
              () =>
                api("companies/outreach/state", "POST", {
                  companyId,
                  contactId: chosen,
                  state: e.target.value,
                }),
              "Status saved.",
            )
          }
        >
          {states.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      {record && record.events.length > 0 && (
        <ol className="startups-events">
          {record.events.map((e) => (
            <li key={e.id}>
              {e.state}
              {e.message && ` — ${e.message}`}{" "}
              <span className="muted">{when(e.createdAt)}</span>
            </li>
          ))}
        </ol>
      )}

      <h3>Draft</h3>
      {!aiReady ? (
        <p className="muted">
          Drafts use your own AI key. Add it in{" "}
          <a href="/assistant">AI Studio</a>; you can still track this company
          without one.
        </p>
      ) : (
        <div className="startups-decision">
          <button type="button" disabled={busy} onClick={() => draft("write")}>
            {latest ? "Write a new draft" : "Write a draft"}
          </button>
          {latest &&
            tones.map(([action, label]) => (
              <button
                key={action}
                type="button"
                disabled={busy}
                onClick={() => draft(action)}
              >
                {label}
              </button>
            ))}
        </div>
      )}
      {lastFailure && (
        <p role="alert" className="job-workspace-message">
          {lastFailure.error
            ? errorMessage(lastFailure.error)
            : "The last request didn't finish."}
        </p>
      )}
      {latest && (
        <div className="startups-draft">
          <label className="filter-field">
            <span>Subject</span>
            <input
              value={edit?.subject ?? latest.subject}
              onChange={(e) =>
                setEdit({
                  subject: e.target.value,
                  content: edit?.content ?? latest.content,
                })
              }
            />
          </label>
          <label className="filter-field">
            <span>Message</span>
            <textarea
              rows={10}
              value={edit?.content ?? latest.content}
              onChange={(e) =>
                setEdit({
                  subject: edit?.subject ?? latest.subject,
                  content: e.target.value,
                })
              }
            />
          </label>
          <p className="muted">
            {approved
              ? `Approved ${when(latest.approvedAt!)}.`
              : latest.decision === "rejected"
                ? "Rejected."
                : "Not approved yet."}{" "}
            Built only from your profile and the company's sourced facts.
          </p>
          <div className="startups-decision">
            {edit && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  run(
                    () =>
                      api("companies/outreach/edit", "POST", {
                        id: latest.id,
                        revision: latest.revision,
                        ...edit,
                      }).then(() => setEdit(null)),
                    "Edit saved. Approve it again when you're happy.",
                  )
                }
              >
                Save edit
              </button>
            )}
            {!edit && !approved && (
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={() =>
                  run(
                    () =>
                      api("companies/outreach/decide", "POST", {
                        id: latest.id,
                        decision: "approved",
                      }),
                    "Approved.",
                  )
                }
              >
                Approve
              </button>
            )}
            {!edit && latest.decision !== "rejected" && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  run(
                    () =>
                      api("companies/outreach/decide", "POST", {
                        id: latest.id,
                        decision: "rejected",
                      }),
                    "Rejected.",
                  )
                }
              >
                Reject
              </button>
            )}
            <button
              type="button"
              disabled={busy || Boolean(edit)}
              onClick={() =>
                navigator.clipboard.writeText(text).then(
                  () => setMessage("Copied."),
                  () =>
                    setMessage(
                      "Couldn't copy. Select the text and copy it yourself.",
                    ),
                )
              }
            >
              Copy
            </button>
            {approved && !edit && contact?.email && (
              <a
                className="startups-mail"
                href={`mailto:${contact.email}?subject=${encodeURIComponent(latest.subject)}&body=${encodeURIComponent(latest.content)}`}
              >
                Open in your mail app
              </a>
            )}
            {approved && record?.state !== "Sent" && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  run(
                    () =>
                      api("companies/outreach/state", "POST", {
                        companyId,
                        contactId: chosen,
                        state: "Sent",
                      }),
                    "Marked as sent.",
                  )
                }
              >
                I sent it
              </button>
            )}
          </div>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
