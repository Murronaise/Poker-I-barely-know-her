// Server-only: signed key for the no-login TV link /games/<id>/tv?k=<token>.
//
// The TV (a smart-TV browser, a Chromecast tab, a second laptop) has no
// session cookie, so the host's link carries a key: an HMAC-SHA256 of the
// game id, truncated to 128 bits and base64url-encoded (22 chars, so the
// link stays short enough to type or scan). It grants read-only access to
// that one game's blind clock / pot / events through /api/tv/<id>, nothing
// else, and stops working once the game ends (the live row is deleted).
//
// There is no expiry in the token: it is bound to the game id and the game
// is short-lived. Same secret derivation as rsvp-action-token.ts: TV_TOKEN_SECRET
// if set, else derived from SUPABASE_SERVICE_ROLE_KEY, so no new env var is
// required. Rotating the secret invalidates outstanding TV links.

import { createHmac, timingSafeEqual } from "node:crypto";

const TOKEN_BYTES = 16;

function secret(): Buffer {
  const base = process.env.TV_TOKEN_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base) throw new Error("no secret for TV tokens (TV_TOKEN_SECRET / SUPABASE_SERVICE_ROLE_KEY)");
  return createHmac("sha256", base).update("poker-tracker:tv-token:v1").digest();
}

function sign(gameId: string): Buffer {
  return createHmac("sha256", secret())
    .update(`tv:${gameId}`)
    .digest()
    .subarray(0, TOKEN_BYTES);
}

export function createTvToken(gameId: string): string {
  return sign(gameId).toString("base64url");
}

export function verifyTvToken(gameId: string, token: unknown): boolean {
  if (typeof token !== "string" || token.length === 0 || token.length > 64) return false;
  const given = Buffer.from(token, "base64url");
  const expected = sign(gameId);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
