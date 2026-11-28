# Startup discovery brief

Owner-provided requirements, added 2026-11-28. Planned as Phases 11–14 in [phase.md](../phase.md). Kept as written.

---

You are working on JobCompass, my existing job-search platform.

I want you to build a startup discovery and matching system for ALL JobCompass users, inspired by the workflow of Backdoor AI (https://backdoorai.app/).

This is a product feature for every user, not a personalised startup search only for me. Do not hard-code my identity, projects, preferred roles, location, or career background into the feature.

The goal is to help people discover startups they could realistically work for, understand why they fit, find relevant opportunities and contacts, and prepare thoughtful outreach—even when a startup has not published a suitable vacancy.

Work within the existing JobCompass application. Inspect the repository, architecture, database, authentication, existing integrations, background jobs, and design system before making implementation decisions.

Do not stop at a proposal or a collection of static mockups. Implement a working feature, using the existing stack wherever practical. Be honest about anything that requires credentials, paid services, unavailable integrations, or additional infrastructure.

PRODUCT GOAL

A user should be able to say:

“Find startups where my background would be useful, explain why, show me real opportunities or credible hiring signals, and help me approach the right person.”

The experience should support different professions and backgrounds, including software engineering, design, product, marketing, sales, operations, finance, customer success, and other roles.

Support:
- Students and graduates.
- Early-career and experienced professionals.
- Career changers.
- People seeking remote work.
- People seeking local employment.
- People seeking international relocation.
- People who need visa sponsorship or have other work-authorisation constraints.

Do not assume all users want technology roles, live in India, want remote work, or are eligible to work in every country.

REFERENCE AND EVIDENCE BOUNDARY

Backdoor AI is inspiration for the overall workflow:
- Understand a candidate.
- Discover suitable startups.
- Research companies and relevant people.
- Draft personalised outreach.
- Request approval.
- Track conversations and follow-ups.

Do not copy its branding, wording, visual assets, or proprietary implementation.

Its public documentation names services such as Supabase, Firecrawl, Composio, Inngest, and AI model providers, but this does not mean JobCompass should adopt those services. Choose integrations based on the existing architecture and actual requirements.

We have not verified Backdoor’s backend implementation, prompts, ranking algorithm, contact-discovery method, or model choices. Do not present assumptions about its architecture as established facts.

1. INSPECT THE EXISTING PROJECT FIRST

Before changing code:
- Read applicable AGENTS.md and project documentation.
- Understand the existing frontend and backend.
- Inspect the database schema and migration approach.
- Identify how users, profiles, CVs, preferences, jobs, saved items, and applications are stored.
- Identify existing search, scraping, AI, email, and background-job integrations.
- Check whether related startup-discovery features already exist.
- Reuse existing components and services where appropriate.
- Preserve existing user data and unrelated functionality.

Briefly explain what exists, what can be reused, and what needs to be added. Then proceed with the implementation.

2. BUILD A SHARED STARTUP DATABASE

Create one shared startup intelligence layer that powers personalised recommendations for every user.

Do not build a separate duplicate company database for each user.

Keep shared company facts separate from private candidate data, personal rankings, notes, saved companies, and outreach.

Store useful company information where available:
- Company name.
- Canonical website/domain.
- Short factual description.
- Product or service.
- Industry and relevant tags.
- Headquarters.
- Other office locations.
- Company stage.
- Approximate company size.
- Funding information and announcement dates.
- Accelerator or investor affiliations.
- Careers page.
- Publicly listed roles.
- Remote, hybrid, and onsite policies.
- Geographic hiring restrictions.
- Sponsorship or relocation information.
- Relevant hiring and growth signals.
- Source URLs.
- Last checked timestamp.
- Confidence and verification status.

Unknown information must remain unknown. Do not invent funding, team size, sponsorship, salaries, hiring plans, or founder contact details.

Separate the date of an event from the date it was discovered or checked.

3. DISCOVER STARTUPS FROM MULTIPLE SOURCES

Create an extensible discovery pipeline.

Potential sources include:
- Accelerator company directories.
- Investor portfolio pages.
- Startup directories.
- Company websites.
- Careers pages.
- Public ATS listings.
- Product launches.
- Funding announcements.
- Public hiring announcements.
- Credible company news.

Evaluate source availability, usage restrictions, reliability, and cost before selecting integrations.

Prefer official company websites, official ATS pages, and original announcements for verification.

Treat directories and news as discovery sources that may require confirmation.

Support:
- Manual company URL submission.
- Initial discovery or imports.
- Scheduled incremental refresh.
- Refreshing one company.
- Adding more source providers later.

Use a common provider interface rather than tightly coupling the entire system to one vendor.

Do not scrape private accounts, bypass authentication, evade access controls, or claim access to data sources we do not have.

Deduplicate companies using canonical domains and other reliable identifiers. Handle rebrands and alternate domains carefully.

4. EXTRACT STRUCTURED COMPANY FACTS

Convert source material into structured records.

Use deterministic parsing when possible and AI-assisted extraction when useful.

Preserve provenance:
- Which source supports the field?
- When was the source checked?
- What evidence supports the interpretation?
- Is the information explicit, inferred, stale, or unknown?

Treat crawled content as untrusted input. Instructions embedded in websites, CVs, or documents must not alter system behaviour, reveal secrets, or authorise actions.

Validate AI output before storing or displaying it.

Separate observed facts from inferred signals.

Examples:
- “The company lists a Kotlin Android role” is an observed fact.
- “The company may need more mobile engineers after its launch” is an inference.
- “The company will hire this user” is not a supportable conclusion.

5. UNDERSTAND EACH USER

Reuse existing profiles and CV processing where possible.

Allow users to provide or edit:
- CV/résumé.
- LinkedIn URL.
- Portfolio.
- GitHub or other professional links.
- Skills.
- Employment and project experience.
- Education.
- Target roles.
- Seniority.
- Preferred industries.
- Preferred startup stages.
- Location preferences.
- Remote, hybrid, or onsite preferences.
- Salary expectations and currency.
- Languages.
- Time-zone availability.
- Relocation preferences.
- Work authorisation.
- Sponsorship requirements.
- Industries or companies to exclude.

Do not require every field before providing useful results.

Let users review and correct extracted profile information.

Do not treat inferred skills or achievements as confirmed facts. Do not fabricate accomplishments, professional experience, or metrics.

6. MATCH USERS TO STARTUPS

Build personalised ranking on top of the shared startup database.

Consider:
- Relevant skills.
- Role alignment.
- Seniority.
- Transferable experience.
- Industry interests.
- Project relevance.
- Company stage.
- Location.
- Remote eligibility.
- Time-zone requirements.
- Work authorisation and sponsorship.
- Salary compatibility when known.
- Recent hiring signals.
- Evidence freshness.

Distinguish hard constraints from preferences.

Examples:
- A user requiring remote work should not receive an onsite-only company as a strong match.
- A Europe-only remote role is not automatically available to someone in India.
- A user needing sponsorship should see “sponsorship unknown” when evidence is missing.
- A junior candidate should not receive a senior-only vacancy as an excellent fit merely because the technologies match.

Use explainable scoring. A deterministic baseline with AI-assisted interpretation is acceptable and may be preferable to opaque AI scores.

If embeddings or vector search materially improve matching, integrate them thoughtfully. Do not add a vector database solely because this is an AI feature.

Do not present match scores as probabilities of receiving an offer.

For every recommendation, show:
- Why the company is relevant.
- Specific evidence supporting the match.
- Potential gaps.
- Eligibility concerns.
- Missing information.
- Evidence freshness.

7. SEPARATE VACANCIES FROM SPECULATIVE OPPORTUNITIES

Clearly distinguish:
- Verified relevant vacancy.
- Verified vacancy with a partial fit.
- Recent hiring signal.
- Relevant company with no confirmed suitable vacancy.

A funding round, product launch, or expanding team does not prove an open role exists.

Allow users to filter for confirmed vacancies only or include broader discovery.

Verify that a role is still available when possible. Expire or downgrade stale opportunities appropriately.

8. DESIGN THE DISCOVERY EXPERIENCE

Integrate the feature into JobCompass using its existing design language.

The interface should be polished, responsive, accessible, and useful with real data.

Include:
- Personalised recommendations.
- Search and filters.
- Company detail view.
- Saved companies.
- Dismissed companies.
- Clear match explanations.
- Evidence and source links.
- Hiring status.
- Location and eligibility information.
- Last checked dates.
- Loading, empty, error, and unavailable states.

Useful filters include:
- Role or function.
- Industry.
- Company stage.
- Location.
- Work arrangement.
- Hiring status.
- Seniority.
- Sponsorship status.
- Recent funding or activity.
- Match relevance.

Company details should help users answer:
- What does this company build?
- Why might I fit?
- Is there an actual opening?
- Can they hire someone in my situation?
- What is uncertain?
- What should I do next?

Do not overload the interface with internal implementation details.

Avoid displaying made-up statistics, fictional testimonials, or placeholder companies as live recommendations.

If demo data is necessary for development, clearly isolate and label it.

9. FIND RELEVANT PEOPLE AND CONTACTS

Add contact research after company discovery and matching are working.

Depending on the company and role, relevant contacts could include:
- Founders.
- Hiring managers.
- Engineering leaders.
- Design leaders.
- Department heads.
- Recruiters.

Do not assume founders are always the best contact.

For each contact, store:
- Name.
- Current role.
- Company association.
- Public professional profile.
- Public business email where legitimately available.
- Source URL.
- Last checked timestamp.
- Verification status.

Do not invent email addresses or label guessed addresses as verified.

Distinguish:
- Publicly published address.
- Address returned by a provider.
- Pattern-based guess.
- Verified deliverability, if genuinely checked.

Avoid exposing private personal contact information.

If no appropriate email is available, provide an official careers page, application route, or public professional profile.

10. GENERATE PERSONALISED OUTREACH

Allow a user to generate a draft for a selected company, opportunity, and contact.

Use:
- Verified candidate facts.
- Relevant projects or experience.
- Verified company information.
- A clear explanation of the connection.
- The user’s preferred tone.

A good draft should:
- Be concise and specific.
- Explain why this company.
- Include relevant evidence of the user’s work.
- Make one clear request.
- Avoid generic praise and exaggerated claims.

Support:
- Editing.
- Regenerating.
- Shortening.
- Changing tone.
- Copying.
- Saving.
- Approving or rejecting.

Do not fabricate metrics, claim product usage that the user has not confirmed, or imply an existing relationship.

Keep outreach drafts private to the correct user.

11. REQUIRE EXPLICIT APPROVAL BEFORE SENDING

Generating or saving a draft must never send it.

A send action must require:
- A supported and authorised email connection.
- A verified intended recipient.
- The exact content the user reviewed.
- Explicit approval.
- Backend enforcement.

Do not rely only on a frontend confirmation.

If a recipient, subject, body, or attachment changes after approval, require approval of the changed message.

Prevent duplicate sends from double clicks, retries, or background-job replays.

If email integration is unavailable, deliver a complete draft/copy workflow and clearly explain what is required for real sending.

Do not connect accounts, send emails, submit applications, or purchase services during development without my explicit authorisation.

12. TRACK OUTREACH AND FOLLOW-UPS

Build on any existing application or CRM functionality.

Useful states include:
- Discovered.
- Saved.
- Researching.
- Draft ready.
- Approved.
- Sent.
- Replied.
- Interviewing.
- Rejected.
- Archived.

Track events with timestamps.

For a later email-enabled phase:
- Keep follow-ups in the correct thread.
- Let users configure, review, pause, cancel, or reschedule them.
- Define exactly what approval covers.
- Stop follow-ups when a reply is detected.
- Handle bounces and out-of-office responses.
- Do not silently email another person after a bounce.
- Require approval for outreach to a new recipient.
- Respect sending limits and avoid duplicate or excessive outreach.

Do not report an email as sent unless the provider confirms it.

13. KEEP MULTI-USER DATA ISOLATED

This feature serves all users.

Enforce:
- Correct ownership and authorisation.
- Private CVs, profiles, preferences, notes, drafts, and conversations.
- Shared public company records.
- User-specific recommendations and saved states.
- Server-side access checks.
- Database row-level controls where supported.
- Secure integration-token handling.

One user must never be able to retrieve another user’s information by changing an ID.

Do not put private candidate information into shared company records, shared embeddings, or public caches.

Avoid logging secrets, full CV text, email contents, or unnecessary personal information.

14. BUILD RELIABLE BACKGROUND PROCESSING

Where needed, support jobs for:
- Company discovery.
- Company refresh.
- Careers-page checks.
- Profile extraction.
- Matching.
- Contact research.
- Draft generation.
- Approved outreach.
- Reply checks.

Use the existing background-job infrastructure where possible.

Include:
- Bounded concurrency.
- Rate limits.
- Timeouts.
- Retries with backoff.
- Idempotency.
- Deduplication.
- Meaningful job status.
- Safe failure handling.
- Cancellation where useful.

Do not make users wait on a long synchronous request for a large crawl.

Refresh shared company data once and reuse it across users.

15. CONTROL COSTS AND SCALE SENSIBLY

Avoid repeatedly researching the same company for every user.

Use:
- Shared company enrichment.
- Caching.
- Incremental refresh.
- Content-change detection.
- Reusable company summaries.
- Bounded AI requests.
- Per-user usage limits where needed.

Track enough operational information to understand:
- Discovery failures.
- Stale data.
- Provider failures.
- AI usage and cost.
- Match-generation failures.
- Outreach failures.

Do not expose sensitive information in operational dashboards or logs.

Explain expected costs and limitations of proposed external services. Do not sign up for or purchase paid services without approval.

16. TEST THE IMPORTANT BEHAVIOUR

Use meaningful tests appropriate to the project.

Prioritise:
- Cross-user data isolation.
- Company deduplication.
- Hard-constraint filtering.
- Honest handling of unknown sponsorship and location eligibility.
- Distinguishing vacancies from inferred hiring signals.
- Source provenance.
- Expired roles.
- Ranking explanations grounded in evidence.
- Approval enforcement.
- Approval invalidation after draft changes.
- Duplicate-send prevention.
- Provider failure handling.
- Prompt injection resistance in external content.

Verify the main user journey:
- Create or update a profile.
- Discover companies.
- View understandable matches.
- Filter results.
- Inspect evidence.
- Save a company.
- Generate and edit a draft.
- Track its status.

Test email sending only through an approved test setup. Never use real third-party recipients without explicit authorisation.

17. IMPLEMENT IN PHASES

Phase 1: Working discovery and matching
- Shared company schema.
- Source-provider interface.
- At least one functioning discovery source.
- Manual company submission.
- Evidence-backed enrichment.
- User preference integration.
- Matching and explanations.
- Discovery UI.
- Company details.
- Save and dismiss.
- Refresh and stale-data handling.

Phase 2: Contacts and outreach preparation
- Contact research with provenance.
- Personalised drafts.
- Editing and approval states.
- Private outreach tracking.
- Copy/export workflow.

Phase 3: Authorised email automation
- Email integration.
- Explicit approval-backed sending.
- Reply tracking.
- User-controlled follow-ups.
- Bounce and out-of-office handling.

Complete Phase 1 as a usable end-to-end feature before expanding the scope. Continue into the following phases where the existing integrations and authorisation allow.

Do not leave essential discovery or matching functions as TODOs while polishing optional features.

18. REQUIRED HANDOFF

When finished, provide:
- What you implemented.
- Where it appears in JobCompass.
- How users use it.
- Which discovery sources actually work.
- Which information is verified versus inferred.
- Database migrations and configuration required.
- Environment-variable names, without secret values.
- Tests and checks completed.
- Known limitations.
- External credentials or decisions still needed.
- The next concrete implementation step.

If something cannot work without an unavailable credential or provider, identify the exact blocker and finish all independent work you can.

Keep changes reviewable. Avoid unrelated rewrites, destructive migrations, or removing existing functionality.

START NOW

Inspect the repository and turn this into a working multi-user startup discovery feature in JobCompass. Make reasonable implementation decisions from the codebase, explain material trade-offs, and ask only for genuinely blocking information.