import { describe, expect, it } from "vitest";
import {
  addPlayerBuyInText,
  resolveDefaultBuyIn,
  startingRoster,
} from "./live-buyin";

// BUG6: the buy-in chosen on the create-game form (e.g. £25) must reach the
// live table's buy-in fields — for a brand-new game (carried in the URL) and
// for a game reopened later as a bare /games/<id> (carried in the snapshot).

describe("resolveDefaultBuyIn", () => {
  it("reads the create form's ?buyin= value", () => {
    expect(resolveDefaultBuyIn("25", undefined)).toBe(25);
    expect(resolveDefaultBuyIn("12.5", undefined)).toBe(12.5);
  });

  it("falls back to the saved snapshot value when the URL has none", () => {
    expect(resolveDefaultBuyIn(null, 25)).toBe(25);
    expect(resolveDefaultBuyIn("", 20)).toBe(20);
  });

  it("prefers the URL over the snapshot", () => {
    expect(resolveDefaultBuyIn("50", 25)).toBe(50);
  });

  it("is 0 (blank) when nothing was chosen or the value is junk", () => {
    expect(resolveDefaultBuyIn(null, undefined)).toBe(0);
    expect(resolveDefaultBuyIn("abc", undefined)).toBe(0);
    expect(resolveDefaultBuyIn("-5", undefined)).toBe(0);
  });
});

describe("startingRoster", () => {
  it("gives every player the pre-filled buy-in", () => {
    expect(startingRoster(["Ann", "Bob"], 25)).toEqual([
      { name: "Ann", buyIn: 25, foodSpend: 0, cashOut: null },
      { name: "Bob", buyIn: 25, foodSpend: 0, cashOut: null },
    ]);
  });

  it("falls back to the two placeholder players when the URL has none", () => {
    const r = startingRoster([], 25);
    expect(r.map((p) => p.name)).toEqual(["Player A", "Player B"]);
    expect(r.every((p) => p.buyIn === 25)).toBe(true);
  });
});

describe("addPlayerBuyInText (the Add player dialog's buy-in field)", () => {
  it("is pre-filled with the night's buy-in", () => {
    expect(addPlayerBuyInText(25)).toBe("25");
  });

  it("is blank when no buy-in was set", () => {
    expect(addPlayerBuyInText(0)).toBe("");
  });

  it("is pre-filled on a resumed game that has no ?buyin= in the URL", () => {
    // Bare /games/<id>: URL empty, snapshot remembers the £25.
    expect(addPlayerBuyInText(resolveDefaultBuyIn(null, 25))).toBe("25");
  });
});
