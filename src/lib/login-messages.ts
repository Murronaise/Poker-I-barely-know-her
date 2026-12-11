/**
 * The only notices the login page will show from a `?message=` link. The
 * link carries a short code, never text, so nobody can craft a URL that makes
 * the page display their own words as an official message.
 */
export const LOGIN_MESSAGES = {
  "password-updated": "Password updated. Please log in.",
  "login-required": "Please log in to continue.",
} as const;

export type LoginMessageCode = keyof typeof LOGIN_MESSAGES;

/** The fixed text for a known code, or "" for anything else. */
export function loginMessageFor(code: string | null | undefined): string {
  if (!code || !Object.prototype.hasOwnProperty.call(LOGIN_MESSAGES, code)) return "";
  return LOGIN_MESSAGES[code as LoginMessageCode];
}
