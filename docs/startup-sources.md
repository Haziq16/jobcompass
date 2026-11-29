# Startup company sources

How JobCompass finds companies for startup discovery (Phase 11.3), and which sources were checked before being enabled. Owner decisions: S1, no shared AI key, so facts come from rules only; S5, public pages only, with no paid contact provider.

## Enabled

| Source | What it gives | Terms | Cost | Limits | Reliability |
| --- | --- | --- | --- | --- | --- |
| Job catalogue employers (`catalog`) | Company name, its job board, live vacancies | Our own catalogue of public employer boards | Free | No outside requests | High: vacancies come from the employer's own board |
| Company URL submitted by a user (`manual-url`) | Homepage and careers-page facts (JSON-LD, meta tags, careers links, ATS boards, stated sponsorship or remote policy) | Public pages only. Respects robots.txt. Reads at most the homepage plus the careers page, ≤ 512 KB each, 8 s timeout, no logins | Free | 10 submissions per account per day; one refresh per company per hour | Varies: only what the company's own pages state |

ATS boards found on a company site (Greenhouse, Lever, Ashby, Workable, Recruitee) become catalogue candidates. The catalogue expansion validates a board before any of its jobs are shown.

## Evaluated, not enabled

| Source | Finding | Why not enabled yet |
| --- | --- | --- |
| Hacker News "Who is hiring" (official HN API, `hacker-news.firebaseio.com`) | Free, public, no key. One monthly thread with hundreds of free-text posts | Posts are free text. Parsing them by rule alone (S1) produces many wrong company/role pairs. Worth adding once an extractor is tested against labelled posts |
| Accelerator directories (for example public batch pages) | Public lists of companies with short descriptions | Each site has its own terms and layout, and some disallow automated access in robots.txt or their terms. Each one needs its own review |
| Investor portfolio pages | Public company lists | Same as accelerator directories: per-site terms and layouts, often thin facts |
| Funding and news feeds | Funding dates and amounts | The free feeds found are aggregator summaries with unclear reuse terms. Paid feeds are out of scope (no payments) |

## Excluded

LinkedIn, Glassdoor and Wellfound scraping: blocked by access controls and terms of service.

## Operations

`scripts/measure-companies.ts` prints storage (bytes per company, cap use), stale facts, source and provider failures and job errors. It reports counts and error codes only, never page contents, URLs or account IDs. AI calls are zero by design.

Storage (S2): company tables are capped by `COMPANY_STORAGE_CAP_MB` (default 25 MB), and they stop growing once the database passes 92% of the catalogue budget.
