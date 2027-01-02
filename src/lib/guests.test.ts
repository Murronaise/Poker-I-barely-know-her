import { describe, expect, it } from "vitest";
import type { HistoricalGame } from "./historical-games";
import { checkGuestName, guestSettleLine, rankTable, splitGuests, withGuests } from "./guests";

const base: HistoricalGame = {
  id: "g1",
  date: "1 Dec 2026",
  duration: "3h 00m",
  blinds: "£0.25 / £0.50",
  totalPot: 75,
  location: "Toby's",
  players: [{ name: "Toby", buyIn: 25, cashOut: 50, food: 0 }],
};

describe("withGuests", () => {
  it("returns the same game when there are no guests", () => {
    expect(withGuests(base)).toBe(base);
    expect(withGuests({ ...base, guests: [] })).toEqual({ ...base, guests: [] });
  });
  it("appends guests flagged as guests and drops the guests field", () => {
    const g = withGuests({ ...base, guests: [{ name: "Dan", buyIn: 25, cashOut: 0, food: 0 }] });
    expect(g.guests).toBeUndefined();
    expect(g.players.map((p) => [p.name, p.guest])).toEqual([["Toby", undefined], ["Dan", true]]);
  });
});

describe("rankTable", () => {
  it("lets a guest who won the most come first and counts them in the table", () => {
    const table = rankTable({ ...base, guests: [{ name: "Dan", buyIn: 25, cashOut: 75, food: 0 }] });
    expect(table.map((p) => [p.name, p.net, p.guest])).toEqual([
      ["Dan", 50, true],
      ["Toby", 25, undefined],
    ]);
  });
  it("ranks a guest-free game without reordering the stored rows", () => {
    const game = {
      ...base,
      players: [
        { name: "Kai", buyIn: 25, cashOut: 0, food: 0 },
        { name: "Toby", buyIn: 25, cashOut: 50, food: 0 },
      ],
    };
    expect(rankTable(game).map((p) => p.name)).toEqual(["Toby", "Kai"]);
    expect(game.players.map((p) => p.name)).toEqual(["Kai", "Toby"]);
  });
});

describe("splitGuests", () => {
  it("separates flagged rows", () => {
    const r = splitGuests([{ n: 1 }, { n: 2, guest: true }]);
    expect(r.players).toEqual([{ n: 1 }]);
    expect(r.guests).toEqual([{ n: 2, guest: true }]);
  });
});

describe("checkGuestName", () => {
  it("accepts and tidies a new name", () => {
    expect(checkGuestName("  Dan   the  Man ", ["Toby"], ["Toby"])).toEqual({ ok: true, name: "Dan the Man" });
  });
  it("rejects blanks, long names, table duplicates and registered names", () => {
    expect(checkGuestName("  ", [], []).ok).toBe(false);
    expect(checkGuestName("x".repeat(31), [], []).ok).toBe(false);
    expect(checkGuestName("dan", [], ["Dan"]).ok).toBe(false);
    const reg = checkGuestName("TOBY", ["Toby"], []);
    expect(reg.ok).toBe(false);
  });
});

describe("guestSettleLine", () => {
  it("says who pays whom", () => {
    expect(guestSettleLine({ name: "a", buyIn: 25, cashOut: 50, food: 0 })).toBe("host pays them £25.00");
    expect(guestSettleLine({ name: "a", buyIn: 25, cashOut: 0, food: 0 })).toBe("they pay the host £25.00");
    expect(guestSettleLine({ name: "a", buyIn: 25, cashOut: 25, food: 0 })).toBe("all square");
  });
  it("takes their food off, which can turn a win into money owed", () => {
    expect(guestSettleLine({ name: "a", buyIn: 25, cashOut: 0, food: 10 })).toBe("they pay the host £35.00, with £10.00 of food");
    expect(guestSettleLine({ name: "a", buyIn: 25, cashOut: 30, food: 10 })).toBe("they pay the host £5.00, with £10.00 of food");
    expect(guestSettleLine({ name: "a", buyIn: 25, cashOut: 38.5, food: 13.5 })).toBe("all square, with £13.50 of food");
  });
});
