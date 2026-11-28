import { AppError } from "./contracts";

/**
 * What a page should do when reading the session failed. Only a missing
 * session (401) means "sign in"; a 403 means "no access". Anything else is an
 * outage, which is rethrown to the error boundary so the person sees Retry.
 */
export function sessionOutcome(error: unknown): "signed_out" | "forbidden" {
  if (error instanceof AppError && error.code === "unauthenticated")
    return "signed_out";
  if (error instanceof AppError && error.code === "forbidden")
    return "forbidden";
  throw error;
}
