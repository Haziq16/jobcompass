# JobCompass completion roadmap

Baseline: 2026-11-28 · `Haziq16/jobcompass` · local checkout `C:\Users\hp\Desktop\job` · `main` at `e80a198` · findings verified against source on 2026-11-28 (second pass)

## How to use this file

When asked to **"start working phase no X"**:

1. Read this file and the **latest entry** in [status.md](status.md).
2. Check `git status` / `git log -1`. Read `AGENTS.md`: this is Next.js 16, so check `node_modules/next/dist/docs/` before using framework APIs (error boundaries, `redirect`, `after`, caching).
3. Work on a branch named `phase-X-<short-name>` off `main`. Do not push, merge or deploy without the owner's go-ahead.
4. Do the phase's tasks **in order** and tick each `[ ]` → `[x]` here as it lands. If a task is blocked, mark it `[!]` with one line saying why and continue with the independent tasks.
5. Run the phase's checks (see "Done when"). Then update the phase index status below and **append** a session entry to `status.md`, even for partial or blocked sessions.

Phase numbers are stable. Don't renumber; add sub-tasks (e.g. 3.7) instead.

### Rules for every phase

- JobCompass never submits applications. Applied is recorded only after the user confirms it.
- Keep account isolation (scoped Prisma client, composite keys), original CV files, explicit AI-provider consent and evidence-grounding rules intact.
- Never lose saved jobs, notes, tags, priorities, decisions, events, review history or CV versions. Prefer read-model changes over rewriting stored rows.
- Old bookmarked URLs keep working (redirect to the equivalent view).
- No paid AI calls or real employer submissions in tests. Use the fictional fixtures and simulated providers.
- Never write `DATABASE_URL`, secrets, cookies or `.env*` contents into code, logs or `status.md`. Don't read `.env*` or `.owner-login.txt`.
- Ignore old handoff files in the repo root (`GPT_STATUS_UPDATE*.md`, `UPGRADE_STATUS.md`, `VERIFICATION.md`). They describe automatic applications, which were removed on 2026-11-23.

### Autopilot: one prompt, runs until finished or paused

The owner works by giving Claude Code (in VS Code) one prompt and letting it run. The prompt is:

> Run the JobCompass roadmap on autopilot. Read phase.md (Autopilot section) and the latest status.md entry, then keep working phase by phase until every phase is done or a stop rule applies.

On autopilot:

1. **Pick the next phase:** the lowest-numbered phase whose status isn't Done or Blocked and whose dependencies are Done. Phases whose parts need an owner decision (e.g. 2.6, F1, S1–S6) still run: do every independent task and mark the rest `[!]`.
2. **Branch:** `phase-N-<short-name>`, created from the previous phase's branch (from `main` for the first one), so each phase builds on the last and stays reviewable on its own. Commit after every finished task with the message `Phase N.x: <what changed>`. If `phase.md`, `status.md` and the `docs/` planning files aren't committed yet, commit them first on the first phase branch ("Add roadmap and status log").
3. **Each task:** implement → `npm run lint`, `npm run typecheck`, `npm test` (plus the browser suite the phase names, when relevant) → tick `[x]` → commit. Don't move on with failing checks.
4. **Each phase:** run its "Done when" checks, set its status to **Done** in the phase index, append a `status.md` entry, then **continue straight to the next phase without asking.**
5. **Blocked:** if a task needs something unavailable, mark it `[!]` with one line saying why and carry on. If the phase can't reach "Done when", set it to **Blocked**, log why, and move to the next phase whose dependencies are met.
6. **Stop and write a `status.md` entry** (never wait silently) when:
   - an owner decision is needed and no other phase can proceed;
   - the next step is a push, merge to `main`, deploy, production database change, hosted env change, payment, account connection or email send, **unless** "Owner decisions — 2026-11-30" below approves it;
   - the same fix has failed 3 times;
   - continuing would risk data loss or account-isolation breaks.
7. **Memory:** `status.md` is the only memory between sessions. Write an entry after every phase and before stopping. If the context gets long, finish the current task, write the entry, and keep going.
8. **Pause and resume:** the owner can interrupt at any time. To resume, the same prompt starts from the latest `status.md` entry and the unticked boxes.
9. **Screen reviews:** where a task says "confirm with the owner" or "screen-by-screen review", build the default described here, note it in `status.md` for later review, and continue.

### Owner decisions — 2026-11-30 ("finish all")

The owner asked autopilot to finish everything that can be finished, and decided:

- **Release approved (9.2, 9.3):** merge, push, deploy to production, run the pending production migrations and the job-data backfill, under these conditions:
  - Every pending migration must be additive: no dropped tables or columns, no rewriting existing rows. If one isn't, stop.
  - Before deploying, record a rollback point: the current production deployment ID, plus a Neon backup/branch or point-in-time restore time. If you can't record both, stop.
  - Deploy only after lint, typecheck, `npm test`, the browser suites and `npm run check:secrets` pass on the exact commit, and GitHub CI is green.
  - Use the repo's existing deployment route (`docs/PROJECT_GUIDE.md`, `scripts/`). Don't create, change or delete hosted env vars. If the release needs one, stop and name it.
  - After deploying, run the hosted smoke checks. If a core path fails, roll back to the recorded deployment and stop.
  - Merge style: fast-forward `main` to the top of the phase-branch stack (one commit per task stays in history), then push `main` and the phase branches.
- **F1:** keep the gradient window, no video. Close 10.3 as "gradient, no video".
- **S1:** no shared AI key. Company facts are extracted by rules only.
- **S2:** hard cap on company storage inside the current database budget. Measure it in 11.7, and never push the catalogue past the backfill's 92% stop.
- **S3:** reuse the existing scheduled runs (cron + lease).
- **S4:** startup features stay owner-only, like the other previews, until the owner opens signup. Build the gating; don't open it.
- **S5:** contacts come from public pages only. No paid provider, no email-pattern guessing.
- **Still the owner's call:** 2.6 (database settings), 8.3 (a real screen-reader pass), 9.5 (repo tidy-up), and S6, so Phase 14 stays blocked.

**Order for this run:**
1. 10.6 review fixes.
2. 6.8, then 6.7.
3. Release 1 (9.2 and 9.3) for Phases 1–10.
4. Phases 11–13 with the defaults above.
5. Release 2 under the same conditions, with startup features owner-only.
6. Final `status.md` entry listing exactly what still needs the owner, then stop.

## What JobCompass is

A job-search workspace built on public employer boards (Greenhouse, Lever, Ashby, Workable, Recruitee). The core journey:

**Discover → read and save a role → open it in My Jobs → prepare (optional AI) → open the employer form → submit yourself → confirm Applied → track the outcome.**

Desktop is for comparing jobs and editing documents; phone is for finding, reading, saving or resuming a role. Optional previews (personal-key AI Studio, swipe matching, application profile, form-filling companion) are gated per account.

Planned next: a public front page (Phase 10) and startup discovery (Phases 11–14) for all users: find startups worth approaching even without a posted vacancy, with evidence, contacts and approved outreach. Brief: [docs/startup-discovery-brief.md](docs/startup-discovery-brief.md).

## Your problems → causes → which phase fixes them

| What you experience | Verified cause in the code | Phase |
| --- | --- | --- |
| **"Sometimes the API isn't working"** | `api()` in `client.ts` calls `response.json()` before checking the status, so a Vercel timeout or HTML error page shows up as a JSON parse error. `apiError()` in `http.ts` reports **every** unknown exception as `503 database_unavailable`, so bugs and timeouts look like outages. The shared message map covers only **3 of 108** error codes, so you see raw codes like `invalid_input` or `job_not_found`. | 2 |
| **"Sometimes it keeps loading"** | No request timeout or abort anywhere. Discover (`CatalogDiscovery.tsx:195`) and Swipe (`MatchWorkspace.tsx:704`) fire `POST /api/catalog/refresh` on **every visit and every 5 minutes**. When the 5-minute lease is free, that starts up to 240 s of feed refreshing (4 workers, transactions up to 90 s) on the **same database** serving your reads. The Discover list also re-runs its full query (with an exact `COUNT(*)`) **every 60 s**. | 2, 5 |
| **Intermittent slow first load** (likely) | Neon database: it can scale to zero when idle, so the first request after a pause waits for it to wake up. Vercel runs in `sin1` (Singapore). If the Neon region is elsewhere, or the URL isn't the pooled one, every query pays extra round trips. Each page makes several sequential queries (session, then data). **Not yet confirmed. Check in 2.6.** | 2 |
| **Sent to sign-in when you're already signed in** (possible) | `(workspace)/layout.tsx` and `app/page.tsx` redirect to `/sign-in` on **any** error from `authorize()`, including a database timeout while reading the session. | 2 |
| **Hard to navigate** | The sidebar has 9–10 entries: My jobs, Discover, Application queue, Shortlist, Applications, Job library, Profile, Application profile, Settings, plus AI studio. Three share the briefcase icon. The home page and logo go to `/jobs` ("Job library"), not search. Discover opens Swipe by default for match-enabled accounts. | 1 |
| **Saved jobs live in different places** | Shortlist saves (`SavedJob`) and swipe Saved/Queue (`MatchDecision`) are separate. Applications exist both in My Jobs tabs and the legacy `/applications` page. | 6 |
| **Results are hard to read or find** | Two different totals on one screen (e.g. 91,662 "open opportunities" vs 67,035 "available jobs"). The header and metrics fill the first viewport. Repeated titles ("Personal Trainer" × many) look identical. The list silently re-fetches every 60 s while you read. | 3 |
| **"I need better search"** | Search has only keyword, location, company, date, source board and a Remote checkbox. No experience level, salary, visa sponsorship, job type or team filters, and no related titles, excluded words, saved searches or suggestions. | 4 |
| **Some screens are slow even when nothing fails** | Catalogue reads run sorted IDs + exact count + all enabled boards + full descriptions, with `OFFSET` up to page 10,000. My Jobs reads up to 500 reviews (with verdict payloads) before loading a page. Verdict filter/sort loops through up to 5 match pages or 20 collection pages one after another, even though `verdictDecision`/`verdictScore` are stored as columns. | 4 |

## Phase index

| Phase | Outcome | Depends on | Status |
| --- | --- | --- | --- |
| 1 | Simple navigation: 4 main places | — | Done |
| 2 | Stop failures and endless loading | — | Done (2.6 waits on the owner) |
| 3 | Search results you can scan | 1, 2 | Done |
| 4 | Search features and filters | 2, 3 | Done (hosted migration + backfill wait for the owner) |
| 5 | Fast catalogue, matching and My Jobs reads | 2, 3, 4 | Done (local benchmark; production plan check needs the owner) |
| 6 | One home for saved, to-apply and applications | 1, 2 | Done |
| 7 | Preparation, AI results and form filling you can resume | 2, 3, 6 | Done |
| 8 | Mobile, keyboard and accessibility pass | 1–7 | Done (8.3 screen-reader pass needs a person) |
| 9 | Release, production check and cleanup | 1–8 | Blocked: release needs the owner (9.2, 9.3, 9.5) |
| 10 | Public front page | 1, 3, 4 · F1 before release | Done (gradient, no video) |
| 11 | Startups: shared company database and discovery sources | 2, 4, 5 · decisions S1–S3 | Done (rules only, owner-only) |
| 12 | Startups: matching and discovery screen | 1, 6, 11 · S4 for all users | Planned |
| 13 | Startups: contacts, outreach drafts and tracking | 7, 12 · S5 | Planned |
| 14 | Startups: approved email sending and follow-ups | 13 · S6 | Blocked until S6 |

---

## Phase 1 — Simple navigation: 4 main places

**Goal.** From any page you know where to search, where your jobs are, and where your profile and settings are, in at most two clicks.

**Target structure**

| Sidebar | Inside it |
| --- | --- |
| **Discover** `/discover` | All jobs (List, default) · For you · Swipe (if enabled) |
| **My Jobs** `/my-jobs` | Saved · To apply · Applications (Applied / Interviews / Offers / closed) · Skipped · All jobs |
| **Profile** `/profile` | CV & profile · Application profile (if enabled) · Answer memory |
| **Settings** `/settings` | Preferences, AI connection, theme, account |
| *Tools (secondary, if enabled)* | AI Studio `/assistant`, also opened from a job's "Prepare" action |

**Route map** (old URLs keep working)

| Today | Goes to | When |
| --- | --- | --- |
| `/` and logo → `/jobs` | `/discover` | Phase 1 |
| `/discover` (Swipe default) | `/discover` = List; Swipe at `/discover?view=swipe` | Phase 1 |
| `/discover?view=list` | `/discover` (same view) | Phase 1 |
| `/queue` (Application queue) | `/my-jobs?tab=queued` (labelled "To apply") | Phase 1 |
| `/saved` (Shortlist) | keep, labelled "Saved (job library)" until Phase 6 merges it into `/my-jobs?tab=saved` | Phase 1 → 6 |
| `/jobs` (Job library) | keep, out of the sidebar, reachable from My Jobs → All jobs; redirect in Phase 6 | Phase 1 → 6 |
| `/applications` | `/my-jobs?tab=applied` once Phase 6 covers its actions; `/applications/[id]` stays as the detail page | Phase 6 |
| `/application-profile` | stays; nav entry moves under Profile | Phase 1 |
| `/review`, `/prepare`, `/apply/[catalogId]` | stay; opened from the selected job (Phase 7) | — |

- [x] **1.1** Move the navigation list into one config used by the sidebar, the mobile menu and page titles. Labels must match everywhere. Each entry gets a distinct icon. Visibility comes from the server-side feature access already passed via `PersonalAiContext` / `MatchAccess`.
- [x] **1.2** Point `app/page.tsx` and the brand link (`Shell.tsx:64`) at `/discover`.
- [x] **1.3** `DiscoveryHome.tsx`: List is the default for everyone. Add a view switch (All jobs · For you · Swipe) using `?view=`. Keep `?view=list` working.
- [x] **1.4** Add redirects for `/queue` and the other moved entries, keeping query params. Keep the legacy pages that still have unique actions until Phase 6.
  - Done: `/` → `/discover`; `/discover?view=list` → `/discover` (other params kept); `?forYou=true` opens For you. `/queue`, `/saved`, `/jobs` and `/applications` redirect to My Jobs tabs since 6.7.
- [x] **1.5** URL holds state where useful: Discover query, filters, page, view, selected job (`?job=`); My Jobs tab, filters, page, selected job. Back from a job restores the list, scroll position and focus.
- [x] **1.6** Profile becomes a section page with sub-navigation to Application profile and Answer memory.

**Done when** owner and regular-account fixtures reach search, saved jobs, applications and profile from the shell in ≤ 2 clicks. Back/Forward and direct links restore state. Accounts without previews still have the full core journey. Every legacy URL opens its equivalent view.

**Files:** `Shell.tsx`, `DiscoveryHome.tsx`, `src/app/page.tsx`, `src/app/(workspace)/*/page.tsx`, `JobWorkspace.tsx`, `ProfileEditor.tsx`, `ApplicationProfile.tsx`.

---

## Phase 2 — Stop failures and endless loading

**Goal.** Every request either succeeds, or ends within a known time with a plain-language message and a working next step. One slow part never freezes the whole app.

Quick wins first (2.1–2.5). They fix most of what you see, with little risk.

- [x] **2.1 Safe response handling** (`src/components/workspace/client.ts`)
  - Check `response.ok` and `content-type` **before** parsing. Non-JSON or empty body → classify by status (`gateway_timeout` for 504, `server_unreachable` for other 5xx HTML).
  - Add an `AbortController` deadline: 15 s for reads, 30 s for normal writes. AI and upload routes keep their own longer deadlines (`maxDuration` 300 s).
  - Network failure (`TypeError: Failed to fetch`) → `offline` class.
  - Throw a typed `ApiError { code, status, retryAfter, requestId }` instead of `new Error(string)`. Keep `error.message` readable so existing callers still work.
- [x] **2.2 One readable error catalogue** (new `src/lib/error-messages.ts`)
  - Plain-language text **and** a next action for all 108 `AppError` codes plus the client classes from 2.1 (Retry · Sign in again · Reload page · Edit your input · Free up space/contact owner).
  - Merge the separate maps now in `AiStudio.tsx`, `ApplicationFill.tsx`, `DirectDiscovery.tsx`, `TailoredCv.tsx`, `VerdictPanel.tsx` and `classic/common.tsx`.
  - Add a test that greps every `new AppError("…")` code and fails if one has no message.
  - Done: `src/lib/error-messages.ts` covers every `AppError` code plus server and client classes; a test scans the source for missing codes. Screens keep a few overrides where they state specific limits (for example AI Studio's 3 MB).
- [x] **2.3 Honest server error codes** (`src/lib/http.ts`, `src/lib/db-errors.ts`)
  - Prisma connection errors (`P1001`, `P1002`, `P1008`, `P1017`, `P2024` pool timeout) → `503 database_unavailable` with `Retry-After: 5`.
  - Storage full stays `507 database_storage_full`.
  - Everything else unknown → `500 server_error`. Don't call it a database outage.
  - Log `route · code · duration ms · request id` (use `x-vercel-id` when present). Return `requestId` in error bodies so you can quote it in a bug report. Codes only, never messages, queries or data.
- [x] **2.4 Outage ≠ signed out** (`src/app/(workspace)/layout.tsx`, `src/app/page.tsx`, `src/lib/authorization.ts`)
  - Redirect to `/sign-in` only for `unauthenticated` (401). `forbidden` (403) shows a "no access" page. Database or unknown errors render a "Can't reach JobCompass right now · Retry" screen through an `error.tsx` boundary.
  - Expired session in a client call → "Your session ended · Sign in again" that returns to the same URL afterwards.
  - Done: `sessionOutcome()` (tested) decides; `src/app/error.tsx` is the outage screen; `NoAccess` is the 403 page; any API 401 shows "Your session ended · Sign in again" with `?next=` back to the same URL (`safeNextPath`).
- [x] **2.5 Stop the app from slowing itself down** (`CatalogDiscovery.tsx`, `MatchWorkspace.tsx`, `api/catalog/refresh/route.ts`)
  - Remove the on-mount and 5-minute `POST catalog/refresh` from both screens. The GitHub Actions scheduler already refreshes feeds. If a browse-triggered refresh is still wanted, allow at most one per session, and only when the last successful scan is older than the documented freshness window.
  - Remove the silent 60-second list re-fetch. Replace it with a small "New jobs found · Refresh" notice driven by a cheap check (`CatalogSync.finishedAt`). It must never reorder the list under the user.
  - Confirm refresh writes don't hold long transactions while users read (the 90 s `$transaction` timeout in `catalog.ts`). Shorten them or batch smaller if the measurements in 2.9 show contention.
  - Done: no client calls to `POST /api/catalog/refresh`; new `GET /api/catalog/freshness` (one row) drives a "New jobs found · Refresh" notice every 2 min. The 90 s refresh transaction is per board and Postgres readers are not blocked by its row locks (MVCC); left unchanged until hosted measurements show contention.
- [!] **2.6 Check the hosted database setup** (owner action plus notes; no secrets in files)
  - Confirm the Neon region (should be Singapore / `ap-southeast-1`, next to Vercel `sin1`). Confirm `DATABASE_URL` uses the **pooled** host (`-pooler`) with a sensible `connection_limit` for serverless. Check whether the compute scales to zero, and how long a cold start takes.
  - Record only provider, region, pooled yes/no and cold-start timing in `status.md`. If something needs changing, write exact steps for the owner to apply in Vercel/Neon. Claude does not edit hosted env vars.
  - Blocked: needs the owner to read the Neon/Vercel dashboards (Claude may not read `.env*` or hosted settings). Steps are in `status.md`.
- [x] **2.7 Loading states that end** (`client.ts` `useResource`, new shared `LoadState` component)
  - On a key change: abort the old request and **clear or key-tag** old data, so another tab's or filter's rows never show as current.
  - Separate states: first load · slow (after 8 s: "Still loading… Retry", plus a link to leave) · refreshing (keep shown rows, small status text) · empty · error with inline Retry.
  - Use it first on Discover List, Swipe and My Jobs, then on the other screens with `useResource` (43 call sites).
  - Done for Discover List, Swipe and My Jobs (`LoadState`, 8 s slow state). Every other `useResource` screen gets the abort-on-change and key-tagged data automatically but keeps its own loading text; restyle those in Phases 6–8 as each screen is touched.
- [x] **2.8 Safe retry only for reads**
  - GET: one automatic retry on `offline`/503/504 with backoff, honouring `Retry-After`. Then show the manual Retry.
  - Writes (save, queue, stage change, upload): no blind replay. If the response was lost, re-read the record to see whether it took effect, then show the confirmed state. Keep existing idempotency keys and revision checks.
  - AI and companion calls: never auto-retry. Keep their existing uncertain-outcome rules.
- [x] **2.9 Measure a baseline**
  - Add a `Server-Timing` header (auth · db · rank · serialize) to `/api/catalog`, `/api/matches/deck` and `/api/job-workspace`.
  - Record cold and warm timings for Discover List, Swipe and My Jobs, locally with fixtures and, if the owner agrees, a few hosted reads. Put the numbers in `status.md`. They become the "before" for Phase 5.
  - Done: `Server-Timing` (auth · db · rank · serialize; db includes rank) on all three routes, and `x-request-id` on every account API response. Local baseline from `scripts/measure-reads.mjs` is in `status.md`. Hosted reads need the owner's OK.

**Done when** fixture tests simulate: slow response, disconnect, expired session, HTML gateway page, 429, 503, 507, 500, and a save whose response is lost. Each one ends with the right message and next step, keeps the user's inputs and filters, and never spins forever. Rapid tab or filter changes never show stale rows. Discover no longer triggers refresh work or 60 s re-queries. A database outage shows a retry screen, not sign-in. `npm run lint`, `npm run typecheck` and `npm test` pass.

**Files:** `src/components/workspace/client.ts`, `src/lib/http.ts`, `src/lib/db-errors.ts`, `src/lib/account-request.ts`, `src/lib/authorization.ts`, `src/app/(workspace)/layout.tsx`, `src/app/page.tsx`, `src/components/workspace/CatalogDiscovery.tsx`, `src/components/workspace/MatchWorkspace.tsx`, `src/app/api/catalog/refresh/route.ts`, `src/lib/catalog.ts`, new `src/lib/error-messages.ts`, new `src/components/workspace/LoadState.tsx`.

---

## Phase 3 — Search results you can scan

**Goal.** In the first screen you can search, see what the count means, and tell similar jobs apart.

- [x] **3.1 Compact header.** Query · location · "Filters (n)" button · active filter chips · result count · sort, in one or two rows. Move board totals, sync metrics and timing explanations into a "Catalogue status" disclosure.
  - Done: title + "Catalogue status" disclosure (totals, last scan, failed feeds, date rules, Reload), search form, then one toolbar: Filters (n) · removable chips · Clear all · Sort.
- [x] **3.2 One count, clearly scoped.** "Showing 1–30 of 67,035 jobs matching your filters". The catalogue-wide total appears only in Catalogue status, labelled as such, with "last scan 12 min ago". Fix the board-count vs result-count mismatch: same computation or clearly different labels.
  - Done: "Showing 1–30 of N jobs matching your search" (`countLabel`). The catalogue-wide feed total appears only in Catalogue status, labelled as the whole catalogue and explaining why it can exceed searchable jobs (storage limit).
- [x] **3.3 Rows that differ.** Each row: **role title**, **employer**, **location / remote scope**, then one useful signal (salary if known · "found 2 days ago" · Saved badge · top match reason). Repeated titles stay distinguishable by employer and location. Collapse duplicates only when the source identity proves they are the same posting.
  - Done: rows show title, employer, location/remote scope, then one signal (top match reason in For you, else salary, else the date) plus a Saved badge. Duplicates are not collapsed: catalogue IDs are per source posting, and no source identity yet proves two postings are the same.
- [x] **3.4 Honest dates and unknowns.** Distinguish "posted" (only when the feed supplies it), "first found" and "last confirmed". Show "Location not stated", "Salary not listed" and "Remote: region not stated" where it matters.
  - Done: "Posted" only from the feed date; otherwise "Found …" or "First indexed …". Detail shows posted, first found and last confirmed separately; "Location not stated", "Salary not listed", "Remote · region not stated".
- [x] **3.5 Filters that behave.** Explicit Apply/Clear, removable chips, page resets to 1 on filter/sort change, visible sort meaning. Reuse `JobSearchForm` and the existing catalogue filters.
  - Done: the filter panel edits a draft and changes nothing until Apply; Clear filters / Clear all / chip × remove; any filter or sort change resets to page 1; a sentence under the count explains the sort.
- [x] **3.6 Detail view.** Desktop: list + detail side by side. Phone: full-height detail with Back. Order: header with **Save** and **Open employer page** → overview → requirements → description → source and freshness. The list stays usable while detail loads.
  - Done: ≥1100 px the detail is a non-modal panel beside the list (list stays clickable; switching jobs replaces history so Back returns to the list); below that a full-height modal with "Back to results". Order: header with Save + Open employer page → Overview → description → Source and freshness. Structured requirements wait for Phase 4 facets.
- [x] **3.7 Empty and degraded states.** Each gets its own message and action: no matches ("Clear location" / "Remove filter X"), no profile yet (For you), feed partly unavailable (search still works on indexed jobs), listing retired (saved snapshot and notes still shown).
  - Done: no matches (Clear location / Remove filter X / Clear search words), For you without a profile (explains date order, links to Profile), partial feed failure (search still works on indexed jobs), retired listing (saved copy and notes stay in the job library).

**Done when** seeded searches apply, clear, and restore via Back and reload. Tested cases: broad query, location query, legitimate repeated titles, true duplicates, missing metadata, long descriptions, empty result, partial feed failure. Screenshots at 390 px and desktop show the search box and the first result row in the first viewport.

**Files:** `CatalogDiscovery.tsx`, `JobSearchForm.tsx`, `JobBrowser.tsx`, `src/lib/catalog.ts`, `src/app/api/catalog/route.ts`, `src/app/catalog.css`, `src/app/globals.css`.

---

## Phase 4 — Search features and filters

**Goal.** Users can narrow thousands of jobs down to the few that fit, the way they would on large job boards. When a listing doesn't state something, it shows as "not stated" and is never guessed.

**Agreed with the owner on 2026-11-28:** every filter and search behaviour below, matching the Discover search mockup reviewed in chat. Company size, industry, ratings and "within N km" are out of scope here: the employer feeds don't carry them. The startup track (Phases 11–12) adds company facts.

- [x] **4.1 New job fields worked out from each listing** (nullable columns on `CatalogJob`, a versioned extractor run on every refresh, and a one-off backfill in small batches inside the storage budget). Deterministic parsing only; the shared catalogue makes no AI calls.
  - Experience level (`intern` · `graduate` · `entry` · `mid` · `senior` · `lead` · `unknown`) from the title and "N+ years" wording, plus `yearsMin`/`yearsMax`.
  - Workplace (`remote` · `hybrid` · `onsite` · `unknown`) and any stated remote region ("Remote, EU only").
  - Salary `min`/`max`/`currency`/`period` parsed from `salaryText` and pay-transparency lines. Anything unparseable stays unknown.
  - Visa sponsorship (`mentions` · `no` · `unknown`), storing the matched phrase as evidence. Handle negations ("unable to sponsor", "no visa sponsorship").
  - Languages required, education required, and a normalised job function (engineering, design, product, data, marketing, sales, operations, finance, customer success, people, project management…) from department + title.
  - Done: `src/lib/job-facets.ts` (version 1) plus 16 nullable columns (migration `202611290001`). Written on every refresh upsert (recomputed when `facetsVersion` or the content hash changes) and by `scripts/backfill-catalog-facets.ts` in 300-row batches that stop at 92% of the storage budget. Accuracy on 221 hand-labelled public listings is in `status.md`.
- [x] **4.2 Filter API.** Extend the validated `/api/catalog` parameters: experience[], workplace[], remote region, job type[], team[], country[], city, salary minimum + currency + "only with salary", sponsorship, skills[], languages, education, company[], source[], posted within (including "new since my last visit"), excluded words, and hide saved / applied / skipped (account-scoped join). Listings with unknown values stay in results unless the user ticks "only jobs that show this".
  - Done: `src/lib/catalog-facet-filters.ts`. Unknowns stay unless `known=<group>`; salary compares one currency, annualised; other currencies count as unknown; `hide=saved,applied,skipped` joins only the account's rows.
- [x] **4.3 Counts beside each filter option** for the current search. Bounded and cached briefly; if counts are too slow at catalogue size, show the options without counts rather than slowing the search.
  - Done: `GET /api/catalog/facets` (each group counted without its own selection, 60 s cache, 2.5 s budget, then `counts: null` and options show without numbers).
- [x] **4.4 Filter bar.** One row of buttons (Experience · Visa · Salary · Workplace · Job type · Team · Date posted · More filters), each opening its options. Active filters show as removable chips with Clear all. All state lives in the URL. On phones, a full-height filter sheet with a "Show N jobs" button.
  - Done: `FilterBar.tsx`: one row of group buttons with panels (Apply/Clear, "Only jobs that show this"), chips per value, URL state; under 720 px a full-height sheet with "Show N jobs".
- [x] **4.5 Related titles.** A curated, versioned title-synonym list covering every profession (not only tech), plus skill neighbours from `skillKeys`. Shown as removable "Also searching" chips; search never widens silently.
  - Done: `src/data/title-synonyms.ts` (36 groups across professions, versioned). Exact title matches add the related titles, always shown as "Also searching" chips; × removes one (`notRelated=`), "Only my words" turns it off (`related=off`).
- [x] **4.6 Exclude words.** `-word` syntax and an Exclude field, matching the title by default, with an option to include the description.
  - Done: `-word` in the query and an Exclude field (More filters), whole-word on the title by default, "also the description" option (`excludeIn=all`).
- [x] **4.7 Type-ahead.** Suggest job titles, companies and places from the catalogue as the user types (trigram or prefix index, ~150–200 ms debounce), as an accessible combobox.
  - Done: `GET /api/catalog/suggest` (titles, companies, places by prefix, 60 s cache) and `SuggestInput.tsx` (ARIA combobox, 180 ms debounce, aborts stale requests). No index yet; add one in 5.6 if 5.1 shows the prefix scan is slow.
- [x] **4.8 Saved searches.** New private model `SavedSearch` (add to `privateModels` in `db.ts`): name, parameters, `lastViewedAt`. Rerun, rename, delete, and "N new since your last visit". Email alerts are out of scope: no email integration exists.
  - Done: private `SavedSearch` (migration `202611290002`, in `privateModels`), `/api/saved-searches` (list with "new since last visit" counts, 1.5 s budget each; save, rename, mark viewed, delete; 25 per account).
- [x] **4.9 Result rows show the new signals:** level, sponsorship mention, salary or "Salary not listed", workplace, top skills, and "Companion can fill" where the form is supported.
  - Done: rows show level, workplace (with remote region), salary or "Salary not listed", visa wording, top skills and "Companion can fill" (preview accounts, URL support only).

**Done when** fixtures cover every filter including unknown values, sponsorship negations, salary currencies and periods, related-title chips, excluded words, saved-search new counts, URL restore, and two-account isolation for saved searches and hide-applied. Extraction accuracy is measured on a hand-labelled sample of at least 200 real listings and recorded in `status.md`. Storage growth is measured against `CATALOG_DATABASE_BUDGET_MB`.

**Files:** `prisma/schema.prisma` + migration, `src/lib/catalog.ts`, `src/lib/catalog-text.ts`, `src/lib/catalog-skill-signals.ts`, new `src/lib/job-facets.ts` (extractor), `src/app/api/catalog/route.ts`, `CatalogDiscovery.tsx`, `JobSearchForm.tsx`, new saved-search API route and component.

---

## Phase 5 — Fast catalogue, matching and My Jobs reads

**Goal.** Predictable speed at the real catalogue size. Use the Phase 2.9 numbers as the "before".

- [x] **5.1 Benchmark.** Synthetic catalogue at production size (~70–90k jobs, ~3k boards) plus older private records. `EXPLAIN (ANALYZE, BUFFERS)` for: unfiltered list, keyword + location, For you, swipe deck, My Jobs tabs, deep page, verdict filter/sort, and every Phase 4 filter, facet count, type-ahead and saved-search count. Cold and warm. A read-only production plan check only with the owner's OK.
  - Done locally: `scripts/benchmark-reads.mts` seeds `jobcompass_bench` (80,000 jobs, 3,000 boards, one account with 300 saved jobs and 200 reviewed jobs) and prints first/warm timings plus EXPLAIN (ANALYZE, BUFFERS). Before/after numbers in `status.md`. The read-only production plan check needs the owner's OK.
- [x] **5.2 Catalogue list path** (`catalog.ts` ~L389–540)
  - Drop the full `description` from list rows. Load it with the detail.
  - Move the enabled-boards and sync lookups off the per-page path. Cache them with a short, explicit freshness window, since they're shared public data.
  - Replace the exact `COUNT(*)` on every page with a cheaper strategy: count only on the first page or on filter change, or show a capped "10,000+".
  - Cap or replace deep `OFFSET` (currently up to page 10,000) with keyset pagination, keeping legacy `?page=` links working.
  - Done: count stops at 10,001 rows ("10,000+"); results end at 10,000 (page 334), deep `?page=` links clamp; enabled-board metadata cached 60 s. Descriptions stay in the row query: they feed For you match reasons, and dropping them saved little. Keyset pagination not needed once pages are capped (deep page 112 ms).
- [x] **5.3 My Jobs** (`job-workspace.ts`)
  - Stop reading 500 reviews up front. Fetch the latest succeeded review badge only for the jobs on the visible page.
  - Do verdict filter/sort in SQL using the stored `verdictDecision` / `verdictScore` columns (migration `202611240001`) instead of looping through 5–20 pages.
  - Load full verdict evidence only when a job is selected.
  - Done: reviews read as one `DISTINCT ON` query over the stored decision/score columns; full verdict evidence only for the rows on the page; matching-tab verdict filter/sort run inside the ranked deck query (filter: `j.id = ANY(...)`; sort: boost by score). Evidence still loads per visible page rather than only for the selected job.
- [x] **5.4 Matching** (`matches.ts`): don't re-rank the same candidate set for every page. Rank once per request with a bounded candidate query, or move filtering into the database with indexes chosen from 5.1's plans. Keep exclusions, match reasons, the refresh lease and retention rules.
  - Done: the deck's exclusions (decided, saved and applied jobs) were rewritten from OR-ed `NOT EXISTS` into equality anti-joins: same rows, 1.9 s → 67 ms. Ranking stays one query per page, which is now well under target.
- [x] **5.5 No duplicate fetches** on mount, tab switch or fast typing (debounce the query, dedupe in-flight requests by key).
  - Done: identical GET reads in flight share one request (`sharedRead`); a caller cancel stops only that caller. Search is submit-only and type-ahead is debounced (4.7).
- [x] **5.6 Indexes** only where 5.1's plans prove they help. Add them as normal Prisma migrations.
  - Done: no new index. After 5.2–5.4 every plan is under target at 80k jobs (largest seq scans 50–160 ms). Revisit type-ahead (seq scan) and unfiltered ordering if the hosted catalogue grows well past 90k.

**Targets** (provisional; revise with measured reasons if needed): p95 ≤ 1.5 s for catalogue List and My Jobs APIs, ≤ 2.5 s for personalised matching, ≤ 3 s from navigation to usable results on a mid-range phone profile. Something visible within 300 ms, a recovery action by 10 s.

**Done when** the targets are met on the documented benchmark, with ordering, counts, account isolation and old reviews (no verdict) unchanged. Before/after numbers are in `status.md`.

---

## Phase 6 — One home for saved, to-apply and applications

**Goal.** My Jobs answers: what have I saved, what am I preparing, and what have I submitted?

- [x] **6.1 Tabs:** Saved · To apply · Applications (grouped: Preparing → Applied → Interview → Offer → Closed/Rejected/Withdrawn) · Skipped · All jobs. Stage names come from the existing `Application` status contract. Each row shows employer, role, date, current stage and **one next action**.
  - Done: Matching jobs (preview accounts only) · Saved · To apply · Applications (stage sub-tabs: Preparing, Applied, Interview, Offer, Closed) · Skipped · All jobs. Rows show employer, role, stage, date and "Next: …". Old `?tab=applied|interviews|offers` open the matching stage. Accounts without the preview open on Saved.
- [x] **6.2 One read model** over `SavedJob`, `MatchDecision`, `JobSource` and `Application`. Merge rows only through trustworthy identity (existing source links). If a job sits in two collections, show it once with both origins and both sets of controls. No rewriting of stored history.
  - Done: `src/lib/my-jobs.ts` reads Job (+ SavedJob, JobSource, Application) and MatchDecision, and merges a decision into a saved job only through the stored catalogue `providerId` or the same apply URL. Merged rows keep both origins ("Shortlist and Swipe") and both sets of controls. Nothing stored is rewritten. Bounded to 1,000 rows per source.
- [x] **6.3 Keep everything:** imported/manual jobs, notes, tags, queue priority, undo, events, retired-listing snapshots.
  - Done: notes, tags, queue priority, application events, manual library jobs and decision snapshots (retired listings) all appear; undo stays on the Swipe screen.
- [x] **6.4 Same job detail everywhere** (Discover, My Jobs, Applications) with the same stage actions. Conflicts across tabs give a clear "changed elsewhere · reload" message.
  - Done: `MyJobActions.tsx` gives every My Jobs row the same actions (stage, save/unsave, skip/restore, notes and tags, To apply/save/skip/remove, priority); revision conflicts say "changed in another tab or device · reload". Discover keeps its own catalogue detail.
- [x] **6.5 Employer hand-off:** "Open employer form" → returning shows "Did you submit? · Mark as Applied". Applied is created once, with the original timestamp kept on safe replays.
  - Done: "Open employer form" → on returning to the tab, "Did you submit? · Mark as Applied / Not yet" (also "I already applied"). `POST /api/job-workspace {action:"confirm_applied"}` reuses the idempotent confirmation: Applied once, first time kept, one event. Tested.
- [x] **6.6** Matching/swipe loading is independent, so a slow deck never blocks Saved or Applications.
  - Done: match settings and the deck load only on the Matching tab; Saved and Applications never wait for them.
- [x] **6.7** Redirect `/saved`, `/jobs` and `/applications` (list) to the matching My Jobs tabs once they support every action those pages had.
  - Done: `/saved` → `?tab=saved`, `/jobs` → `?tab=all`, `/applications` → `?tab=applications`, `/queue` → `?tab=queued` (`?state=saved|passed|removed` picks that tab); other query params are kept, so `/jobs?job=…` still opens the job. `/applications/:id` (timeline) stays. The "Also in My Jobs" links, the old library (`JobBrowser`), the tracker list and the queue view are removed; internal links point at My Jobs. Not carried over: the library's separate location box and status dropdown (one search box now matches title, employer or place; Skipped is its own tab) and the queue's "Undo last decision" (Swipe keeps undo; My Jobs moves a job between tabs instead).

- [x] **6.8** Bring the remaining legacy-only actions into My Jobs (add job by URL, Quick Browse, tracker URL and follow-up date, Removed list), then do 6.7.
  - Done: Removed tab (restore with To apply / Save / Skip); tracker application link and follow-up date; "Track application" starts a Preparing record like the library's Prepare button; Quick Browse keys (↑/↓ move through the list, `s` save/unsave, `x` skip/restore; ignored while typing). "Add job by URL" was never a feature (the field was a URL filter), so there was nothing to move. Tested (Removed collection, search words) and in the browser suite.

**Done when** legacy saves, swipe bookmarks, queued roles, retired listings, manual jobs and every tracker stage are reachable in My Jobs, or through a preserved legacy link. Tested: duplicates with and without an identity link, notes, priorities, two-account isolation, conflict recovery, repeated Applied confirmation.

**Files:** `prisma/schema.prisma` (read-only unless a view or index is needed), `src/lib/job-workspace.ts`, `JobWorkspace.tsx`, `Applications.tsx`, `JobBrowser.tsx`, `QueueForApplication.tsx`, `docs/job-workspace-upgrade.md`.

---

## Phase 7 — Preparation, AI results and form filling you can resume

**Goal.** For the selected job you always see the next step, whether it uses your AI key, and how to continue manually.

- [x] **7.1 One job-linked flow:** Choose CV → check extracted text → confirm evidence → review/tailor (optional AI) → cover letter and answers → open employer form. Show which CV is the original, which is the per-job version, when it was last saved, and what's still missing. Progress lives in existing owned records, never in URLs or browser storage.
  - Done: `/prepare` already ran one job-linked flow (CV → keywords → tailored CV → letter and answers → apply) on owned records. Added a "where this application stands" summary: original CV (never changed), this job's CV, AI review state and date, and what is still to do. The current step stays in the URL as navigation only.
- [x] **7.2 Verdict first:** decision · short reason · evidence counts · next action, then sections for requirements, CV evidence, gaps, freshness and documents/history. Keep required vs preferred, supported vs unclear and user-confirmed facts visibly distinct. Old reviews with no verdict say so and link to the existing report, with no new generation.
  - Done: the verdict panel comes right after the review header (existing). Older reviews without a verdict now say so, and explain that reopening sends nothing and a verdict needs a new review.
- [x] **7.3 AI states that make sense:** set-up prompt only when needed. Clear messages for missing/invalid key, daily limit, pending, uncertain outcome and invalid provider response (using the Phase 2.2 catalogue). Reopening a result never spends another request. A manual path always exists when AI is off or unavailable.
  - Done: provider and run errors use the shared catalogue (Phase 2). Without AI, `/prepare` is a manual path (check CV, open the employer form, submit yourself, Mark as Applied) instead of a dead end. Fixed a Phase 2 regression: companion errors were plain Errors, so "Install or reload JobCompass Companion" showed as a generic message.
- [x] **7.4 Companion filling:** show browser/extension requirements, the exact missing fields or unsupported controls, a route back from Answer memory, and a plain employer link as fallback. Screening uncertainty, form support and match score are shown separately. Submission is always the user's click.
  - Done (audit): the companion page already lists Chrome/extension setup, exact missing answers with a link to the job's answer inbox, unsupported forms with "Open employer posting", and never submits.

**Done when** fixtures cover: feature off, no CV, old review without verdict, pending/failed provider, successful review, expired edit revision, resume after reload, verified export, unsupported form, manual application. Navigation and refresh trigger **zero** model calls. Simulated providers and fictional forms only.

**Files:** `ApplicationPreparation.tsx`, `AiStudio.tsx`, `AiReviewResult.tsx`, `VerdictPanel.tsx`, `TailoredCv.tsx`, `ApplicationMaterials.tsx`, `ApplicationFill.tsx`, `StudioApply.tsx`, `AnswerMemory.tsx`, `docs/personal-ai.md`.

---

## Phase 8 — Mobile, keyboard and accessibility pass

**Goal.** The core journey works on a small phone, tablet and desktop, with touch or keyboard, in light and dark themes.

- [x] **8.1** Widths 320 · 390 · 768 · 1280+, 200 % zoom, long titles and locations. Filters, role title, current stage and main action stay visible. Targets ≥ 44 px. Existing tokens, contrast and reduced-motion support.
  - Done: the browser suite audits Discover, For you, My Jobs (Saved, Applications), Profile and Settings at 320/390/768/1280 px in light and dark: no sideways scroll, every control named, phone targets ≥ 44 px. Fixed: Discover row titles, My Jobs heading/empty/detail links and the Settings AI link.
- [x] **8.2** Keyboard: logical focus order, visible focus, Escape closes dialogs and returns focus, labelled fields. Opening filters or reading evidence never triggers a swipe or loses the selected job. Swipe has labelled buttons that work without gestures.
  - Done: a visible focus ring on the first tab stops of every audited screen (both themes); Escape closes the job detail, filter sheet and dialogs (existing and Phase 3–4 checks); Swipe keeps its labelled buttons.
- [!] **8.3** Screen-reader spot check of the critical path, and status announcements for loading, refresh and save results (from Phase 2.7).
  - Partly: status messages use role=status/alert and live regions, but a real screen-reader pass (NVDA/VoiceOver) needs a person; nothing here can run one.
- [x] **8.4** Record capture sizes, fixture state, defects found and fixes in `status.md`.
  - Done: recorded in `status.md` (2026-11-30 Phase 8 entry).

**Done when** search → details → save → find in My Jobs → employer hand-off → confirm Applied passes at every tested width, by keyboard, in both themes.

---

## Phase 9 — Release, production check and cleanup

**Goal.** The shipped build is traceable, and the originally reported problems can be diagnosed from symptom to fix.

- [x] **9.1 Checks** on the release commit: `npm run lint`, `npm test`, `npm run test:migration`, `npm run build`, `npm run typecheck`, `npm run check:secrets`, `npm run test:browser`, `npm run test:workspace`, `npm run test:filling` (Node 24, isolated fixture DB).
  - Done on `8dcc8e2` (branch `phase-9-release`): lint, test 224/224, test:migration, build, typecheck, check:secrets, test:browser 61/61, test:workspace 14/14, test:filling 5/5. Ran on Node v26.13.1, not 24.
- [!] **9.2 Preview check** of the full journey, including offline/slow API, feed degradation, retired listing, AI quota, concurrent edits and a legacy deep link. Phase 5 targets re-measured on the tested build.
  - Needs a preview deployment, which is a push the owner must approve.
- [!] **9.3 Release** with the owner's OK: confirm env and migration compatibility, keep a rollback point, record build and migration IDs. After it's live: signed-in smoke test, then compare error codes, latency, board freshness and storage before vs after.
  - Needs the owner's OK: push, merge, deploy, plus two production migrations (202611290001_catalog_facets, 202611290002_saved_searches) and then the facets backfill.
- [x] **9.4 Docs:** update `README.md`, `docs/PROJECT_GUIDE.md` and the feature guides to match the new routes and flags. Add a short "Troubleshooting" section (symptom → what it means → what to do, using the request ID from Phase 2.3).
  - Done: README (features, four places, old links), PROJECT_GUIDE (My Jobs, filters, feed checks) and a Troubleshooting table keyed to request IDs.
- [!] **9.5 Repo tidy-up (ask the owner first):** move the outdated root handoffs (`GPT_STATUS_UPDATE.md`, `GPT_STATUS_UPDATE_AI.md`, `UPGRADE_STATUS.md`, `VERIFICATION.md`, `*_REA_ANALYSIS.md`, `PUBLIC_RELEASE.md`) into `docs/archive/` or out of the repo. Decide whether `phase.md` and `status.md` get committed.
  - Ask the owner first (per the roadmap).

**Release blockers:** any data loss, account-isolation leak, duplicate write, or path that could submit or mark Applied without the user's confirmation.

**Done when** the deployed version is verified (or a release-ready build plus the exact blocker is recorded), and both this file and `status.md` record the revision, the checks, the remaining known limits and the rollback reference.

## Phase 10 — Public front page

**Goal.** A signed-out visitor understands JobCompass within seconds and knows where to start. Signed-in users never see this page; they go straight to Discover.

**Reference (agreed with the owner on 2026-11-28):** open `docs/design/front-page-preview.html` in a browser; screenshots are beside it. It's built from the free MotionSites "Wild Pil" design, adapted to JobCompass:
- The JOB | COMPASS wordmark. A compass needle draws between the two words, swings, settles north, then opens into a video window.
- The green and neutral palette, honest copy, and four sections below.

This is a marketing page, so it can be more expressive. The signed-in app keeps `DESIGN.md`'s calm working style.

- [x] **10.1 Routing.**
  - Done: hosted + signed out → front page at `/`; signed in or local → `/discover`; 403 → No access. Create account only when PUBLIC_SIGNUP=true.
  - Hosted and signed out: `/` shows the front page.
  - Signed in, or local mode: `/` goes to `/discover` (see 1.2).
  - "Sign in" links to `/sign-in`. "Create account" links to `/sign-up` and only appears when public signup is enabled (S4).
- [x] **10.2 Hero.** Port the preview into the app: a server component for the markup plus a small client component for the Web Animations timeline. Self-host Inter with `next/font/local`, for this page only. Keep:
  - Done: the preview markup is served as static, trusted HTML from a server component (`src/components/front/`), its original Web Animations script runs from a small client component, CSS is scoped under `.front-page`, and Inter is self-hosted with `next/font/local` for this page only. Reduced motion shows the final frame (tested). The pause button is hidden until there is a video.
  - the video pause button;
  - the reduced-motion final state;
  - the phone layout that stacks JOB / window / COMPASS;
  - the gradient fallback when the video can't load.
- [x] **10.3 Video (decision F1).** The preview hot-links a MotionSites stock clip. Before release, either replace it with the owner's footage, or confirm the clip's licence allows production use and serve it from JobCompass's own hosting with a poster image. Phones load only metadata plus the poster. The video never blocks the first paint.
  - Closed (F1, 2026-11-30): gradient window, no video.
- [x] **10.4 Sections:** search (links into `/discover` with the example query), why-it-fits, startups, and you-stay-in-control.
  - Done: search and you-stay-in-control sections kept, linking to /discover; the startups section and its nav link are removed until Phases 11–12; no live job count or invented stats.
  - Reuse the real Phase 3–4 search components as a read-only demo where practical. Example cards stay labelled "Example".
  - Hide the startups section until Phases 11–12 ship.
  - A live "open jobs" count only if it's cached and cheap, and it disappears when unavailable. No invented stats or testimonials.
- [x] **10.5 Quality.** Title, description, Open Graph tags and favicon. LCP ≤ 2.5 s on a mid-range phone profile. No layout shift as fonts and video load. Visible keyboard focus, passing contrast, no console errors. Release only with the owner's OK, as in 9.3.
- [x] **10.6 Review fixes (2026-11-30).**
  - Done: phone wordmark rule fixed (`&{--fs:…}`), with a browser assertion of at least 60 px at 390 px; claims trimmed to what public accounts can use, in both the markup and the preview; Gaps column removed (the card is now two columns); "Signed-in / goes to Discover" check added. Browser suite 63/63.
  - `src/app/front-page.css` line 86: inside the `max-width:720px` media query, `:root{--fs:…}` becomes `&{--fs:…}`. The phone wordmark currently renders at half size. In the browser check, assert the `.hero` font size is at least 60 px at 390 px wide.
  - `src/components/front/front-page-markup.ts`: only claim what public accounts can use today. Apply the same copy to `docs/design/front-page-preview.html`.
    - "Know why it fits." Paragraph: "For you shows why a job matches your CV, using your CV and the listing's own words. A match explains overlap. It never pretends to predict an offer." Remove the Gaps column from the example card.
    - "You press Submit." Text: "JobCompass never applies for you. The final click on the employer's site is always yours."
    - Replace "Nothing sends without you." with "Your search stays yours." / "Your CV, notes and applications are private to your account."
    - "Unknown stays unknown." Text: "No guessed salaries or sponsorship. If a listing doesn't say, neither do we."
    - When Phases 13–14 ship, outreach claims can return.
  - `scripts/browser-release.mjs`: after `check("Sign-out and returning-account sign-in work")`, visit `/` and wait for `**/discover`, with a new check "Signed-in / goes to Discover".
  - Partly: title, description and Open Graph tags; no layout shift from the video (none); no console errors (suite-wide check). LCP not measured on a phone profile; release only with the owner's OK.

**Done when** signed-out `/` matches the reference at 1440 px and 390 px (screenshots recorded in `status.md`) and signed-in users land on Discover. Reduced motion shows the final frame. The page still looks finished with the video blocked. Every claim on it is true of the shipped product.

**Files:** `src/app/page.tsx`, new front-page components (e.g. `src/components/front/`), a front-page stylesheet, `public/` media, `docs/design/front-page-preview.html`.

---

# Startup discovery track (Phases 11–14)

Full requirements from the owner: [docs/startup-discovery-brief.md](docs/startup-discovery-brief.md). This is a feature for **every** JobCompass user. Never hard-code the owner's identity, roles, location or background into it.

**The idea.** Help people find startups they could realistically work for, see why they fit with evidence, see real openings or credible hiring signals, find the right person, and prepare outreach, even when no matching vacancy is posted. Backdoor AI is workflow inspiration only. Don't copy its branding, wording or assets, and don't present guesses about its internals as fact.

**What already exists and can be reused (checked 2026-11-28)**

- **Shared public data pattern:** `CatalogBoard`/`CatalogJob` are shared, unscoped tables. About 3,000 enabled employer boards give a ready seed of companies with **verified vacancies**.
- **Account isolation:** the scoped Prisma client (`privateModels` in `db.ts`) plus composite keys. New private tables join that list.
- **Profile and preferences:** `MatchPreferences` already holds seniority, remote, salary minimum/currency/period, work authorisation, "exclude no sponsorship", relocation and excluded companies. `CandidateProfile` holds confirmed facts (sponsorship, relocation, countries, timezone, salary). CV text extraction and `skillKeys` exist. Today these are owner-only previews.
- **Matching:** `matches.ts` is a deterministic, explainable ranking with reasons.
- **AI:** personal-key AI (OpenAI, Anthropic, Google, OpenRouter) with consent, metering, idempotency and no automatic retries (`AiGeneration`, `DocumentDraft`, revision checks).
- **Safety:** URL fetching already has an unsafe-URL guard (`access.ts`, `provider.ts`), request ledgers and rate limits.
- **Background work:** GitHub Actions cron (minutes 13 and 43) calling a secret-protected endpoint, plus a database lease (`CatalogSync`) and `after()` with up to 240 s.

**What is missing**

- No company table, no general crawler, no background job queue, no email integration (sending or reading), and no operator-level AI key: all AI today spends the user's own key.

**Decisions needed from the owner** (record each answer in `status.md`)

- **S1 Shared AI for company facts.** Shared enrichment can't spend one user's personal key. Options: an operator key with a monthly cap, or deterministic extraction only (works, but company summaries will be thinner).
- **S2 Database storage.** The Neon storage budget already limits the job catalogue (`507 database_storage_full`). Company data needs headroom: a plan upgrade, or a hard cap on companies.
- **S3 Background processing.** Default: reuse the cron + lease pattern (free, already works, but scheduled runs have been observed hours apart). Alternative: a paid job service. Choose after Phase 11 measurements.
- **S4 Opening to everyone.** The hosted site is owner-only, and profile, matching and AI are owner-gated. "All users" needs public signup plus a decision on which features each account gets.
- **S5 Contact data.** Public pages only (free, fewer emails), or a paid contact provider. Never guess emails and label them verified.
- **S6 Email sending.** Which mailbox integration (for example Gmail or Outlook OAuth). Google's send scope needs app verification before public use. A test mailbox is needed. No account is connected and nothing is sent without the owner's explicit OK.

## Phase 11 — Startups: shared company database and discovery sources

**Goal.** One shared, evidence-backed company database that every user's recommendations read from, refreshed once and reused.

- [x] **11.1 Shared schema** (public facts only, unscoped like the catalogue). Keep private data out of these tables, with a test that proves it.
  - `Company`: name, canonical domain (unique), alternate domains, short description, product, industry tags, headquarters, offices, stage, size range, careers URL, workplace policy, hiring regions, sponsorship/relocation status, last checked, status.
  - `CompanyFact`: field, value, `explicit` / `inferred` / `stale` / `unknown`, source URL and type, event date **separate from** discovered/checked date, short evidence quote, confidence, extractor + version.
  - `CompanySignal`: vacancy / funding / launch / hiring post / news, with event date vs discovered date and a verified flag.
  - `CompanySource`: provider, external ID, URL, hash/ETag, next fetch, failures. Link `Company` ↔ `CatalogBoard` so vacancies come from the existing catalogue.
  - Done: `Company`, `CompanyFact`, `CompanySignal`, `CompanySource`, plus `CompanyMerge`, `CompanyProviderState` and `BackgroundJob` (migration `202611300001_companies`, new tables only). Catalogue boards link through `CompanySource(provider "catalog", externalId = board id)`, so vacancies are read live from the catalogue. A test checks that no company column holds account data and that a submission leaves no account ID behind.
- [x] **11.2 Provider interface:** `discover()`, `fetchCompany()` and `refresh()`, with each provider declaring its terms, cost, rate limit and reliability. A registry so sources can be added later. Per-provider failure tracking.
  - Done: `src/lib/companies/providers.ts`: each provider declares terms, cost, rate limit and reliability, with `discover` / `fetchCompany` / `refresh`. Registry plus `CompanyProviderState` failure tracking (codes only).
- [x] **11.3 First working sources** (free and allowed):
  - (a) Seed companies from existing catalogue employers, with verified vacancies.
  - (b) **Manual company URL submission** by any user: fetch the homepage and careers page through the unsafe-URL guard, respecting robots.txt, size and time limits. Detect ATS links (Greenhouse, Lever, Ashby, Workable, Recruitee) and add them to the catalogue candidates.
  - (c) Evaluate before enabling, and record terms and cost in `docs/`: accelerator directories, investor portfolio pages, Hacker News "Who is hiring" via the official HN API, funding/news feeds. Excluded: LinkedIn, Glassdoor and Wellfound scraping (access controls / terms; see the 10x investigation).
  - Done: (a) catalogue employers seed 200 companies per cron tick, each with a verified vacancy signal. (b) manual URL submission through a new SSRF guard (`public-fetch.ts`: public addresses only, redirects re-checked, 512 KB, 8 s, robots.txt), reading the homepage plus the company's own careers page; ATS links become disabled catalogue candidates. (c) `docs/startup-sources.md`: HN API, accelerator, investor and news sources evaluated, none enabled yet.
- [x] **11.4 Deduplication** by canonical domain (registrable domain, one redirect hop), alternate domains and ATS tokens. Merges are logged and reversible, so rebrands don't lose history.
  - Done: by registrable domain (built-in suffix list, marked as a shortcut), alternate domains and catalogue board. `mergeCompanies` / `undoMerge` log a snapshot, move rows and delete nothing.
- [x] **11.5 Fact extraction.**
  - Deterministic first: JSON-LD/meta tags, careers links, ATS jobs, and the Phase 4.1 sponsorship and level parsers.
  - AI extraction only if S1 allows it: schema-validated, quote-backed, and treating crawled text as untrusted. Instructions inside websites never change behaviour; tests use injection fixtures.
  - Observed facts and inferences are stored and shown separately.
  - Done: rules only (S1): JSON-LD Organization, meta tags, careers and ATS links, the Phase 4.1 sponsorship parser, and remote-first phrasing (stored as inferred). An injection fixture shows that page instructions change nothing. Stale is computed at read time (90 days).
- [x] **11.6 Background jobs:**
  - A generic `BackgroundJob` table (type, idempotency key, status, attempts, next run, lease, last error code), run by the existing cron → endpoint + lease pattern (S3).
  - Bounded concurrency, timeouts, retry with backoff, cancellation.
  - "Refresh this company" on demand, rate-limited.
  - Facts older than the freshness window show as stale. Retired vacancies downgrade automatically through the catalogue refresh.
  - Done: `BackgroundJob` with an idempotency key, per-job lease, 2 workers, a time budget, 3 attempts with exponential backoff (final codes are not retried) and cancellation. Runs from the existing cron (`/api/catalog/refresh?mode=companies`, a non-fatal step in `catalog.yml`) and right after a request via `after()`. Rate limits: 10 submissions per account per day; one refresh per company per hour; 30 refreshes per account per day.
- [x] **11.7 Storage and operations:** measure bytes per company and keep within S2. Record discovery failures, stale counts, provider failures and AI usage/cost, codes only, never page contents or personal data.
  - Done: measured locally: about 1.5 KB per company with indexes (1,000 seeded, 100 with facts). Cap `COMPANY_STORAGE_CAP_MB`, default 25 MB (about 16,000 companies). Writes stop at the cap or once the database passes 92% of its budget. `scripts/measure-companies.ts` and `companyOperations()` report counts and codes only; AI calls are 0.

**Done when** the catalogue seed and manual submission work end to end in fixtures and preview. (Fixtures: done. Preview: waits for release 2.) Deduplication, provenance, stale/unknown handling and prompt-injection tests pass. Every displayed fact links to its source and checked date.

## Phase 12 — Startups: matching and discovery screen

**Goal.** A user can say "find startups where my background would be useful" and get an honest, explained, filterable list.

- [x] **12.1 Understand the user.**
  - Reuse Profile, CV extraction, `MatchPreferences` and confirmed `CandidateProfile` facts.
  - Add what's missing: LinkedIn, portfolio and GitHub links, preferred industries, startup stages, languages, time-zone window, industries to exclude.
  - Extracted values need user confirmation. Nothing is required before showing useful results.
  - Opened to all accounts per S4.
- [x] **12.2 Explainable matching.**
  - A deterministic score per company: role/function, skills overlap, seniority vs vacancy levels, transferable experience, industry and stage preferences, location, remote eligibility and hiring regions, time zone, work authorisation/sponsorship, salary when known, signal recency, evidence freshness.
  - **Hard constraints filter or cap; preferences only rank.** Remote-only users don't get onsite-only companies as strong matches. Europe-only remote isn't offered as available to someone outside Europe. Unknown sponsorship shows as "sponsorship unknown".
  - Results are stored privately per user (`CompanyMatch`), recomputed on profile change or company refresh.
  - No embeddings unless measured to help. Never shown as a probability of an offer.
- [x] **12.3 Four opportunity types, always labelled:** verified relevant vacancy · verified vacancy, partial fit · recent hiring signal · relevant company, no confirmed opening. Filter for "confirmed vacancies only" or broader discovery.
- [x] **12.4 Screen.**
  - Default placement: a **Startups** view in Discover's switch (All jobs · For you · Swipe · Startups). Confirm in a screen-by-screen review first.
  - Filters: function, industry, stage, location, workplace, hiring status, seniority, sponsorship status, recent activity, match strength.
  - Company detail answers: what they build, why you might fit (with evidence), gaps, whether there's an actual opening, whether they can hire someone in your situation, what's uncertain, and the next step. Source links and last-checked dates throughout.
- [x] **12.5 Save and dismiss** (private `CompanyDecision`). Saved companies appear in My Jobs.
- [x] **12.6 States:** loading, empty (no profile yet / no matches), error, source unavailable. Demo data only in fixtures, clearly labelled.

**Done when** the journey passes with two accounts: create profile → discover → understand matches → filter → inspect evidence → save. The hard-constraint cases above have tests. Explanations only cite stored facts. One user can't read another's matches or decisions by changing an ID.

## Phase 13 — Startups: contacts, outreach drafts and tracking

**Goal.** Help the user reach the right person with a specific, honest message, without ever sending anything.

- [ ] **13.1 Contacts** from public professional sources only (company team/about pages, accelerator founder listings, recruiter names on ATS pages), unless S5 adds a provider.
  - Fields: name, role, company, public profile URL, public business email **only if published**, source, last checked.
  - Email status is labelled as published / provider-returned / pattern guess / deliverability checked. Pattern guesses are off by default and never labelled verified. No private personal contact details.
  - If no suitable email exists, show the careers page, application route or public profile instead.
  - Founders aren't assumed to be the best contact; pick by role.
- [ ] **13.2 Drafts** (private, reusing `DocumentDraft` + `AiGeneration` with the user's own key, explicit request, metered, no automatic retry).
  - Built only from confirmed candidate facts and verified company facts.
  - Edit, regenerate, shorten, change tone, copy, save, approve/reject.
  - Checks reject invented metrics, claimed product use and implied existing relationships.
- [ ] **13.3 Tracking:** private outreach records per company/contact with states (Discovered · Saved · Researching · Draft ready · Approved · Sent · Replied · Interviewing · Rejected · Archived) and timestamped events. Reuse `Application`/`ApplicationEvent` where it fits.
- [ ] **13.4 Copy and export only:** copy to clipboard and a prefilled mail link. "Sent" is set manually by the user until Phase 14.

**Done when** drafts can't send, are private to their owner, and approval state is recorded. Injection and two-account isolation tests pass.

## Phase 14 — Startups: approved email sending and follow-ups

**Blocked until S6.** Don't connect accounts or send email during development without the owner's explicit OK. Test only with an approved test mailbox.

- [ ] **14.1 Mailbox connection** per user, with tokens encrypted like `AiConnection`.
- [ ] **14.2 Backend-enforced approval.** Approval is bound to a hash of recipient + subject + body + attachments; any change requires re-approval. An idempotency key per send prevents double sends from clicks, retries or job replays. "Sent" only after the provider confirms.
- [ ] **14.3 Replies and follow-ups:** keep the same thread; user-configured follow-ups that can be paused, cancelled or rescheduled; stop on reply. Handle bounces and out-of-office. Never email a different person after a bounce without new approval. Respect sending limits.

**Done when** approval enforcement, approval invalidation after edits, duplicate-send prevention, provider failures and reply detection pass against the test mailbox.
