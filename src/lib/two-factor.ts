/**
 * Two-factor login rules shared by the login pages and getCurrentUser.
 *
 * Everyone must log in with password + a code from an authenticator app.
 * The browser remembers the login for TWO_FACTOR_DAYS days; after that, both
 * are needed again. The database enforces the same number of days
 * (app.two_factor_days() in supabase/migrations/20261217000001_mandatory_2fa.sql),
 * so change both places together.
 */
export const TWO_FACTOR_DAYS = 30;

/** What the user has to do next. */
export type TwoFactorStep =
  | "setup" // no authenticator app yet: set one up
  | "code" // logged in with password, app code not entered yet
  | "expired" // app code entered more than 30 days ago: log in again
  | "done";

type Assurance = {
  currentLevel: string | null;
  nextLevel: string | null;
  currentAuthenticationMethods: ReadonlyArray<{ method: string; timestamp: number } | string>;
};

export function twoFactorStep(aal: Assurance, now = Date.now()): TwoFactorStep {
  if (aal.nextLevel !== "aal2") return "setup";
  if (aal.currentLevel !== "aal2") return "code";
  const codeAt = aal.currentAuthenticationMethods
    .filter((m) => typeof m !== "string" && m.method === "totp")
    .map((m) => (m as { timestamp: number }).timestamp * 1000);
  if (codeAt.length === 0) return "code";
  return now - Math.max(...codeAt) >= TWO_FACTOR_DAYS * 86_400_000 ? "expired" : "done";
}

/** Where to send the user after the password step (or a password reset). */
export function pathForStep(step: TwoFactorStep, next: string): string {
  const query = `?next=${encodeURIComponent(next)}`;
  if (step === "setup") return `/login/2fa/opsaet${query}`;
  if (step === "code") return `/login/2fa${query}`;
  if (step === "expired") return "/auth/log-ud?fejl=udloebet";
  return next;
}
