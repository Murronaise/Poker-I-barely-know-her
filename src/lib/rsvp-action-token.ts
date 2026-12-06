// Server-only: short-lived signed tokens for one-tap RSVP from a notification.
//
// The service worker has no session cookie, so the "I'm in" / "I'm out"
// buttons on a push carry a token that names the user and the calendar
// options (poll_options ids) it may answer, plus an expiry. The token is
// HMAC-SHA256 signed; /api/rsvp/quick verifies it and writes the rsvps.
//
// Format: base64url(JSON payload) + "." + base64url(signature)
//
// Secret: RSVP_ACTION_SECRET if set, else derived from
// SUPABASE_SERVICE_ROLE_KEY (already on the server), so no new env var is
// required. Rotating either invalidates outstanding tokens, which is fine:
// they only live a few days.

import { createHmac, timingSafeEqual } from "node:crypto";

export type RsvpActionClaims = {
  /** auth user id */
  u: string;
  /** poll_options ids the token may answer */
  o: string[];
  /** expiry, ms since epoch */
  e: number;
};

const MAX_TTL_MS = 8 * 24 * 60 * 60 * 1000;

function secret(): Buffer {
  const base = process.env.RSVP_ACTION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base) throw new Error("no secret for RSVP action tokens (RSVP_ACTION_SECRET / SUPABASE_SERVICE_ROLE_KEY)");
  return createHmac("sha256", base).update("poker-tracker:rsvp-action-token:v1").digest();
}

function b64url(buf: Buffer): string {
  return buf.toString("base64url");
}

function sign(body: string): string {
  return b64url(createHmac("sha256", secret()).update(body).digest());
}

/**
 * Token valid until the end of the last game date (London-ish: +1 day margin
 * over UTC midnight), capped at 8 days from now.
 */
export function createRsvpActionToken(
  userId: string,
  optionIds: string[],
  lastGameDateIso: string,
  now: number = Date.now(),
): string {
  const [y, m, d] = lastGameDateIso.split("-").map((n) => parseInt(n, 10));
  const endOfGameDay = Date.UTC(y, m - 1, d + 1);
  const exp = Math.min(endOfGameDay, now + MAX_TTL_MS);
  const claims: RsvpActionClaims = { u: userId, o: optionIds, e: exp };
  const body = b64url(Buffer.from(JSON.stringify(claims)));
  return `${body}.${sign(body)}`;
}

export function verifyRsvpActionToken(
  token: string,
  now: number = Date.now(),
): { ok: true; claims: RsvpActionClaims } | { ok: false; error: string } {
  if (typeof token !== "string" || token.length > 2000) return { ok: false, error: "malformed token" };
  const parts = token.split(".");
  if (parts.length !== 2) return { ok: false, error: "malformed token" };
  const [body, sig] = parts;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return { ok: false, error: "bad signature" };
  }
  let claims: RsvpActionClaims;
  try {
    claims = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as RsvpActionClaims;
  } catch {
    return { ok: false, error: "malformed token" };
  }
  if (
    typeof claims?.u !== "string" ||
    !Array.isArray(claims.o) ||
    claims.o.length === 0 ||
    claims.o.length > 10 ||
    !claims.o.every((o) => typeof o === "string" && o.length <= 100) ||
    typeof claims.e !== "number"
  ) {
    return { ok: false, error: "malformed token" };
  }
  if (claims.e < now) return { ok: false, error: "expired" };
  return { ok: true, claims };
}
