import { describe, expect, it } from "vitest";
import { createTvToken, verifyTvToken } from "./tv-token";

// A dedicated secret so this test never touches the real (production)
// SUPABASE_SERVICE_ROLE_KEY from .env.local — see tv-token.ts's `secret()`
// fallback order.
process.env.TV_TOKEN_SECRET = "test-only-tv-token-secret";

describe("createTvToken / verifyTvToken: round trip", () => {
  it("a freshly created token verifies for its own game id", () => {
    const token = createTvToken("game-123");
    expect(verifyTvToken("game-123", token)).toBe(true);
  });

  it("is deterministic: the same game id always yields the same token", () => {
    expect(createTvToken("game-123")).toBe(createTvToken("game-123"));
  });

  it("different game ids get different tokens", () => {
    expect(createTvToken("game-123")).not.toBe(createTvToken("game-456"));
  });

  it("is a short base64url string (22 chars for a 16-byte HMAC)", () => {
    const token = createTvToken("game-123");
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(token.length).toBe(22);
  });
});

describe("verifyTvToken: rejects anything that isn't the right token for the right game", () => {
  it("a token for a different game id is rejected", () => {
    const token = createTvToken("game-123");
    expect(verifyTvToken("game-456", token)).toBe(false);
  });

  it("a token with one flipped character is rejected", () => {
    const token = createTvToken("game-123");
    const flipped = token[0] === "A" ? "B" : "A";
    const tampered = `${flipped}${token.slice(1)}`;
    expect(verifyTvToken("game-123", tampered)).toBe(false);
  });

  it("a truncated token is rejected", () => {
    const token = createTvToken("game-123");
    expect(verifyTvToken("game-123", token.slice(0, -2))).toBe(false);
  });

  it("an empty, overlong, non-string or missing token is rejected without throwing", () => {
    expect(verifyTvToken("game-123", "")).toBe(false);
    expect(verifyTvToken("game-123", "x".repeat(65))).toBe(false);
    expect(verifyTvToken("game-123", 12345)).toBe(false);
    expect(verifyTvToken("game-123", null)).toBe(false);
    expect(verifyTvToken("game-123", undefined)).toBe(false);
  });

  it("another game's valid token is not accepted as this game's token", () => {
    const otherToken = createTvToken("other-game");
    expect(verifyTvToken("game-123", otherToken)).toBe(false);
  });
});
