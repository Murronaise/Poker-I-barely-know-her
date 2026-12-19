import { describe, expect, it } from "vitest";
import {
  createRsvpActionToken,
  verifyRsvpActionToken,
  type RsvpActionClaims,
} from "./rsvp-action-token";

// A dedicated secret so this test never touches the real (production)
// SUPABASE_SERVICE_ROLE_KEY from .env.local — see rsvp-action-token.ts's
// `secret()` fallback order.
process.env.RSVP_ACTION_SECRET = "test-only-rsvp-action-secret";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("createRsvpActionToken / verifyRsvpActionToken: round trip", () => {
  it("a freshly created token verifies and carries the right claims", () => {
    const now = Date.parse("2026-12-11T10:00:00Z");
    const token = createRsvpActionToken("user-1", ["opt-a", "opt-b"], "2026-12-18", now);
    const result = verifyRsvpActionToken(token, now);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.claims.u).toBe("user-1");
      expect(result.claims.o).toEqual(["opt-a", "opt-b"]);
    }
  });

  it("is a base64url(body).base64url(signature) string", () => {
    const token = createRsvpActionToken("u", ["o"], "2026-12-18");
    const parts = token.split(".");
    expect(parts).toHaveLength(2);
    expect(parts[0]).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(parts[1]).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});

describe("verifyRsvpActionToken: tampering is rejected", () => {
  it("flipping a character in the signature is rejected", () => {
    const now = Date.parse("2026-12-11T10:00:00Z");
    const token = createRsvpActionToken("user-1", ["opt-a"], "2026-12-18", now);
    const [body, sig] = token.split(".");
    const flipped = sig[0] === "A" ? "B" : "A";
    const tampered = `${body}.${flipped}${sig.slice(1)}`;
    const result = verifyRsvpActionToken(tampered, now);
    expect(result).toEqual({ ok: false, error: "bad signature" });
  });

  it("flipping a character in the body invalidates the signature too", () => {
    const now = Date.parse("2026-12-11T10:00:00Z");
    const token = createRsvpActionToken("user-1", ["opt-a"], "2026-12-18", now);
    const [body, sig] = token.split(".");
    const flipped = body[0] === "A" ? "B" : "A";
    const tampered = `${flipped}${body.slice(1)}.${sig}`;
    const result = verifyRsvpActionToken(tampered, now);
    expect(result).toEqual({ ok: false, error: "bad signature" });
  });

  it("swapping in someone else's claims (re-using their body with our signature attempt) fails", () => {
    const now = Date.parse("2026-12-11T10:00:00Z");
    const victim = createRsvpActionToken("victim", ["opt-a"], "2026-12-18", now);
    const attacker = createRsvpActionToken("attacker", ["opt-a"], "2026-12-18", now);
    const [victimBody] = victim.split(".");
    const [, attackerSig] = attacker.split(".");
    // Mixing a valid body with a differently-signed signature must not verify.
    const frankenToken = `${victimBody}.${attackerSig}`;
    const result = verifyRsvpActionToken(frankenToken, now);
    expect(result.ok).toBe(false);
  });

  it("malformed strings are rejected without throwing", () => {
    const now = Date.parse("2026-12-11T10:00:00Z");
    expect(verifyRsvpActionToken("", now)).toEqual({ ok: false, error: "malformed token" });
    expect(verifyRsvpActionToken("no-dot-here", now)).toEqual({ ok: false, error: "malformed token" });
    expect(verifyRsvpActionToken("a.b.c", now)).toEqual({ ok: false, error: "malformed token" });
    expect(verifyRsvpActionToken("!!!.!!!", now).ok).toBe(false);
    // @ts-expect-error -- exercising the runtime guard against non-string input
    expect(verifyRsvpActionToken(null, now)).toEqual({ ok: false, error: "malformed token" });
    expect(verifyRsvpActionToken("x".repeat(3000), now)).toEqual({ ok: false, error: "malformed token" });
  });
});

describe("verifyRsvpActionToken: claim shape guards", () => {
  it("rejects a token with no option ids", () => {
    const token = createRsvpActionToken("u", [], "2026-12-18");
    expect(verifyRsvpActionToken(token).ok).toBe(false);
  });

  it("rejects a token with more than 10 option ids", () => {
    const ids = Array.from({ length: 11 }, (_, i) => `opt-${i}`);
    const token = createRsvpActionToken("u", ids, "2026-12-18");
    expect(verifyRsvpActionToken(token).ok).toBe(false);
  });

  it("accepts exactly 10 option ids", () => {
    const now = Date.parse("2026-12-11T10:00:00Z");
    const ids = Array.from({ length: 10 }, (_, i) => `opt-${i}`);
    const token = createRsvpActionToken("u", ids, "2026-12-18", now);
    expect(verifyRsvpActionToken(token, now).ok).toBe(true);
  });

  it("rejects a token with an option id over 100 chars", () => {
    const token = createRsvpActionToken("u", ["x".repeat(101)], "2026-12-18");
    expect(verifyRsvpActionToken(token).ok).toBe(false);
  });
});

describe("verifyRsvpActionToken: expiry", () => {
  it("a token is valid right up to its expiry and invalid after", () => {
    const created = Date.parse("2026-12-11T10:00:00Z");
    // Last game date is today, so expiry = UTC midnight the following day.
    const token = createRsvpActionToken("u", ["o"], "2026-12-11", created);
    const expiry = Date.UTC(2026, 11, 12); // end of game day
    expect(verifyRsvpActionToken(token, expiry - 1).ok).toBe(true);
    expect(verifyRsvpActionToken(token, expiry).ok).toBe(true); // "< now" fails only strictly after
    expect(verifyRsvpActionToken(token, expiry + 1)).toEqual({ ok: false, error: "expired" });
  });

  it("expiry is capped at MAX_TTL_MS (8 days) even for a far-future game date", () => {
    const created = Date.parse("2026-12-11T10:00:00Z");
    const token = createRsvpActionToken("u", ["o"], "2099-01-01", created);
    const cap = created + 8 * DAY_MS;
    expect(verifyRsvpActionToken(token, cap - 1000).ok).toBe(true);
    expect(verifyRsvpActionToken(token, cap + 1000)).toEqual({ ok: false, error: "expired" });
  });

  it("a last game date in the past yields an already-expired token", () => {
    const created = Date.parse("2026-12-11T10:00:00Z");
    const token = createRsvpActionToken("u", ["o"], "2020-01-01", created);
    expect(verifyRsvpActionToken(token, created)).toEqual({ ok: false, error: "expired" });
  });
});

describe("verifyRsvpActionToken: year boundary", () => {
  it("a token for a 31 Dec game expires at UTC midnight on 1 Jan, not before", () => {
    const created = Date.parse("2026-12-29T12:00:00Z");
    const token = createRsvpActionToken("u", ["o"], "2026-12-31", created);
    const endOfGameDay = Date.UTC(2027, 0, 1); // midnight starting 1 Jan 2027
    expect(verifyRsvpActionToken(token, endOfGameDay - 1).ok).toBe(true);
    expect(verifyRsvpActionToken(token, endOfGameDay + 1)).toEqual({ ok: false, error: "expired" });
  });
});

describe("RsvpActionClaims shape (type-level sanity)", () => {
  it("claims round-trip exactly what was passed in", () => {
    const now = Date.parse("2026-12-11T10:00:00Z");
    const token = createRsvpActionToken("user-xyz", ["o1", "o2", "o3"], "2026-12-25", now);
    const result = verifyRsvpActionToken(token, now);
    expect(result.ok).toBe(true);
    const claims = (result as { ok: true; claims: RsvpActionClaims }).claims;
    expect(claims.u).toBe("user-xyz");
    expect(claims.o).toEqual(["o1", "o2", "o3"]);
    expect(typeof claims.e).toBe("number");
  });
});
