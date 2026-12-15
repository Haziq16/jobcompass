# JobCompass session log

Use this append-only log with [phase.md](phase.md). Read the latest entry when starting a session. Append an entry at the end of every session, including sessions that stop partway through a phase. For completed phases, update the status in the roadmap and link the verification evidence from this log.

## 2026-11-28 — Roadmap and baseline

**Phase state:** Planning complete. Phase 1 is ready. Phases 1–8 have implementation work remaining.

**Repository:** `Haziq16/jobcompass`, local checkout `C:\Users\hp\Desktop\job`, `main` at `e80a1983f35dec9a93c66a198b2cb83b5546e92f`. GitHub reported the same commit at the head of `main` when checked.

### Work completed

- Reviewed the current JobCompass product, design, release, discovery, architecture, matching, AI, and application-workflow documentation. Used the November release changes to resolve historical notes about automatic submission. The current workflow requires the user to submit on the employer site and explicitly record submission.
- Traced the workspace navigation, discovery entry points, shared request handling, catalogue and matching queries, saved and tracked records, and review/preparation surfaces to their implementation files.
- Used the hosted JobCompass owner workspace for a desktop walkthrough of Discover Swipe, Discover List, My Jobs and the My Jobs Queue. Swipe and the first My Jobs visit showed sustained loading while sampled. List returned jobs and displayed two prominently placed job totals for different scopes. Queue later showed rows and pagination, and a later Matching jobs visit showed pagination. The walkthrough used navigation and reads.
- Wrote eight numbered phases with dependencies, implementation entry points, acceptance criteria and a release gate. Selected Discover List as the proposed default and My Jobs as the proposed home for saved jobs, jobs to apply to and tracking. The draft performance budgets are targets to validate against Phase 1 measurements.

### Verification and carryover

- Reviewed the roadmap against the current source and hosted behavior. The hosted check sampled one signed-in desktop session. Exact request timings and a terminal API failure remain unverified. No application test suite, mobile flow, provider generation, private document change or employer submission was performed. The Impeccable context loader was unavailable, so the review used the committed product and design files directly.
- Start Phase 1 by running the existing isolated fixtures, recording timed cold/warm reads and error cases, and adding focused request handling and diagnostics. Prioritize `/api/catalog`, `/api/matches/deck` and `/api/job-workspace`, then apply the common recovery behavior to other core routes. Keep the chosen fixture setup and observations in the next entry.

## 2026-11-28 — Planning — Roadmap verified against source

- State: Planning complete. Phase 1 is ready to start, and no implementation has started.
- Revision: `main` at `e80a198`. The working tree is clean apart from the untracked `phase.md` and `status.md`.
- Work: Re-checked the roadmap against `client.ts`, `http.ts`, `account-request.ts`, `(workspace)/layout.tsx`, `app/page.tsx`, `Shell.tsx`, `DiscoveryHome.tsx`, `catalog.ts`, `job-workspace.ts`, `db.ts` and `vercel.json`. Added the verified findings to Phases 1, 2 and 4 of `phase.md`: the client parses JSON before checking the status, every unknown error is reported as a 503 database error, serverless connection pooling and the database region are unconfirmed, `useResource` shows stale data across keys, the root and brand link go to `/jobs`, the sidebar has ten entries with repeated icons, `/discover` defaults to Swipe, and the catalogue read path includes an exact count, board metadata, description payloads and deep `OFFSET`.
- Verification: Source reading only. No tests, builds or hosted requests were run. Secret `.env*` files were not read.
- Carryover: Start Phase 1 by checking the hosted database connection settings (pooling, connection limit and region) without exposing the URL. Then fix response handling in `client.ts` and `http.ts`, and build the timed fixture baseline.

## 2026-11-28 — Planning — Usability root causes and task-level roadmap

- State: Planning complete. Phase 1 is ready, and no implementation has started.
- Revision: `main` at `e80a198`. The working tree is clean apart from the untracked `phase.md` and `status.md`. No branch was created.
- Work: Re-read `README.md`, `PRODUCT.md`, `DESIGN.md`, `AGENTS.md`, `CHANGELOG.md`, `docs/architecture.md`, `docs/discovery.md` and `docs/job-workspace-upgrade.md`. Rewrote `phase.md` around the owner's reported problems (API failures, endless loading, navigation, hard-to-read results). Kept the 8 phase numbers and every earlier acceptance criterion, and turned each phase into numbered checkbox tasks with file entry points. Added a problem → cause → phase table, a Phase 2 route map and per-phase rules. New verified findings added to Phase 1:
  - The shared client message map covers 3 of 108 `AppError` codes. Other codes reach the user raw. Six components keep their own separate maps.
  - `CatalogDiscovery.tsx` and `MatchWorkspace.tsx` POST `catalog/refresh` on mount and every 5 min. When the shared lease is free, this runs `refreshCatalog()` via `after()` (route `maxDuration` 240 s, transactions up to 90 s) on the same database as user reads.
  - `CatalogDiscovery.tsx` re-fetches the full catalogue page, including its exact count, every 60 s while visible.
  - `db-errors.ts` identifies the database as Neon. Possible scale-to-zero cold starts and region distance from Vercel `sin1` are listed as checks (task 1.6), not conclusions.
  - `authorize()` throws only `forbidden`/`unauthenticated` itself, but the layout and root page redirect to sign-in on any thrown error, including a session-read failure.
  - Verdict filter/sort loops pages although `AiReview.verdictDecision`/`verdictScore` are stored columns (added in Phase 4.3).
- Verification: Source reading only (`client.ts`, `http.ts`, `db.ts`, `db-errors.ts`, `authorization.ts`, `account-request.ts`, `layout.tsx`, `app/page.tsx`, `Shell.tsx`, `DiscoveryHome.tsx`, `JobWorkspace.tsx`, `CatalogDiscovery.tsx`, `catalog/refresh/route.ts`, plus greps of `catalog.ts`, `matches.ts` and `job-workspace.ts`). No tests, builds or hosted requests were run. `.env*` and `.owner-login.txt` were not read.
- Carryover: Start Phase 1 on branch `phase-1-recoverable-requests`, with tasks 1.1 → 1.5 first (client response handling, error catalogue, server error codes, outage vs sign-in, removing the browse-triggered refresh and the 60 s re-fetch). Task 1.6 needs the owner to report the Neon region, pooled host and scale-to-zero setting, without sharing the URL.

## 2026-11-28 — Planning — Navigation moved to Phase 1

- State: Planning. Phase 1 (navigation) and Phase 2 (failures and loading) are both ready, and no implementation has started.
- Revision: `main` at `e80a198`. Only the untracked `phase.md` and `status.md` changed.
- Work: The owner asked for navigation first. Swapped the two phases: Phase 1 is now "Simple navigation: 4 main places" (tasks 1.1–1.6), and Phase 2 is "Stop failures and endless loading" (tasks 2.1–2.9). Updated the problem table, the phase index dependencies (both new phases are independent), the route-map "When" column and the cross-references in Phases 4, 6, 7 and 8. Phases 3–8 kept their numbers. In earlier entries, "Phase 1", tasks "1.1–1.5" and "1.6" now mean Phase 2 and tasks 2.1–2.5 and 2.6.
- Verification: Diffed phase references before and after the swap. Docs only; no code, tests or builds.
- Carryover: Start Phase 1 on branch `phase-1-navigation`. Once navigation lands, Discover List becomes the landing page, but it still fires the background refresh and the 60 s re-fetch until task 2.5 is done. Ask the owner whether to pull 2.5 into the Phase 1 session.

## 2026-11-28 — Planning — Search features phase and startup track added

- State: Planning. Phases 1 and 2 are ready, and no implementation has started.
- Revision: `main` at `e80a198`. Changed: untracked `phase.md`, `status.md`, and new `docs/startup-discovery-brief.md`.
- Work:
  - Reviewed screen 1 (sidebar + Discover) and a Discover search mockup with the owner in chat (inline visuals only). A Design canvas made earlier this session was set aside at the owner's request; it is private and still exists.
  - The owner asked for every proposed search filter and behaviour plus "what other job sites have". Added **Phase 4 — Search features and filters**: derived job fields, filter API, counts, filter bar, related titles, excluded words, type-ahead, saved searches. Out of scope: company size, industry, ratings, distance; the feeds lack them.
  - Renumbered the old Phases 4–8 to 5–9 (speed, My Jobs, preparation/AI, mobile/a11y, release). Updated cross-references, the problem table and the index. The speed phase now benchmarks the new filters.
  - Added the owner's startup discovery brief as `docs/startup-discovery-brief.md` (kept as written). Planned it as **Phases 10–13**: shared company database and sources → matching and screen → contacts, drafts and tracking → approved email sending (blocked).
  - Recorded six owner decisions (S1–S6): shared AI key/budget, database storage, background processing, opening signup to everyone, contact data source, email provider.
- Verification: Checked reuse points in source and schema: `CatalogBoard` (~3k employers), `MatchPreferences` fields (seniority, remote, salary, work authorisation, sponsorship exclusion, relocation, excluded companies), confirmed `CandidateProfile` facts, personal-key AI providers, unsafe-URL guard, cron `13,43 * * * *` + `CatalogSync` lease. No email integration and no job queue exist. Docs only; no code, tests or builds.
- Carryover: Next is still screen-by-screen review, then "start working phase no 1". Startup phases need answers to S1–S4 before Phase 10/11 can fully finish. Phase 10 parts that need no decision (schema, provider interface, catalogue seed, manual URL submission, deterministic extraction) can start once Phases 2, 4 and 5 are done.

## 2026-11-28 — Planning — Autopilot mode added

- State: Planning. Phases 1 and 2 are ready, and no implementation has started.
- Revision: `main` at `e80a198`. Only the untracked planning files changed.
- Work: The owner wants to give Claude Code in VS Code one prompt and let it run until finished or paused. Added an "Autopilot" section to `phase.md`: the prompt, phase selection, stacked phase branches with per-task commits, checks per task, continuing without asking, blocked handling, stop rules (decisions, push/merge/deploy, production, payments, account connections, email, 3 failed attempts, data-loss risk), and `status.md` as the only memory. Also researched UI/UX templates for a possible redesign. Not chosen yet; if the owner picks one, add a design-foundation step before Phase 1 so screens aren't built twice.
- Verification: Docs only.
- Carryover: Waiting on the owner's template choice. Then run autopilot from Phase 1.

## 2026-11-28 — Planning — Public front page phase and Claude Code prompt

- State: Planning. Phases 1 and 2 are ready, and no implementation has started.
- Revision: `main` at `e80a198`. Changed: untracked `phase.md`, `status.md`, `docs/startup-discovery-brief.md`, and new `docs/design/front-page-preview.html` with `front-page-desktop.png` / `front-page-mobile.png`.
- Work:
  - The owner approved the front-page concept and asked to add it. Built with the MotionSites skill from its free "Wild Pil" design: JOB | COMPASS wordmark, a compass needle that draws, swings, settles north and opens into a video window, honest copy, four sections. Delivered as a standalone preview, without touching app code.
  - Added **Phase 10 — Public front page** and moved the startup track to **Phases 11–14** (cross-references, index and brief header updated).
  - New decision F1: the preview hot-links a MotionSites stock clip; before release, use owner footage or a confirmed production licence served from our own hosting.
  - Autopilot now commits the untracked planning files first on the first phase branch.
  - Re-wrote the "Autopilot mode added" entry above: an earlier save raced and dropped it from the device copy.
- Verification: Preview checked in headless Chrome at 1440×900 and 390×844: no horizontal overflow, Inter loaded, needle rotation sampled (−22° → +14° → 0°, open by ~2.7 s), N marker centred over the window. The video couldn't load in the sandbox (network blocked), so the gradient fallback showed instead.
- Carryover: The owner runs autopilot from Claude Code in VS Code. Template choice (shadcn/ui, Untitled UI…) is still open; until chosen, the app follows `DESIGN.md`. Before running tests, `.env` must point at the local database (`npm run db:start`), never the hosted one.

## 2026-11-29 — Phase 1 — Simple navigation: 4 main places

- State: Complete. Branch `phase-1-navigation` (from `main` at `e80a198`), not pushed.
- Revision: `99a2cb1` adds the roadmap and status log; Phase 1 commits follow on the same branch.
- Work:
  - One navigation config (`src/components/workspace/navigation.ts`) drives the sidebar, the mobile menu and the top-bar title: **Discover · My Jobs · Profile · Settings**, plus **AI Studio** under "Tools" when the AI preview is on. Each entry has its own icon. Legacy pages keep their section highlighted and show a sub-title (for example "My Jobs / To apply").
  - `/` and the logo go to `/discover`. Discover opens the list for everyone, with an **All jobs · For you · Swipe** switch (`?view=for-you`, `?view=swipe`; Swipe only for match-enabled accounts). `?view=list` redirects to `/discover` and keeps other params; `?forYou=true` still opens For you.
  - The selected Discover job is in `?job=`. Opening a job pushes a history entry, so Back closes it and Forward reopens it, and a direct link opens it even when it isn't on the current page. Search, filter and page changes are pushed to history. My Jobs uses `?job=` and still reads the old `?selected=`.
  - My Jobs: the "Queue" tab is now "To apply", the heading reads "My Jobs", and an "Also in My Jobs" row links to `/queue`, `/saved`, `/applications` and `/jobs`.
  - Profile has sub-navigation: **CV & profile · Application profile · Answer memory** (preview accounts only). Inside Answer memory, the Answer library / Answers needed tabs remain.
  - Decision: `/queue` is **not redirected yet**. It is the only place with queue priority, the "Removed" state and the Applied confirmation for queued roles. It stays linked from My Jobs until 6.7.
  - `scripts/test.mjs` now refuses to run unless `DATABASE_URL` points at 127.0.0.1 or localhost, so tests can never create or migrate a database on the hosted server.
- Local environment fixes (nothing committed): `node_modules` was older than `package-lock.json` (Next 16.4.2 installed vs 16.4.6 locked, zod 4.3.6 vs 4.6.7), and the Prisma client was stale. That caused 20 baseline test failures and a `next build` security stop. I ran `npm install` (lockfile unchanged), `prisma generate` and `next typegen`, and removed stale `.next/dev/types`. The git checkout is owned by another Windows account (`CodexSandboxOffline`), so git runs here with a per-process `safe.directory` setting; global git config was not changed.
- Verification (local embedded PostgreSQL, `DATABASE_URL` set explicitly to 127.0.0.1:54329; `.env` not read):
  - `npm run lint` and `npm run typecheck` pass. `npm test`: 175/175, including the new `tests/navigation.test.ts` (8 tests). One earlier full run had a single failure: a sign-in transaction ran 5.2 s against Prisma's 5 s limit on this machine. That file passed when re-run alone and in the next full run, so it is a timing flake to watch.
  - `npm run build` passes. `npm run test:browser`: 51 checks pass. New checks: Back/Forward/direct link for `?job=`; a regular account sees exactly Discover · My Jobs · Profile · Settings with no Swipe; `?view=list` redirects with the query kept. `npm run test:workspace`: 14/14.
- For owner review later (screen-by-screen): the "Also in My Jobs" link row, the Tools label for AI Studio, and Profile sub-navigation wording.
- Carryover: Phase 2 next, on `phase-2-reliability` stacked on this branch.

## 2026-11-29 — Phase 2 — Stop failures and endless loading

- State: Done locally, except 2.6 (needs the owner; see below). Branch `phase-2-reliability`, stacked on `phase-1-navigation`, not pushed.
- Work:
  - **Client (`client.ts`)**: `api()` checks status and content type before parsing. HTML or empty bodies are classified by status (`gateway_timeout` for 504, `server_unreachable` for other 5xx, `rate_limited` for 429), a dropped connection is `offline`, and deadlines are 15 s for reads, 30 s for writes and 300 s for `ai/*` writes. It throws `ApiError { code, status, retryAfter, requestId }` with readable text. `apiForm()` gives uploads (120 s) the same handling; `responseError()` covers downloads.
  - **Retries (2.8)**: reads retry once after `offline`/503/504, honouring `Retry-After` (capped at 10 s). Writes are never replayed. `writeThenConfirm()` re-reads after an uncertain failure; Discover's Save uses it, and `GET /api/catalog/[id]` now returns this account's `saved` / `personalJobId`. Every AI call that reaches a provider is a POST, so none is retried; AI GETs only read stored records.
  - **Messages (2.2)**: `src/lib/error-messages.ts` gives every code a sentence and a next action (Retry · Sign in again · Reload page · Edit your input · Free up space or contact the owner · Try again later). A test scans `src/` for `new AppError("…")` and for codes written directly in API routes. AI Studio, Application fill, Direct discovery, Tailored CV, Answer memory, Candidate editor, Swipe and the classic client now use it, keeping a few overrides that state screen-specific limits.
  - **Server (2.3)**: connection and pool errors (P1001/P1002/P1008/P1017/P2024, init errors) → `503 database_unavailable` + `Retry-After: 5`; storage full → 507; anything else → `500 server_error`. Error bodies are `{ error, requestId }`, with an `x-request-id` header (Vercel's ID when present) on every account API response. Logs: `api_error · GET /api/x · code · 12ms · id`, codes only. The catch-all API route also stopped reporting every failure as a database outage.
  - **Signed out vs outage (2.4)**: only a 401 redirects to sign-in. A 403 shows a "You don't have access" page, and any other failure while reading the session reaches `src/app/error.tsx` ("Can't reach JobCompass right now · Retry · Reload page"). A 401 from any client call shows "Your session ended · Sign in again", linking to `/sign-in?next=<same URL>` (validated by `safeNextPath`).
  - **Self-inflicted load (2.5)**: Discover and Swipe no longer call `POST /api/catalog/refresh` on visit or every 5 minutes, and the silent 60 s re-query is gone. A one-row `GET /api/catalog/freshness` check every 2 minutes shows "New jobs found · Refresh"; the list only reloads on click. I left the refresh transaction's 90 s ceiling as is: it is per board and doesn't block readers under Postgres MVCC.
  - **Loading (2.7)**: `useResource` aborts the old request on a key change and never returns rows from another key. `phase` is loading · slow (after 8 s) · refreshing · ready · empty · error. `LoadState` is used on Discover List, Swipe and My Jobs (Retry plus a link elsewhere when slow).
  - **Baseline (2.9)**: `Server-Timing` (auth · db · rank · serialize; db includes rank) on `/api/catalog`, `/api/matches/deck` and `/api/job-workspace`. `scripts/measure-reads.mjs` measures them on the local fixture.
  - Also fixed: tailored CV renders now keep the zip entry date, so saving the same draft twice can't create a duplicate CV asset. The old behaviour was a timing-dependent bug that once failed `job-workspace.test.ts`.
- Baseline (local, production build, embedded PostgreSQL, release fixture of 3,005 jobs on 3 boards; ms; cold = first request after server start, warm = median of 5):

  | Read | Cold | Warm | db | rank | auth |
  | --- | --- | --- | --- | --- | --- |
  | Discover List | 196 | 32 | 15 | 4 | 10 |
  | Discover List, keyword | 20 | 18 | 12 | 4 | 2 |
  | For you | 79 | 77 | 71 | 65 | 2 |
  | Swipe deck | 152 | 103 | 93 | 70 | 3 |
  | My Jobs, matching | 113 | 86 | 78 | 59 | 2 |
  | My Jobs, saved | 16 | 14 | 7 | — | 2 |

  Serialize was under 1 ms everywhere. The fixture is about 25× smaller than production (~70–90k jobs), so these are a floor, not the Phase 5 "before". Phase 5.1 should rerun the script on the synthetic production-size catalogue. Ranking (For you, Swipe, My Jobs matching) is already the largest share.
- 2.6, owner action needed (Claude may not read `.env*` or hosted settings). In the Neon console → project → Settings/Branches: note the **region** (aim: AWS Singapore `ap-southeast-1`, next to Vercel `sin1`), whether **scale to zero / autosuspend** is on and after how long, and the compute size. In Vercel → Project → Settings → Environment Variables: check that `DATABASE_URL`'s host contains `-pooler` (pooled). If the URL has `connection_limit`, note the number; 1–5 is typical for serverless. Tell Claude only: provider, region, pooled yes/no, autosuspend yes/no and the timeout, never the URL. A cold-start reading: after the project has been idle past the autosuspend time, open Discover once and note the first `Server-Timing` `db` value from the browser's Network tab. If the region isn't Singapore, the fix is a Neon branch/project in `ap-southeast-1` and a database move, which is a production change for the owner to decide.
- Verification (local embedded PostgreSQL; `.env` not read): `npm run lint`, `npm run typecheck` pass; `npm test` 197/197 (new: `client.test.ts` 11, `error-messages.test.ts` 4, `http-errors.test.ts` 5, navigation +2); `npm run build` passes; `npm run test:browser` 54 checks pass, including new ones for an HTML 504 (readable message, Retry, search kept), an expired session (Sign in again with `?next=`), a slow earlier search never replacing newer results, and zero `catalog/refresh` calls from Discover; `npm run test:workspace` 14/14. The earlier profile-retry browser check now fails both attempts, because reads retry once by themselves. Not covered by an automated browser check: the server-side outage screen. It needs the database stopped mid-session; `sessionOutcome()` is unit-tested instead.
- Carryover: Phase 3 next.

## 2026-11-29 — Phase 3 — Search results you can scan

- State: Complete. Branch `phase-3-scannable-results` (stacked on Phase 2), not pushed.
- Work: Discover was rebuilt around one compact header: title plus a "Catalogue status" disclosure (feed totals, last scan, failed feeds, date rules, Reload), then the search form, then one toolbar with Filters (n), removable chips, Clear all and Sort. One scoped count ("Showing 1–30 of N jobs matching your search"); the feed-wide total lives only in Catalogue status and explains why it can exceed searchable jobs. Rows replaced the card grid: title, employer, location or remote scope, one signal (match reason, salary or date) and a Saved badge. Dates say "Posted" only from the feed, otherwise "Found" or "First indexed". Unknowns read "Location not stated", "Salary not listed" and "Remote · region not stated". Filters change nothing until Apply, and any filter or sort change resets to page 1. At 1100 px and wider the detail is a non-modal panel beside a still-usable list (switching jobs replaces history, so Back returns to the list); narrower screens get a full-height modal with "Back to results". Distinct empty and degraded states (no matches with per-filter actions, For you without a profile, partial feed failure, retired listing). Rules live in `src/lib/catalog-display.ts` with tests.
- Decision: duplicates are not collapsed. Catalogue IDs are per source posting, and nothing yet proves two postings are the same job.
- Verification: lint and typecheck pass; `npm test` 203/203; build passes; `npm run test:browser` 57 checks pass. New checks cover the search box and first row inside the first screen at 1440×900 and 390×844 (screenshots `test-results/release-discovery-desktop.png` and `-mobile.png`), detail beside a usable list, a full-height phone detail with Back, explicit Apply with page reset and chip removal, and a title + location search surviving reload and Back, with repeated titles told apart by place. `npm run test:workspace` 14/14. The local embedded Postgres had stopped once during the session and was restarted (`npm run db:start`).
- For owner review later: row density and the Catalogue status placement (top right).
- Carryover: Phase 4 next. Extraction sample (221 public listings from 15 seed boards) fetched into gitignored `research/` for hand-labelling.

## 2026-11-29 — Phase 4 — Search features and filters

- State: Complete locally. Branch `phase-4-search-filters` (stacked on Phase 3), not pushed. Two new migrations (`202611290001_catalog_facets`, `202611290002_saved_searches`), both additive; neither is applied to the hosted database (that is a production change for the owner to approve, followed by the facets backfill).
- Work: deterministic listing facts (`src/lib/job-facets.ts`: level + years, workplace + remote region, salary min/max/currency/period from the feed or pay-transparency lines, visa sponsorship with negations and the matched phrase as evidence, required languages, education, job function), stored on refresh and by a batched backfill. Filter API (`src/lib/catalog-facet-filters.ts`): unknowns stay unless "only jobs that show this"; salary in one currency, annualised; excluded words (`-word` or an Exclude field, title-only by default); new since last visit; hiding saved, applied or skipped jobs through the account's own rows only. Bounded, cached option counts (`/api/catalog/facets`). Filter bar with per-group panels, chips per value and a full-height phone sheet with "Show N jobs". Curated related titles shown as removable "Also searching" chips. Type-ahead combobox (`/api/catalog/suggest`). Private saved searches with new-since counts. Rows show level, workplace, salary or "Salary not listed", visa wording, top skills and "Companion can fill".
- Extraction accuracy: 221 public listings from 15 seed boards (HelloFresh, Duolingo, Airbnb, DoorDash, Gusto, Instacart, Spotify, Ramp, Notion, ElevenLabs, GitLab, Canonical, Palantir), hand-labelled from description snippets. Rules were tuned only on listings 0–110; 111–220 were held out. Labels and listing text stay in the gitignored `research/` folder; scripts `research/facets-accuracy.mts` and `research/facets-accuracy-v0.mts`.

  | Field | Untuned, held out | Tuned, held out | Tuned, all 221 |
  | --- | --- | --- | --- |
  | Experience level | 89.1% | 94.5% | 95.9% |
  | Workplace | 59.1% | 80.0% | 86.4% |
  | Visa sponsorship | 98.2% (0/2 stated found) | 98.2% (0/2) | 99.1% (3/5) |
  | Salary (currency + first stated minimum) | 88.2% (74% of stated) | 100% | 99.1% (98.6% of stated) |
  | Required languages | 95.5% | 95.5% | 97.7% |
  | Job function | 75.5% | 92.7% | 93.7% |

  No false claims for level, salary, visa or function on held-out listings ("claimed when not stated": 1, 0, 0, 0). Known gaps:
  - Workplace has 17 held-out claims the text doesn't support. Most come from boards whose feed flags every role as remote (Ramp); the feed flag is only used when the text says nothing. Owner decision for later: trust the feed flag, or treat it as unknown.
  - Visa misses "without employer sponsorship" phrasing (2 held-out cases). This needs a new rule and a re-measure on a fresh sample.
  - Where pay is listed per US state, the extractor sometimes takes a later state's figure.
- Storage: facet columns add about 108 bytes per listing (estimate from the real sample; `research/facets-storage.mts`), about 9.3 MB at 90k jobs, which is 1.2% of the 750 MB `CATALOG_DATABASE_BUDGET_MB` ceiling. `PLANNED_BYTES_PER_JOB` (7,000) needs no change. Saved searches are a few hundred bytes each, at most 25 per account.
- Verification (local embedded PostgreSQL; `.env` not read): lint and typecheck pass; `npm test` 220/220 (new: `job-facets.test.ts`, `catalog-filters.test.ts` with 11 DB tests covering every filter, unknowns and strict mode, sponsorship negations, salary currencies and periods, related-title chips, excluded words, new-since counts, two-account isolation for saved searches and hide-saved/applied); `npm run test:migration` passes; `npm run build` passes; `npm run test:browser` 60 checks (new: option counts → chips, phone filter sheet with "Show N jobs", type-ahead pick, related chips removal, saving a search; the fixture now runs the real facets backfill); `npm run test:workspace` 14/14. Lint once slipped into a commit with a wrong LIKE escape in type-ahead; fixed in the next commit.
- Carryover: Phase 5 next (benchmark at production size; type-ahead and facet-count queries are candidates for indexes in 5.6).

## 2026-11-29 — Phase 5 — Fast catalogue, matching and My Jobs reads

- State: Complete locally. Branch `phase-5-fast-reads` (stacked on Phase 4), not pushed. No migration. The read-only production plan check (5.1) was not run; it needs the owner's OK.
- Benchmark: `scripts/benchmark-reads.mts` builds a separate local database `jobcompass_bench` with 80,000 synthetic jobs on 3,000 boards (2–4 KB descriptions, real facets and skill keys) and one account (profile, match preferences, 300 saved jobs, 200 reviews with verdicts). "First" is the first call in a fresh process; "warm" is the median of the next five. ms, embedded PostgreSQL on this laptop:

  | Read | Before (first / warm) | After (first / warm) |
  | --- | --- | --- |
  | List: unfiltered | 252 / 106 | 297 / 112 |
  | List: keyword + location | 191 / 127 | 132 / 145 |
  | List: deep page 2,000 | 236 / 225 | 129 / 112 (clamped to page 334) |
  | List: For you | 497 / 472 | 275 / 362 |
  | List: experience + salary | 147 / 185 | 119 / 145 |
  | List: visa + workplace + hide saved | 210 / 162 | 172 / 138 |
  | Facet counts | 154–275 / 164–197 | 308–376 / 184–199 |
  | Type-ahead | 71 / cached | 73 / cached |
  | Swipe deck | 2,633 / 2,185 | 685 / 637 |
  | My Jobs: matching | 2,136 / 2,221 | 615 / 584 |
  | My Jobs: saved | 13 / 10 | 13 / 7 |
  | My Jobs: verdict filter | 12,460 / 12,809 | 37 / 30 |
  | My Jobs: verdict sort | 12,467 / 12,515 | 691 / 659 |

  An earlier seed used stale skill-key versions, which pushed For you ranking onto its full-text regex fallback (2.5 s). Production rows carry current keys, so the table uses the corrected seed. Targets (p95 ≤ 1.5 s list/My Jobs, ≤ 2.5 s matching) are met locally. The phone "≤ 3 s to usable results" target was not measured here; it belongs to the Phase 8/9 browser profile. Hosted latency adds network and Neon cold starts (see 2.6).
- Work: the deck's OR-ed `NOT EXISTS` exclusions became equality anti-joins (same 79,700 rows; 1.9 s → 67 ms). The list count stops at 10,001 ("10,000+"), results end at 10,000 and deep links clamp. Enabled-board metadata is cached 60 s. My Jobs reads the latest review per job with one `DISTINCT ON` over stored decision/score columns, loads verdict evidence only for rows on the page, and does the matching-tab verdict filter/sort inside the ranked deck query. Identical in-flight reads share one request.
- Decisions: no new indexes (5.6). Every plan is under target at 80k jobs; type-ahead (51 ms seq scan) and unfiltered ordering (85 ms) are the first candidates if the catalogue grows. Verdict evidence loads per visible page (≤ 30), not strictly only for the selected job.
- Verification: lint and typecheck pass; `npm test` 221/221 (new: shared reads in `client.test.ts`; the existing verdict filter/sort test passes on the new SQL path); build passes; `npm run test:browser` 60/60; `npm run test:workspace` 14/14.
- Carryover: Phase 6 (one home for saved, to apply and applications).

## 2026-11-29 — Phase 6 — One home for saved, to-apply and applications

- State: Done, except 6.7 (redirects), which waits on the new 6.8. Branch `phase-6-one-home` (stacked on Phase 5), not pushed. No migration.
- Work: `src/lib/my-jobs.ts` is one read model over Job (with SavedJob, JobSource, Application) and MatchDecision. A swipe decision joins a saved job only through the stored catalogue `providerId` or the same apply URL, keeping both origins and both sets of controls; nothing stored is rewritten. My Jobs tabs: Matching jobs (preview only) · Saved · To apply · Applications (Preparing · Applied · Interview · Offer · Closed) · Skipped · All jobs. Rows show stage, date and one "Next:" action. `MyJobActions.tsx` offers stage, save/unsave, skip/restore, notes and tags, To apply/save/skip/remove and priority, with a "changed elsewhere · reload" message on conflicts. Employer hand-off: "Open employer form", then on return "Did you submit? · Mark as Applied / Not yet" (or "I already applied"). `POST /api/job-workspace {action:"confirm_applied"}` reuses the existing idempotent confirmation (Applied once, original time kept, one event). Match settings and the deck load only on the Matching tab. Old `?tab=applied|interviews|offers` links open the matching stage; accounts without the preview open on Saved. A merged row's verdict is found under either identity (catalogue or saved copy).
- Not done (6.7/6.8): `/saved`, `/jobs`, `/applications` and `/queue` are not redirected, because they still have actions My Jobs lacks: adding or importing a job by URL, Quick Browse keyboard mode, the tracker's application URL and follow-up date, and the queue's Removed list. They stay linked from "Also in My Jobs" (the /jobs link is now "Job library").
- Verification: lint and typecheck pass; `npm test` 224/224 (new `tests/my-jobs.test.ts`: a decision plus a shortlist save of the same posting is one row with both origins; queued/saved/skipped/manual rows; notes and tags; stage grouping and legacy tab names; Applied confirmed twice keeps the first time and one event; another account sees nothing and cannot confirm). Build passes; `npm run test:browser` 60/60; `npm run test:workspace` 14/14. Not covered by a browser check yet: the hand-off prompt after returning from the employer page (it relies on focus/visibility events).
- For owner review later: My Jobs tab order and the action panel's layout.
- Carryover: 6.8 then 6.7 can run before or with Phase 7.

## 2026-11-29 — Phase 7 — Checkpoint (started)

- State: In progress. Branch `phase-7-preparation` (stacked on Phase 6), no Phase 7 commits yet.
- Finding so far: `/prepare` already runs one job-linked flow (CV → keywords → documents → answers → apply) that keeps the original CV unchanged and separate from tailored versions. Phase 7 work is the gaps against 7.1–7.4: a progress summary (original vs per-job CV, last saved, what's missing), verdict-first review, AI states from the shared error catalogue, and companion requirements with an employer-link fallback.
- Session notes for a resume: git here needs `safe.directory` (the checkout is owned by another Windows account); this session passes it per process through `GIT_CONFIG_COUNT`. Tests must run with `DATABASE_URL` set to the local embedded Postgres (`npm run db:start`, 127.0.0.1:54329); `scripts/test.mjs` now refuses anything else. The benchmark database is `jobcompass_bench` (`node --env-file=.env --import=tsx scripts/benchmark-reads.mts`).

## 2026-11-29 — Phase 7 — Preparation, AI results and form filling you can resume

- State: Complete locally. Branch `phase-7-preparation` (stacked on Phase 6), not pushed.
- Audit result: the existing `/prepare` flow, AI Studio review and companion page already met most of 7.1–7.4 (job-linked steps on owned records, verdict first, no generation on reopen, companion requirements and employer fallback). Changes:
  - **Progress summary** on `/prepare`: original CV (never changed), this job's CV, AI review state and date, and what is still to do.
  - **Manual path without AI**: `/prepare` explains the four steps (check CV, open the employer form, submit yourself, Mark as Applied) and links back to the job, instead of a dead end.
  - **Old reviews** without a verdict say so, and say that reopening sends nothing.
  - **Regression fixed (from Phase 2)**: the companion's local errors were plain `Error` objects, so "Install or reload JobCompass Companion…" showed as the generic message. They are `ApiError`s again.
- Verification: lint and typecheck pass; `npm test` 224/224 (the existing personal-AI, verdict, filling and workspace suites cover feature off, no CV, old review, pending/failed provider, success, expired revision, verified export, unsupported form and zero model calls on navigation); build passes; `npm run test:browser` 60/60; `npm run test:workspace` 14/14, including a new check that an account without AI gets the manual preparation page.
- For owner review later: the wording of the manual steps and the progress summary.
- Carryover: Phase 8 (mobile, keyboard and accessibility pass).

## 2026-11-30 — Phase 8 — Mobile, keyboard and accessibility pass

- State: Done except 8.3 (needs a human screen-reader pass). Branch `phase-8-accessibility` (stacked on Phase 7), not pushed.
- Work: an audit section in `scripts/browser-release.mjs` checks six core screens at 320, 390, 768 and 1280 px in light and dark themes for sideways scrolling, unnamed controls, phone touch targets under 44 px and a missing focus ring on the first tab stops. It writes `test-results/a11y-audit.txt` and fails on any finding.
- Defects found on the first run (phones only): Discover row titles 24 px tall; My Jobs "Swipe jobs", "Find matching jobs" and "View original employer posting" links 20 px; Settings "Open AI studio" 20 px. All fixed with phone-only min-height rules. No overflow, unnamed control or missing focus ring was found in either theme.
- Verification: lint and typecheck pass; build passes; `npm run test:browser` 61/61 with an empty audit. Unit tests unchanged since Phase 7 (CSS and test script only). Not checked: colour contrast (existing tokens, no automated contrast check here) and 200% zoom.
- Carryover: Phase 9. Its release steps (9.3) and repo tidy-up (9.5) need the owner; 9.1, 9.2 and 9.4 can run.

## 2026-11-30 — Phase 10 — Public front page

- State: Done locally, except the video (F1). Branch `phase-10-front-page` (stacked on Phase 9), not pushed.
- Work: signed-out visitors to the hosted site get the approved front page at `/`; everyone else goes to Discover. Ported from `docs/design/front-page-preview.html`: same markup (served as static trusted HTML), same animation script, CSS scoped under `.front-page`, Inter self-hosted for this page only. Removed until decided: the hot-linked stock video (F1, so the gradient fallback shows) and the startups section (until Phases 11–12).
- Verification: `npm test` 224/224, lint and typecheck pass, build passes, `npm run test:browser` 62/62. New check: `/` signed out, no overflow at 1440 and 390 px, no startups section, no video source, Create account shown, reduced motion lands on the final frame. Screenshots `test-results/front-page-1440.png` and `-390.png` match the reference layout. LCP on a phone profile was not measured.

## 2026-11-30 — Autopilot stopped — what I need from you

- Why I stopped: everything that remains needs you. Phases 1–8 and 10 are done locally on stacked branches `phase-1-navigation` → … → `phase-10-front-page` (nothing pushed). Phase 9's release steps are a push, deploy and production migration. Phases 11–14 add a shared company database and depend on S1–S4 (shared AI, storage headroom, background processing, opening to all users); building tables before S2 would grow a database that is already near its storage budget.
- Please decide or do:
  1. **Review and push** the branch stack, or tell me how you want it merged (one PR per phase, or squashed).
  2. **2.6**: from the Neon and Vercel dashboards, tell me provider, region, pooled yes/no and autosuspend (steps are in the Phase 2 entry). Never the URL.
  3. **9.3 release**: OK to deploy, then run migrations `202611290001_catalog_facets` and `202611290002_saved_searches` on production, then `scripts/backfill-catalog-facets.ts --execute` against production (it stops at 92% of the storage budget).
  4. **F1**: owner footage or a licensed clip for the front page video, or keep the gradient.
  5. **S1–S6** for the startup track (Phases 11–14).
  6. **9.5** repo tidy-up: OK to move the old handoff files into `docs/archive/`?
- Open items you can schedule: 6.8 (add job by URL, Quick Browse, tracker URL and follow-up date, Removed list in My Jobs), then 6.7 redirects; 8.3 a real screen-reader pass; 4.1 extractor gaps (feed remote flags, "without employer sponsorship" phrasing).
- For screen-by-screen review: Discover header and filter bar, row density, My Jobs tabs and action panel, preparation progress summary and manual steps, front page without video.
- To resume: run the same autopilot prompt. Local test runs need `npm run db:start` and `DATABASE_URL` pointing at 127.0.0.1:54329.

## 2026-11-30 — Owner decisions — "finish all"

- State: Owner decisions recorded; autopilot can resume.
- Revision: `phase-10-front-page` at `267a70d`, working tree clean before this edit.
- Work:
  - A review of `870182c` found three Phase 10 problems, all confirmed in the code: the phone wordmark renders at half size (nested `:root` inside the scoped stylesheet), the copy claims unshipped features (outreach approval, form filling for public users, gaps in For you), and nothing tests signed-in `/`. Added as task 10.6.
  - The owner asked autopilot to finish everything and decided: release approved, with merge, push, deploy, production migrations and backfill (with additive-migration, rollback-point, green-checks and smoke-test conditions); F1 keep the gradient; S1–S5 free defaults; S6 still open. Details and run order: "Owner decisions — 2026-11-30" in `phase.md`.
  - The push/deploy stop rule now defers to that section.
- Verification: Docs only.
- Carryover: Run the autopilot prompt. Order: 10.6 → 6.8 → 6.7 → release 1 → Phases 11–13 → release 2 → final status. Still the owner's: 2.6, 8.3, 9.5, S6.

## 2026-11-30 — Phase 10.6 and Phase 6 (6.8, 6.7) — Review fixes and one My Jobs

- State: Complete. 10.6 on `phase-10-front-page` (`a6c0a86`); 6.8 + 6.7 on `phase-6-legacy-actions` (`f75e944`), stacked on top.
- Work:
  - 10.6: phone wordmark keeps its size, front-page claims match what ships, signed-in `/` goes to Discover (tested).
  - 6.8: My Jobs gains a Removed tab, the tracker's application link and follow-up date, "Track application" (starts a Preparing record, like the old library's Prepare), Quick Browse keys (↑/↓, `s` save, `x` skip; ignored while typing) and search on every tab (title, employer or place). "Add job by URL" never existed (that field was a URL filter).
  - 6.7: `/saved`, `/jobs`, `/applications`, `/queue` (and `?state=`) redirect to My Jobs tabs, keeping query params. Old library, tracker list and queue view deleted; links point at My Jobs. Not carried over: the library's separate location box and status dropdown, and the queue's "Undo last decision" (Swipe still has undo).
- Verification: `npm test` 225/225; lint, typecheck, build, `check:secrets` pass; `test:browser` 64/64 (browser checks rewritten for My Jobs, including the phone first-row position after laying Verdict/Order side by side), `test:workspace` 14/14, `test:filling` pass, `test:migration` pass.
- Carryover: release 1.

## 2026-11-30 — Release 1 — Pushed, not deployed

- State: Incomplete. GitHub only; production is unchanged.
- Revision: `main` fast-forwarded to `8e8abb0` and pushed with all phase branches. GitHub CI run 46312838220 green.
- Work: Nothing deployed. The live site still shows the old sign-in page. No rollback point (deployment ID plus Neon PITR time) recorded, no production migrations (`202611290001_catalog_facets`, `202611290002_saved_searches`) run, no backfill, no hosted smoke checks.
- Why: Production migrations must run before the new build is promoted, and running them needs the hosted database config in `.env.hosted`. Loading that file is outside what autopilot may do (never read `.env` files), and the tool permission check refused it.
- Carryover: See the stop entry at the end of this file.

## 2026-11-30 — Phase 11 — Shared company database and discovery sources

- State: Complete locally. Branch `phase-11-companies` (`e1827fe`, then `4a1d61f` formatting), stacked on `main`; not pushed.
- Work: Additive migration `202611300001_companies` (Company, CompanyFact, CompanySignal, CompanySource, CompanyMerge, CompanyProviderState, BackgroundJob). `src/lib/companies/`: domain canonicalisation, a public-page fetcher with an SSRF guard (public IPs only, ports 80/443, 2 checked redirects, 512 KB, 8 s, robots.txt), rules-only fact extraction with source quotes (S1), storage cap `COMPANY_STORAGE_CAP_MB` (default 25) that also stops at 92% of the database budget (S2), merge and undo, a leased job queue run by the catalog cron (S3), owner-only access via `STARTUP_MODE` (S4), public pages only (S5). API `/api/companies`; catalog refresh gains `mode=companies` (non-fatal step in `catalog.yml`). Sources noted in `docs/startup-sources.md`. Measured about 1.5 KB per company.
- Verification: `tests/companies.test.ts` 10/10, lint and typecheck pass.
- Carryover: Phase 12.

## 2026-11-30 — Phase 12 — Startup matching and the Startups screen

- State: Complete locally. Branch `phase-12-startup-matching`, stacked on Phase 11; not pushed.
- Work:
  - Additive migration `202611300002_startup_matching`: StartupProfile, CompanyMatch, CompanyDecision, all private per account.
  - 12.1: an optional startup profile (LinkedIn, GitHub and portfolio links, with CV links offered as suggestions only; preferred and excluded industries; stages; languages; time-zone window). Matching also reads Profile, job preferences and confirmed application facts. Owner-only per S4.
  - 12.2–12.3: a deterministic score with cited reasons, gaps and uncertainties, plus four opportunity labels. Hard constraints filter or cap; preferences only rank. Matches are stored per account and recomputed when the profile, a company or the six-hour window changes.
  - 12.4: Discover → Startups with ten filters and a company detail panel (what they build, why you fit, gaps, openings, sponsorship, uncertainties, signals, next step, source links and checked dates). The screen loads as its own chunk so the job list isn't slowed.
  - 12.5: Save and Dismiss; saved companies appear in My Jobs → Saved.
  - 12.6: loading, empty (no profile, no matches), error and "source no longer available" states.
  - Review fixes:
    - Preferring remote no longer filters; only strict remote does.
    - Region checks ignore not-authorised countries and return "unknown" for unplaceable places such as "Remote".
    - Concurrent refreshes no longer collide.
    - Industry keywords "players" and "delivery" removed.
    - Added error messages for the Phase 11–12 codes.
- Not used yet: languages, time-zone window and salary are collected but don't affect the score, because rules-only company data (S1) has no time zone, language or salary facts. Stage is rarely known for the same reason.
- Verification:
  - `npm test` 234/234; lint, typecheck, build and `check:secrets` pass.
  - `test:browser` 65/65 (new: owner sees Startups with an honest empty state, a second account gets 403 from `/api/companies`, and the Startups screen passes the 320–1280 px audit in both themes).
  - `test:workspace` 14/14, `test:filling` and `test:migration` pass.
- Needs your review: the Startups placement in Discover's switch (12.4 asks for a screen-by-screen confirmation).
- Carryover: release 1, then Phase 13.

## 2026-11-30 — Autopilot stopped — release 1 needs you

- Why I stopped: the run order puts release 1 before Phase 13, and I can't finish release 1. The new code needs production migrations `202611290001_catalog_facets` and `202611290002_saved_searches` before it's deployed, or Discover breaks. Running them (`scripts/migrate-hosted.mjs`) needs the hosted database settings, which only exist in `.env.hosted`. I'm not allowed to read or load `.env` files, and the tool permission check refused it. Deploying without the migrations would break a core path, so I didn't deploy. Production is unchanged: no rollback point was needed or recorded.
- Branches waiting: `main` at `8e8abb0` (pushed, CI green); `phase-11-companies` and `phase-12-startup-matching` stacked on top, local only.
- What I need from you (pick one):
  1. **Run release 1 yourself**, in this order:
     1. Note the current production deployment ID (Vercel) and the time, as the Neon point-in-time restore point.
     2. With the hosted settings loaded, run `node scripts/migrate-hosted.mjs` (both migrations only add columns and tables).
     3. Deploy `main` (`8e8abb0`) to production.
     4. Run `scripts/backfill-catalog-facets.ts --execute` against production (it stops at 92% of the storage budget).
     5. Run `scripts/smoke-hosted.mjs`.
     6. Tell me the results and I'll record them.
  2. **Or allow me to load `.env.hosted`** for those steps only. Say so in the prompt, and I'll do them, record the rollback point and roll back if a smoke check fails.
- After release 1: autopilot continues with Phase 13 (contacts, outreach drafts with your own AI key, tracking, copy/export only), then release 2. Release 2 adds migrations `202611300001_companies` and `202611300002_startup_matching` (new tables only) and will need the same hosted access.
- Still yours: 2.6, 8.3, 9.5, S6, and the Startups placement review.
- To resume: run the autopilot prompt. Local tests need `npm run db:start`.

## 2026-11-30 — Release 1 — Deploy

- State: Rolled back and stopped. A smoke check failed, so production is back on the old deployment.
- Rollback point (recorded 2026-11-30T09:43Z, before migrating):
  - Database: Neon branch `before-release-1` (created by the owner).
  - App: production deployment `dpl_HoTfrVCDUfLz6TPkEW73BNc9545D` (aliases `jobcompass-chi.vercel.app`, `jobcompass-haze-6576.vercel.app`).
- What happened, in order:
  1. **Migrations:** `scripts/migrate-hosted.mjs` succeeded on the second try outside the command sandbox, which blocks Postgres connections. My mistake: I ran it from `phase-12-startup-matching`, so besides `202611290001_catalog_facets` and `202611290002_saved_searches` it also applied `202611300001_companies` and `202611300002_startup_matching`. All four only add tables or columns. The old and release 1 code ignore them, so no database rollback is needed. Release 2's migrations are therefore already on production.
  2. **Deploy:** `main` `8e8abb0` from a clean worktree, using the pinned Vercel CLI 64.7.0 and the existing login. Became `dpl_HimHv4QtprCVsEh7qcaoieXHDFUj` (Ready, production aliases).
  3. **Backfill:** `scripts/backfill-catalog-facets.ts --execute` started. I stopped it during the rollback; its progress wasn't captured. It works in batches and is safe to re-run, and it only fills the new facet columns.
  4. **Smoke:** `scripts/smoke-hosted.mjs` passed the front page (updated for Phase 10: `/` now shows the front page instead of redirecting), the sign-in screen, anonymous 401s and closed registration. It then **failed at owner sign-in: 401 instead of 200** (line 79).
  5. **Rollback:** `vercel rollback` to `dpl_HoTfrVCDUfLz6TPkEW73BNc9545D` succeeded, and the production alias was confirmed on it.
- Likely cause: the "Initial password" in `.owner-login.txt` no longer signs in, for example because it was changed after setup. I didn't open that file. The same check would fail against the old deployment too, so it probably isn't a regression in release 1, but the rule says roll back and stop.
- 2.6 (from the migration output): database region `ap-southeast-1`. The migration connection is not pooled (no `-pooler`). The script prefers the unpooled URL, so whether the app's own connection is pooled isn't shown.
- Note: Prisma's CLI printed "Environment variables loaded from .env". Prisma reads `.env` by itself when the migration script runs it. Values from `.env.hosted` take precedence, and nothing was printed.
- What I need from you:
  1. Make the smoke sign-in work: update `.owner-login.txt` so its "Initial password" line is the current owner password, or reset the owner password to it (`scripts/reset-owner-password.ts`).
  2. Say "retry release 1". I'll redeploy `8e8abb0` (migrations are done), re-run the backfill and the smoke checks, and roll back again if anything fails.
  3. Before release 2: create the Neon branch `before-release-2`. Its migrations are already applied, so release 2 is only a deploy, backfill-free.
- Next after that: Phase 13, then release 2.
- **Retry (same day):** promoted `dpl_HimHv4QtprCVsEh7qcaoieXHDFUj` (the `8e8abb0` build) to production. Smoke failed again at owner sign-in (401, line 79), so I rolled back to `dpl_HoTfrVCDUfLz6TPkEW73BNc9545D` again (confirmed). The backfill wasn't run. Likely cause, found in the script without opening the login file: it captured the password with `(.+)$`, which keeps a trailing carriage return when the file has Windows line endings. `scripts/smoke-hosted.mjs` (local only, git-ignored) now trims the email and password. If the password itself is wrong, this won't help.
- To continue: say "retry release 1" again. I'll promote, smoke first, then backfill.
- **Second retry — released.** The owner supplied the current password in chat. The smoke script now takes it from `SMOKE_OWNER_PASSWORD`, set for that one command only and never stored or printed. Steps:
  1. Promoted `dpl_HimHv4QtprCVsEh7qcaoieXHDFUj` (`main` `8e8abb0`) to production.
  2. `smoke-hosted.mjs` passed every check: front page, sign-in screen, anonymous denial, closed registration, owner login, private-data reads, usage/settings, CSRF rejection, session revocation.
  3. Ran `backfill-catalog-facets.ts --execute`: 26,543 catalog rows updated, `done: true`.
- State: **Release 1 complete.** Production runs `8e8abb0`. Rollback point unchanged: `dpl_HoTfrVCDUfLz6TPkEW73BNc9545D` plus Neon branch `before-release-1`.
- For the owner: the password was shared in chat, so consider changing it, and update `.owner-login.txt` so future smoke runs don't need the override.

## 2026-11-30 — Phase 13 — Contacts, outreach drafts and tracking

- State: Complete locally. Branch `phase-13-outreach`, stacked on Phase 12; not pushed.
- Work:
  - Additive migration `202611300003_outreach` adds four tables. CompanyContact is shared; Outreach, OutreachEvent and OutreachDraft are private per account.
  - 13.1 contacts, from public pages only (S5):
    - Sources: Person entries in the structured data (JSON-LD) of the company's homepage, careers page and one linked team or about page, plus role mailboxes (`jobs@`, `careers@`, `hello@`…) that the company publishes on its own domain.
    - Emails on other domains and personal `mailto:` links are dropped. Nothing is guessed. Emails are labelled "published".
    - Contacts are ranked by role against the person's job function; founders aren't preferred for the title alone.
    - With no published email, the panel links the careers page or an opening instead.
    - Contacts count toward the company storage cap.
  - 13.2 drafts:
    - Each draft is one explicit request with the person's own AI key: one AI request at a time, counted in the same daily limit as the other AI features, and never retried automatically. A repeated request key returns the stored result.
    - The model sees only Profile and CV facts plus sourced company facts and openings. Crawled text is passed as data.
    - Checks reject uncited paragraphs, numbers not in the evidence, claimed product use, implied prior relationships and placeholders. A rejected draft is recorded with its reason.
    - Actions: write, regenerate, shorter, warmer, more formal, more direct, manual edit (a new revision, which clears approval), approve (stores a hash of the exact text) and reject.
  - 13.3 tracking: the ten states with timestamped events, per company and contact.
  - 13.4: Copy any draft. "Open in your mail app" appears only for an approved draft to a published email. "I sent it" is manual. Nothing sends.
- Deviation: the drafts don't reuse `AiGeneration`/`DocumentDraft`, because both require a `Job` row. Reusing them would have meant fake jobs in My Jobs. `OutreachDraft` copies their revision and approval fields and reuses the same model adapter, one-at-a-time rule and daily limit. `Application`/`ApplicationEvent` aren't reused for the same reason.
- Not covered: recruiter names on ATS pages (the catalogue doesn't store them) and a team page without structured data (a free-text name guess would be unreliable).
- Verification:
  - `npm test` 238/238. New tests: contact extraction, role ranking, each draft check, a crawled prompt-injection case, and a two-account journey (draft → failed checks → draft → edit → approve → manual Sent; the second account can't read, edit, approve or rewrite the first account's drafts).
  - Lint, typecheck, build and `check:secrets` pass.
  - `test:browser` 65/65. A fictional company is seeded; the owner saves a startup profile, opens the match, sees the published contact and tracks a status.
  - `test:workspace` 14/14, `test:filling` and `test:migration` pass.
  - One Phase 11 test ("submissions are rate-limited…") failed once in a full run and passed in two reruns and alone. It's timing-sensitive; carried over.
- Carryover: release 2. It needs the Neon branch `before-release-2` first.

## 2026-11-30 — Autopilot paused — release 2 needs a Neon branch

- Why I stopped: the owner asked me to stop before release 2 so they can create the Neon branch `before-release-2`.
- Ready to release: `phase-13-outreach` at `5e72213` (Phases 11–13 stacked on `main` `8e8abb0`). All local checks pass. Nothing pushed yet.
- Release 2 plan, once the branch exists:
  1. Record the rollback point: `before-release-2` plus the production deployment ID (currently `dpl_HimHv4QtprCVsEh7qcaoieXHDFUj`).
  2. Fast-forward `main` to `5e72213`, push `main` and the phase branches, and wait for green CI.
  3. Run `migrate-hosted.mjs`. Only `202611300003_outreach` is new; the Phase 11–12 migrations were applied during release 1. All are additive.
  4. Deploy `main`.
  5. Run `smoke-hosted.mjs`, rolling back to the recorded deployment if any check fails. No backfill is needed for release 2.
- What I need from you:
  1. Create the Neon branch `before-release-2`.
  2. Say "go release 2". If `.owner-login.txt` still has the old password, give the smoke password again or update the file.
- After release 2: the final status entry. Still yours: 8.3, 9.5, S6 (Phase 14 stays blocked), the Startups placement review, and whether the app connection is pooled (2.6: region `ap-southeast-1`, migration connection unpooled).

## 2026-11-30 — Release 2 — Phases 11–13

- State: Complete. Live in production.
- Rollback point (recorded 2026-11-30T12:18Z, before any change):
  - Database: Neon branch `before-release-2` (`br-silent-pine-b3u7hrwf`), project `jobcompass-db` (`lucky-firefly-27292288`, `aws-ap-southeast-1`). Created from `main` (`br-muddy-rain-b3244vqb`) at LSN `3/1BF89AF0`, with no compute.
  - App: production deployment `dpl_HimHv4QtprCVsEh7qcaoieXHDFUj` (`main` `8e8abb0`).
- Note: the project has no `before-release-1` branch, so release 1's database rollback reference isn't available. `before-release-2` already covers the state after release 1.
- Steps:
  1. The pre-change smoke check failed on the old password. After the owner updated `.owner-login.txt`, it passed against release 1.
  2. Fast-forwarded `main` to `ac14ada` and pushed `main`, `phase-11-companies`, `phase-12-startup-matching` and `phase-13-outreach`. GitHub CI run 46419532827 passed on `ac14ada` (no reruns needed).
  3. `migrate-hosted.mjs` applied `202611300003_outreach`. The Phase 11–12 migrations were already applied during release 1.
  4. Deployed `main` from a clean worktree as `dpl_BY88E1aHQgxhYVrCd2vE8gXKdb35` (Ready; owns `jobcompass-chi.vercel.app`).
  5. `smoke-hosted.mjs` passed every check against the new deployment.

## 2026-11-30 — Final — The "finish all" run is done

- What's live: production runs `main` at `ac14ada` (Phases 1–13) as deployment `dpl_BY88E1aHQgxhYVrCd2vE8gXKdb35` on `jobcompass-chi.vercel.app`. The database has all 25 migrations, and the catalogue facets were backfilled during release 1.
- Rollback references:
  - App: `dpl_HimHv4QtprCVsEh7qcaoieXHDFUj` (release 1, `8e8abb0`), then `dpl_HoTfrVCDUfLz6TPkEW73BNc9545D` (before release 1). Roll back with `vercel rollback <id>` using the pinned CLI 64.7.0.
  - Database: Neon branch `before-release-2` (`br-silent-pine-b3u7hrwf`). There is no `before-release-1` branch in the project. Every release 1–2 migration only adds tables or columns, so the older deployments still run on today's database.
- Branches on GitHub: `main` = `phase-13-outreach` = `ac14ada` plus this status commit; earlier phase branches are pushed and unchanged.
- Waiting for you:
  1. **Startups visibility:** Startups and outreach are owner-only (`STARTUP_MODE` unset means owner). Do a screen-by-screen review of the Startups view and its place in Discover's switch (12.4). Opening it to everyone means setting `STARTUP_MODE=all`, a hosted env change only you can make.
  2. **2.6:** the region is `ap-southeast-1` and the migration connection is unpooled. Whether the app's own connection is pooled, and the autosuspend setting, are still to be read from the Neon or Vercel dashboard.
  3. **8.3:** a real screen-reader pass of the critical path.
  4. **9.2:** a preview check of the full journey on a hosted preview.
  5. **9.5:** OK to move the old handoff files into `docs/archive/`?
  6. **S6:** mailbox choice for Phase 14 (approved email sending). It stays blocked until then.
  7. **Security:** GitHub reports one moderate Dependabot alert on `main`. I didn't check or change dependencies.
  8. **Password:** an earlier owner password was shared in chat. If it's still in use anywhere, change it.
- Known gaps:
  - Outreach drafts haven't been tried with a real AI provider; the tests use stand-ins.
  - Startup ranking was checked on fixtures, not real company data.
  - Languages, time-zone window and salary are collected but don't affect the score.
  - One Phase 11 test is timing-sensitive (failed once locally; CI passed).
  - `scripts/smoke-hosted.mjs` is git-ignored. Its local changes (front-page check, credential trim, `SMOKE_OWNER_PASSWORD` override) exist only on this machine.
- Autopilot stopped: everything that can be finished without you is done.

## 2026-12-15 — Follow-up — Why Startups is empty in production

- State: Code done, pushed, **not deployed**.
- Finding: since release 2, every catalog run ends its companies step with `seeded: 0`, and catalogue expansion reports `capacity_paused`. The database is at its storage budget, so the S2 rule (company data never grows past 92% of the budget) blocks every company write. Production Startups stays empty until there's room.
- Work:
  - The cron tick now returns `paused: "company_storage_full"` instead of a silent 0.
  - Startups shows "The company database is at its storage limit…" instead of "No companies match" when this is the cause.
  - Search placeholder shortened to "Company or product".
  - `scripts/browser-release.mjs` accepts `BROWSER_CHECK_PORT` (default 3000).
- Verification: `npm test` 238/238 (the storage-cap test now checks the tick reports the pause), lint, typecheck, build, `check:secrets`, and `test:browser` 65/65 on port 3107.
- Needs you:
  1. **Room for companies** (S2 is your decision). Options:
     - lower `CATALOG_DATABASE_BUDGET_MB` or `CATALOG_MAX_JOBS` so the catalogue leaves headroom below 92%;
     - raise the database plan (paid);
     - or allow companies a reserved few MB past the stop.
     About 200 companies need roughly 0.3 MB.
  2. **Deploy:** these changes are on `main` but not live. Say "deploy" and I'll follow the usual release steps; no migration is needed.

## 2026-12-15 — Follow-up — Company storage reserve and catalogue compaction

- Owner decision: reserve a slice for companies below the S2 line. The S2 92% rule is unchanged.
- Code:
  - `catalogBudget()`: the catalogue's own budget is 92% × budget − `COMPANY_STORAGE_RESERVE_MB` (default 10). At 450 MB that's 404 MB, leaving the companies 404–414 MB.
  - The job cap now comes from the measured ~8 KB per job (CatalogJob with its TOAST and indexes), not 7 KB. At 450 MB that's 49,676 jobs.
  - Catalogue file-room and expansion admission checks use the catalogue budget.
  - Tests:
    - the reserve sits below the 92% line;
    - a catalogue over its cap trims its oldest unreferenced jobs, keeps the referenced ones, and company writes are then allowed.
- Why a one-time compaction was needed: deleting jobs doesn't shrink the database file, and the S2 check measures the file.
- Production compaction (`scripts/compact-catalog.ts`, run 2026-12-15 14:47–14:49Z):
  - Backup first: `.release-backup/prod-2026-12-15.ndjson.gz` (gitignored), 105,816,776 bytes, SHA-256 `8e9c95ed979e8712a246f99037bb3edb0d1f5d40d76f0357eaceac88845639e8`. One snapshot of 50 tables, with a manifest of counts and md5s. Restoring it locally reproduced every table exactly.
  - Rehearsed twice on that restore. The first version also rewrote TOAST values; that made TOAST grow (187 → 192 MB), because Postgres appends rewritten values at the end of the file and never reuses single-chunk holes. The step was dropped.
  - Final steps:
    - retention prune to the new cap: 325 retired jobs and 5,409 global overflow; batches of 500, `lock_timeout` 5s, `statement_timeout` 30s;
    - VACUUM;
    - `REINDEX CONCURRENTLY` on all 8 indexes.
  - Results:

    | | Before | After |
    |---|---|---|
    | Database file | 443 MB | 397 MB |
    | CatalogJob | 424.2 MB | 378.1 MB |
    | Indexes | 125.7 MB | 79.5 MB |
    | Jobs | 55,556 | 49,822 |
    | Company tables | 0.2 MB | 0.2 MB |

  - Checks: the 231 jobs that user data refers to had the same count and md5 before and after. None of the other 49 tables changed.
  - Connection note: from this network, Prisma's first connect to Neon sometimes fails ("can't reach"), so the script retries a read-only `SELECT 1` up to 5 times before doing anything.
- Release (2026-12-15):
  - Rollback point: `dpl_BY88E1aHQgxhYVrCd2vE8gXKdb35`. Database: the backup above. No migration.
  - Steps:
    1. CI run 49568103401 passed on `b0566dd`, with `check:secrets`, lint and build passing.
    2. Deployed `main` `b0566dd` from a clean worktree as `dpl_3jZ7p4nj25yUk1YDZFs5LEsEk5LD`, which now serves `jobcompass-haze-6576.vercel.app`.
    3. `smoke-hosted.mjs` passed. The local-only script has an optional `SMOKE_STARTUPS=true` check of the owner's Startups list.
    4. Triggered one catalogue run (49571141162, success). Companies `seeded: 200`, the first non-zero result since release 2. Expansion still reports `capacity_paused`, as expected at the new job cap.
  - Startups for the owner: 68 matches from 200 companies, with no storage-full notice.
  - Final sizes (read-only):

    | | Size |
    |---|---|
    | Database file | 407.7 MB |
    | CatalogJob | 388.9 MB (49,822 rows, 49,043 active) |
    | Company tables | 0.5 MB, 200 companies |

    The catalogue run's job updates added about 11 MB, which puts the file above the 404 MB job budget, so job inserts pause, but still below the 414 MB company stop.
- Watch: if routine job updates keep growing the file toward 414 MB, company writes stop again. The startups empty state and the cron's `paused: "company_storage_full"` will show it. The fix then is another compaction run, or a larger budget.

## 2026-12-15 — Follow-up — Catalogue runs no longer grow the search index

- Finding (read-only on production): the ~11 MB from one run with no new jobs was all in the full-text GIN index (about 70 → 80.3 MB). Heap and TOAST didn't change. Of 918 row writes in the 3 hours around that run:
  - 633 were **closures** (`active` set to false). `active` is in 4 B-tree indexes, so each closure was a non-HOT update and added a full set of search-index entries, for rows that `pruneCatalog` deleted minutes later in the same run.
  - 285 were genuine content changes. The upsert already skipped unchanged rows (hash and version guards), and the hash covers only the parsed job content.
- Fix (`680ec3d`):
  - Closed jobs that nothing refers to are deleted at publish time, using the same reference checks as retention. Referenced ones are still marked inactive.
  - The upsert keeps the stored `description` and `location` when they're unchanged. Reassigning an equal value would rewrite its TOAST copy and block a HOT update.
  - The frequently updated columns (`lastChangedAt`, the facet and skill hashes) stay unindexed.
- Tests:
  - closure deletes unreferenced jobs and keeps referenced ones inactive;
  - a republish rewrites no unchanged row (same `xmin`);
  - a change elsewhere keeps the same TOAST chunk.
- Checks:
  - unit tests 242/242;
  - lint, `check:secrets` and build pass;
  - browser suite 65/65 (the first run hit a `TimeoutError`; the rerun passed);
  - CI run 49584233841 passed.
- Release: rollback point `dpl_3jZ7p4nj25yUk1YDZFs5LEsEk5LD`. Deployed `680ec3d` as `dpl_4Jr4wm5J4CHv5Exp4NVtHivXbfsC`. Smoke passed, and the owner's Startups list shows 68 matches.
- Baseline before the next runs (16:07Z):

  | | Size |
  |---|---|
  | Database file | 407.9 MB |
  | TOAST | 237.2 MB |
  | Search index | 80.3 MB |
  | Heap | 55.7 MB |

- Note: the safety check blocked triggering catalogue runs from this session, so the three-run measurement waits for scheduled runs (about two a day).

## Entry format for later sessions

```markdown
## YYYY-MM-DD — Phase X — Short session title

- State: In progress, blocked, or complete
- Revision: Checkout, branch and commit or working-tree state
- Work: Changes made, important choices and files or routes affected
- Verification: Commands, environment, results and links to evidence
- Carryover: Remaining acceptance criteria, blockers and next concrete step
```
