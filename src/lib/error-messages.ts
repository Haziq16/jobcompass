// One readable catalogue for every error code the API returns, plus the
// client-side classes from `client.ts`. Each entry has plain-language text and
// the next step the person can take. Components may pass a few overrides when a
// code needs screen-specific facts (for example a file size limit).

export type NextAction =
  | "retry"
  | "sign_in"
  | "reload"
  | "edit_input"
  | "free_space"
  | "wait"
  | "none";

export type ErrorEntry = { message: string; action: NextAction };

export const actionLabels: Record<NextAction, string> = {
  retry: "Retry",
  sign_in: "Sign in again",
  reload: "Reload page",
  edit_input: "Edit your input",
  free_space: "Free up space or contact the owner",
  wait: "Try again later",
  none: "",
};

const e = (message: string, action: NextAction = "none"): ErrorEntry => ({
  message,
  action,
});

/** Errors detected in the browser before or instead of a JSON API reply. */
export const clientErrors = {
  offline: e(
    "You appear to be offline, or JobCompass could not be reached. Check your connection.",
    "retry",
  ),
  request_timeout: e(
    "This is taking longer than expected, so the request was stopped. Your inputs are kept.",
    "retry",
  ),
  gateway_timeout: e(
    "JobCompass took too long to answer. Nothing you entered was lost.",
    "retry",
  ),
  server_unreachable: e(
    "JobCompass is having trouble right now. Nothing you entered was lost.",
    "retry",
  ),
  invalid_response: e(
    "JobCompass sent an unexpected reply. Reload the page to get the latest version.",
    "reload",
  ),
  rate_limited: e(
    "Too many requests in a short time. Wait a moment, then try again.",
    "wait",
  ),
  request_failed: e("This request could not be completed.", "retry"),
} satisfies Record<string, ErrorEntry>;

/** Codes produced by the server outside `new AppError(...)`. */
const serverErrors = {
  server_error: e(
    "Something went wrong on our side. Nothing you entered was lost. If it keeps happening, report it with the request ID.",
    "retry",
  ),
  database_unavailable: e(
    "JobCompass can't reach its database right now. Your saved data is safe.",
    "retry",
  ),
  database_storage_full: e(
    "JobCompass's storage is full, so new changes can't be saved. Existing data is safe.",
    "free_space",
  ),
  unauthorized: e("This request is not authorised.", "sign_in"),
  extension_not_allowed: e(
    "This browser extension is not allowed to talk to JobCompass. Reinstall JobCompass Companion from Settings.",
  ),
  model_list_timeout: e(
    "The provider's model list took too long to respond. No review was sent. Try loading the list again or enter a model ID.",
    "retry",
  ),
  provider_auth_failed: e(
    "The provider rejected this key or its permissions. Check the key in your provider account.",
    "edit_input",
  ),
  provider_credit_required: e(
    "Your provider requires credits or billing before this model can run.",
  ),
  provider_rate_limit: e(
    "Your provider rate limit was reached. No automatic retry was made.",
    "wait",
  ),
  provider_model_unavailable: e(
    "This model is not available to your provider account. Choose another model ID.",
    "edit_input",
  ),
  provider_timeout: e(
    "The provider timed out before returning a result. It may have billed the request. No automatic retry was made.",
  ),
  provider_failed_or_invalid_output: e(
    "The provider failed or did not return the required structured output. It may have billed the request. Run another review only when you choose.",
  ),
  companion_missing: e(
    "Install or reload JobCompass Companion in Chrome, then try again. No filling was started.",
    "retry",
  ),
  eligibility_confirmation_required: e(
    "Confirm the employer's eligibility requirements in this job's answer inbox before filling.",
  ),
  eligibility_conflict: e(
    "A confirmed fact conflicts with an employer requirement. Review this job's eligibility before continuing.",
  ),
  board_not_found: e(
    "Board not found. Use the board token from the company's careers URL.",
    "edit_input",
  ),
  direct_provider_error: e(
    "The public board could not be reached. No automatic retry was made.",
    "retry",
  ),
  provider_quota: e(
    "The job provider reached a rate or quota limit. Check the provider dashboard before retrying.",
    "wait",
  ),
  connection_error: e(
    "The job provider could not authorise this request. Check the key and account access.",
  ),
  timeout: e(
    "The provider timed out. This request may have used a credit. Your stored jobs are safe.",
  ),
  provider_error: e(
    "The provider is unavailable. Your stored jobs are safe; retry only when you choose.",
  ),
} satisfies Record<string, ErrorEntry>;

/** Every `new AppError("…")` code. A test fails when one is missing. */
const appErrors = {
  ai_daily_limit: e(
    "The daily AI limit has been reached. Failed attempts also count; existing results remain available.",
    "wait",
  ),
  ai_disabled: e(
    "AI has been switched off. Discovery and your saved jobs are still available.",
  ),
  ai_not_available: e("AI is not enabled for this account."),
  ai_review_in_progress: e(
    "Another AI request is still running. Check recent results before starting another.",
    "wait",
  ),
  ambiguous_credentials: e(
    "Use either a saved connection or a new key, not both.",
    "edit_input",
  ),
  answer_alias_conflict: e(
    "This wording is already linked to a different saved answer.",
    "edit_input",
  ),
  answer_already_saved: e(
    "This answer is already saved. Reload to see it.",
    "reload",
  ),
  answer_company_required: e(
    "Choose the company this answer applies to.",
    "edit_input",
  ),
  answer_context_mismatch: e(
    "This answer was saved for a different job or company. Review it before reusing it.",
    "reload",
  ),
  answer_context_required: e(
    "Choose where this answer can be reused.",
    "edit_input",
  ),
  answer_country_required: e(
    "Choose the country this answer applies to.",
    "edit_input",
  ),
  answer_expiry_in_past: e(
    "The review date must be in the future.",
    "edit_input",
  ),
  answer_job_required: e(
    "Choose the job this answer applies to.",
    "edit_input",
  ),
  answer_question_mismatch: e(
    "The question changed since you opened it. Reload and answer it again.",
    "reload",
  ),
  application_profile_unavailable: e(
    "The application profile is not available for this account.",
  ),
  application_state_changed: e(
    "This application changed elsewhere. Reload to see its current state.",
    "reload",
  ),
  board_too_large: e(
    "This board exceeds the import size limit. Try a smaller board.",
  ),
  completed_review_required: e(
    "Finish a review for this job before preparing materials.",
  ),
  confirm_plan: e(
    "Confirm the provider plan in its dashboard and in the server settings before searching.",
  ),
  confirmed_contact_required: e(
    "Confirm the Contact section in your application profile first.",
  ),
  connection_storage_unavailable: e(
    "Secure connection storage is unavailable. You can still use a key for this tab only.",
  ),
  consent_required: e(
    "Confirm that you agree to send this content to your AI provider.",
    "edit_input",
  ),
  contradictory_evidence: e(
    "The model returned contradictory evidence. The result was rejected.",
  ),
  cv_content_mismatch: e(
    "The generated CV no longer matches the original document. Nothing was saved.",
  ),
  cv_context_required: e(
    "The model left out essential role or qualification context. No CV draft was accepted.",
  ),
  cv_export_mismatch: e(
    "The exported file did not match the approved text, so it was not offered for download.",
  ),
  cv_layout_expansion: e(
    "The edited CV would no longer fit the original layout. Shorten the changes and try again.",
    "edit_input",
  ),
  cv_no_text: e(
    "No text could be extracted. Use a text-based PDF or DOCX, or paste your CV text.",
    "edit_input",
  ),
  cv_paragraph_edits_required: e(
    "Choose at least one paragraph to change.",
    "edit_input",
  ),
  cv_paragraph_too_complex: e(
    "One paragraph has formatting this editor can't change safely. Edit it in Word instead.",
  ),
  cv_required: e("Choose a CV first.", "edit_input"),
  cv_review_required: e("Check your CV before continuing.", "none"),
  cv_source_changed: e(
    "The original CV changed since this version was made. Reload and start from the latest version.",
    "reload",
  ),
  cv_source_mismatch: e(
    "This version belongs to a different original CV. Reload your CV versions.",
    "reload",
  ),
  cv_source_missing: e(
    "The original CV is no longer available. Upload it again.",
    "edit_input",
  ),
  cv_source_required: e(
    "Choose the original CV this version should be based on.",
    "edit_input",
  ),
  cv_too_complex: e(
    "This document is too complex to check reliably. Try a simpler PDF or DOCX.",
    "edit_input",
  ),
  cv_too_large: e(
    "This file is larger than the limit for this step. Choose a smaller PDF or DOCX.",
    "edit_input",
  ),
  cv_too_long: e(
    "This CV is longer than this step supports. Use a focused version.",
    "edit_input",
  ),
  cv_too_many_pages: e(
    "This document has too many pages. Use a focused CV or paste the relevant text.",
    "edit_input",
  ),
  cv_under_2mb_required: e(
    "Choose an original PDF or DOCX of 2 MB or less for the companion to upload. Larger CVs can be attached on the employer page.",
    "edit_input",
  ),
  cv_unreadable: e(
    "This file could not be read. Try an unencrypted PDF or DOCX, or paste its text.",
    "edit_input",
  ),
  cv_unsupported_number: e(
    "The model added a number not found in your CV. The draft was rejected to protect your factual accuracy.",
  ),
  cv_unsupported_skill: e(
    "The model added a skill not found in your CV. No CV draft was accepted.",
  ),
  cv_unsupported_source: e(
    "The model cited material that isn't in your CV. No CV draft was accepted.",
  ),
  cycle_expired: e(
    "Review the provider reset date in Settings before fetching again.",
  ),
  daily_limit: e(
    "Today's discovery budget is used up. Browse your stored jobs or come back tomorrow.",
    "wait",
  ),
  direct_rate_limit: e(
    "Public-board request limit reached. Wait at least 10 seconds between imports. No automatic retry was made.",
    "wait",
  ),
  disconnected: e(
    "The job provider is not connected on this server. Your stored jobs are still available.",
  ),
  docx_required: e("This step needs a DOCX file.", "edit_input"),
  draft_not_found: e(
    "This draft is no longer available. Reload to see your saved versions.",
    "reload",
  ),
  draft_not_ready: e(
    "This draft is still being prepared. Wait a moment, then reload.",
    "wait",
  ),
  duplicate_country: e("Each country can only be listed once.", "edit_input"),
  duplicate_keyword_evidence: e(
    "The same evidence was given twice. Remove the duplicate.",
    "edit_input",
  ),
  duplicate_paragraph: e(
    "The same paragraph was changed twice. Remove the duplicate.",
    "edit_input",
  ),
  duplicate_question: e(
    "The same question appears twice. Remove the duplicate.",
    "edit_input",
  ),
  duplicate_sections: e("The result repeated a section, so it was rejected."),
  filling_unavailable: e("Form filling is not available for this account."),
  forbidden: e("You don't have access to this part of JobCompass."),
  idempotency_conflict: e(
    "A different request with the same ID was already made. Reload and start again.",
    "reload",
  ),
  incomplete_report: e(
    "The form report is incomplete. Run the check again on the employer page.",
    "retry",
  ),
  incomplete_source: e(
    "The employer feed returned incomplete data. It will be checked again later.",
  ),
  invalid_format: e("This format isn't supported here.", "edit_input"),
  invalid_grant: e(
    "This companion connection has expired. Start a fresh connection.",
  ),
  invalid_input: e("Check the highlighted fields and try again.", "edit_input"),
  invalid_json: e(
    "The request couldn't be read. Reload the page and try again.",
    "reload",
  ),
  invalid_paragraph: e(
    "A paragraph in this edit doesn't exist in the document. Reload and try again.",
    "reload",
  ),
  invalid_provider_host: e(
    "This provider address isn't allowed.",
    "edit_input",
  ),
  job_description_required: e(
    "This job doesn't have enough description text for a useful review. Choose another posting.",
  ),
  job_not_found: e(
    "This job is no longer in your workspace. Reload to see your current jobs.",
    "reload",
  ),
  keyword_evidence_required: e(
    "Add evidence from your CV for each keyword.",
    "edit_input",
  ),
  listing_unavailable: e(
    "This listing is closed, stale or no longer in the current catalogue. Check the employer posting.",
  ),
  malformed_response: e(
    "The source returned an unexpected response. Nothing was changed.",
  ),
  match_setup_required: e("Set your job preferences first."),
  matching_unavailable: e("Matching is not available for this account."),
  materials_confirmed_answer_required: e(
    "Confirm the answer before using it in your materials.",
  ),
  materials_evidence_mismatch: e(
    "The materials cited evidence that doesn't match your confirmed facts, so they were rejected.",
  ),
  materials_evidence_required: e(
    "Each claim in the materials needs evidence from your confirmed facts.",
  ),
  materials_question_mismatch: e(
    "The materials answered a different question, so they were rejected.",
  ),
  model_list_unavailable: e(
    "The provider's model list could not be loaded. You can enter a model ID manually. No generation was requested.",
    "edit_input",
  ),
  monthly_limit: e(
    "This month's discovery budget is used up. Stored jobs remain available.",
    "wait",
  ),
  narrow_direct_search: e(
    "More than 500 jobs matched. Add keywords to narrow this import.",
    "edit_input",
  ),
  not_found: e(
    "This item no longer exists, or it belongs to another account.",
    "reload",
  ),
  paid_discovery_disabled: e("Paid discovery is switched off."),
  payload_too_large: e(
    "This is too large to send. Shorten it or choose a smaller file.",
    "edit_input",
  ),
  profile_changed: e(
    "Your profile changed. Confirm it and start a fresh connection.",
  ),
  profile_section_incomplete: e(
    "Complete this section before confirming it.",
    "edit_input",
  ),
  provider_paused: e(
    "Discovery is paused after a provider quota response. Review usage and resume in Settings.",
  ),
  provider_response_too_large: e(
    "The provider returned more data than allowed. Nothing was saved.",
  ),
  question_company_mismatch: e(
    "This question belongs to a different company.",
    "reload",
  ),
  question_country_mismatch: e(
    "This question belongs to a different country.",
    "reload",
  ),
  queue_required: e("Add this job to To apply before connecting."),
  reservation_expired: e(
    "This request expired before it finished. Start it again when ready.",
    "retry",
  ),
  review_not_found: e(
    "This review is no longer available. Reload to see your reviews.",
    "reload",
  ),
  revision_conflict: e(
    "This changed in another tab or device. Reload to use the latest version.",
    "reload",
  ),
  saved_search_limit: e(
    "You have the most saved searches allowed. Delete one to save another.",
    "edit_input",
  ),
  source_rate_limited: e(
    "The employer feed asked us to slow down. It will be checked again later.",
  ),
  source_unavailable: e(
    "The employer feed could not be reached. It will be checked again later.",
  ),
  salary_units_required: e(
    "Choose a currency and pay period for the salary.",
    "edit_input",
  ),
  saved_connection_missing: e(
    "Your saved connection was removed or belongs to another provider. Enter a key to save a new connection.",
    "edit_input",
  ),
  saved_connection_unreadable: e(
    "Your saved key could not be unlocked. Replace it with a new key and save again.",
    "edit_input",
  ),
  source_too_large: e(
    "The employer feed is larger than the import limit. It was skipped.",
  ),
  storage_or_provider_error: e(
    "The search could not be stored or the provider failed. Your stored jobs are safe.",
    "retry",
  ),
  unauthenticated: e(
    "Your session ended. Sign in again to continue.",
    "sign_in",
  ),
  unexpected_not_modified: e(
    "The employer feed returned an unexpected response. It will be checked again later.",
  ),
  ungrounded_evidence: e(
    "The model returned evidence that isn't in your CV. The result was rejected; nothing invented was saved.",
  ),
  ungrounded_requirement: e(
    "The model returned a job requirement that isn't in the posting. The result was rejected.",
  ),
  unsafe_url: e(
    "This address isn't allowed. Use a public https:// web address.",
    "edit_input",
  ),
  unsupported_cv: e(
    "Use a standard PDF or DOCX without macros or embedded files, or paste plain text.",
    "edit_input",
  ),
  unsupported_direct_filter: e(
    "This board doesn't support that filter.",
    "edit_input",
  ),
  unsupported_form: e(
    "This application form isn't supported yet. Use the employer posting to apply yourself.",
  ),
  workspace_required: e("Sign in to open your workspace.", "sign_in"),
  // Company database and Startups (Phases 11–12).
  startups_unavailable: e("Startup discovery isn't open for this account yet."),
  nothing_to_refresh: e(
    "This company has no website on file, so there is nothing to check again.",
  ),
  unknown_job: e("That background task type isn't supported."),
  robots_disallowed: e(
    "This site asks automated tools not to read that page, so we skipped it.",
  ),
  source_unreachable: e(
    "We couldn't reach that website. Check the address or try again later.",
    "wait",
  ),
  provider_unavailable: e(
    "This company source isn't available right now. Try again later.",
    "wait",
  ),
  unsupported_content: e(
    "That address isn't a web page we can read. Use the company's homepage.",
    "edit_input",
  ),
  too_many_redirects: e(
    "That address redirects too many times. Use the company's final homepage address.",
    "edit_input",
  ),
  company_storage_full: e(
    "The company database is at its storage limit, so no new companies can be added.",
    "free_space",
  ),
  same_company: e("These are already the same company."),
  // Outreach drafts (Phase 13): the draft was rejected, nothing was saved as text.
  outreach_invented_metric: e(
    "The draft used a number that isn't in your profile, CV or the company's facts, so it was rejected. Try again or write it yourself.",
  ),
  outreach_claims_product_use: e(
    "The draft claimed you use their product, which we can't confirm, so it was rejected. Try again or write it yourself.",
  ),
  outreach_implies_relationship: e(
    "The draft implied you already know this person, so it was rejected. Try again or write it yourself.",
  ),
  outreach_placeholder: e(
    "The draft contained a placeholder instead of real text, so it was rejected. Try again.",
  ),
  outreach_profile_required: e(
    "Add your target roles, skills or CV in Profile so a draft has something true to say.",
    "edit_input",
  ),
} satisfies Record<string, ErrorEntry>;

export const errorCatalogue: Record<string, ErrorEntry> = {
  ...appErrors,
  ...serverErrors,
  ...clientErrors,
};

export function errorEntry(
  code: string,
  overrides?: Record<string, string>,
): ErrorEntry {
  const entry = errorCatalogue[code] || clientErrors.request_failed;
  const message = overrides?.[code];
  return message ? { ...entry, message } : entry;
}

/** Plain-language text for a code. Unknown codes get a generic sentence. */
export function errorMessage(code: string, overrides?: Record<string, string>) {
  return errorEntry(code, overrides).message;
}

export function errorActionLabel(code: string) {
  return actionLabels[errorEntry(code).action];
}
