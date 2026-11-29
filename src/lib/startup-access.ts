import { canUseMatches } from "./match-access";

/** S4: startup discovery stays owner-only, like the other previews, until the
 * owner opens it. `STARTUP_MODE=all` opens it; `off` hides it. */
export function canUseStartups(
  user?: { email: string },
  env: Record<string, string | undefined> = process.env,
) {
  return canUseMatches(user, {
    ...env,
    MATCH_MODE: env.STARTUP_MODE || "owner",
  });
}
