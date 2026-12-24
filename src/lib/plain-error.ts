export const NO_SIGNAL = "No signal. Check your connection and try again.";
/** The database turned a change away: almost always a login that's run out. */
export const NOT_ALLOWED = "That didn't save. You may have been logged out, so log in and try again.";
const LOGGED_OUT = "You've been logged out. Log in and try again.";

// How browsers say a request never got there: Chrome, Safari and Firefox in turn, then our own timeouts.
const NEVER_ARRIVED = /failed to fetch|load failed|networkerror|network request failed|fetch failed|timed? ?out|aborted/i;

// What the sign-in service says, for what people can do about it.
const KNOWN: [RegExp, string][] = [
  [/invalid login credentials/i, "Email or password doesn't match our records."],
  [/email not confirmed/i, "You need to confirm your email first. There's a link in your inbox."],
  [/rate limit/i, "Too many attempts. Please wait a minute and try again."],
  [/already registered/i, "There's already an account with that email. Log in instead."],
  [/auth session missing|session.*not found/i, "That link has run out. Ask for a new one."],
  [/^unauthorised$|jwt expired/i, LOGGED_OUT],
  [/row-level security/i, NOT_ALLOWED],
  [/^admin only$/i, "Only the host can do that."],
];

/**
 * What to tell somebody when something fails. Messages written for people are
 * whole sentences: a capital to start, a full stop to end. Anything else came
 * from the browser or the database, so they get `fallback` instead.
 */
export function plainError(err: unknown, fallback: string): string {
  const raw = typeof err === "string" ? err : (err as { message?: unknown } | null)?.message;
  const message = typeof raw === "string" ? raw.trim() : "";
  if (NEVER_ARRIVED.test(message)) return NO_SIGNAL;
  const known = KNOWN.find(([pattern]) => pattern.test(message));
  if (known) return known[1];
  // A sentence, with no "something: technical detail" tacked on.
  return /^[^a-z\s{[].*[.!?]$/.test(message) && !/: /.test(message) ? message : fallback;
}
