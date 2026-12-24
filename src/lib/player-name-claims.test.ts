import { describe, it, expect } from "vitest";
import { fallbackPlayerName, renameHint } from "./player-name-claims";
import { validatePlayerName } from "./validation";

describe("fallbackPlayerName", () => {
  it("uses the first 8 hex digits of the user id, like the SQL trigger", () => {
    expect(fallbackPlayerName("1a2b3c4d-5e6f-7a8b-9c0d-112233445566")).toBe("Player-1a2b3c4d");
  });

  it("is always a valid player name", () => {
    expect(validatePlayerName(fallbackPlayerName("1a2b3c4d-5e6f-7a8b-9c0d-112233445566"))).toBeNull();
    expect(validatePlayerName(fallbackPlayerName(""))).toBeNull();
  });

  it("never depends on an email address", () => {
    expect(fallbackPlayerName("00000000-0000-0000-0000-000000000000")).toBe("Player-00000000");
  });
});

describe("renameHint", () => {
  it("points players at Toby", () => {
    expect(renameHint("Marcus")).toBe("Ask Marcus to rename");
  });
});
