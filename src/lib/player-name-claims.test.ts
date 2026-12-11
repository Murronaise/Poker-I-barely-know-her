import { describe, it, expect } from "vitest";
import {
  buildRosterNameSet,
  isRosterName,
  fallbackPlayerName,
  nameKey,
  rosterNameMessage,
  isSignupDbRefusal,
} from "./player-name-claims";
import { validatePlayerName } from "./validation";

describe("nameKey", () => {
  it("ignores case and outer spaces, like lower(btrim()) in SQL", () => {
    expect(nameKey("  Sam ")).toBe("sam");
    expect(nameKey("KAI")).toBe("kai");
  });
});

describe("buildRosterNameSet / isRosterName", () => {
  const roster = buildRosterNameSet({
    playerNames: ["Kai", "Toby", null],
    gamePlayerNames: ["Sam ", "", undefined],
    aliases: [{ alias_lower: "tobby", canonical_name: "Toby" }, { alias_lower: null, canonical_name: "Jo" }],
  });

  it("collects roster rows, game names and both sides of aliases", () => {
    expect([...roster].sort()).toEqual(["jo", "kai", "sam", "tobby", "toby"]);
  });

  it("matches regardless of case and stray spaces", () => {
    expect(isRosterName("kai", roster)).toBe(true);
    expect(isRosterName(" SAM ", roster)).toBe(true);
    expect(isRosterName("Tobby", roster)).toBe(true);
  });

  it("lets new names through", () => {
    expect(isRosterName("Kai B", roster)).toBe(false);
    expect(isRosterName("Newbie", roster)).toBe(false);
    expect(isRosterName("   ", roster)).toBe(false);
  });

  it("handles no sources", () => {
    expect(buildRosterNameSet({}).size).toBe(0);
  });
});

describe("fallbackPlayerName", () => {
  it("uses the first 8 hex digits of the user id, like the SQL trigger", () => {
    expect(fallbackPlayerName("1a2b3c4d-5e6f-7a8b-9c0d-112233445566")).toBe("Player-1a2b3c4d");
  });

  it("is always a valid player name", () => {
    expect(validatePlayerName(fallbackPlayerName("1a2b3c4d-5e6f-7a8b-9c0d-112233445566"))).toBeNull();
    expect(validatePlayerName(fallbackPlayerName(""))).toBeNull();
  });
});

describe("rosterNameMessage", () => {
  it("names the player and suggests a valid alternative", () => {
    const msg = rosterNameMessage(" Kai ");
    expect(msg).toContain('"Kai"');
    expect(msg).toContain("Kai B");
    expect(msg).toContain("Toby");
  });

  it("keeps the suggestion within the 24-character limit", () => {
    const long = "A".repeat(24);
    const suggestion = rosterNameMessage(long).match(/e\.g\. (.+?)\)/)?.[1] ?? "";
    expect(suggestion.length).toBeLessThanOrEqual(24);
    expect(validatePlayerName(suggestion)).toBeNull();
  });
});

describe("isSignupDbRefusal", () => {
  it("recognises Supabase's generic trigger failure", () => {
    expect(isSignupDbRefusal("Database error saving new user")).toBe(true);
    expect(isSignupDbRefusal("User already registered")).toBe(false);
    expect(isSignupDbRefusal(undefined)).toBe(false);
  });
});
