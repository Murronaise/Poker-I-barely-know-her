import { describe, expect, it } from "vitest";
import { oldNightId, paidTicks, readOldNight, type OldNight } from "./old-night";

const NOW = new Date("2026-12-24T12:00:00Z");
const good = {
  id: "old-abc123def456",
  date: "2024-03-16",
  duration: "4h",
  blinds: "",
  location: "The shed",
  players: [
    { name: "Ann", buyIn: 20, cashOut: 45.5, food: 0 },
    { name: "Bob", buyIn: 30, cashOut: 4.5, food: 5 },
    { name: "Cy", buyIn: 10, cashOut: 10, food: 0, guest: true },
  ],
};
const problem = (patch: object) => (readOldNight({ ...good, ...patch }, NOW) as { problem?: string }).problem;

describe("reading an old night", () => {
  it("takes a good one, and counts it as paid up unless told otherwise", () => {
    expect(readOldNight(good, NOW)).toMatchObject({ date: "2024-03-16", paidUp: true, players: [{ name: "Ann" }, { name: "Bob" }, { name: "Cy", guest: true }] });
    expect(readOldNight({ ...good, paidUp: false }, NOW)).toMatchObject({ paidUp: false });
    expect(problem({ duration: "" })).toBeUndefined();
    expect(readOldNight({ ...good, id: oldNightId() }, NOW)).not.toHaveProperty("problem");
  });
  it("says what's wrong in words", () => {
    expect(problem({ date: "2027-01-01" })).toMatch(/hasn't happened/);
    expect(problem({ date: "2024-02-31" })).toMatch(/Pick the date/);
    expect(problem({ date: "1904-03-16" })).toMatch(/year/);
    expect(problem({ duration: "ages" })).toMatch(/how long/);
    expect(problem({ players: good.players.slice(0, 1) })).toMatch(/two players/);
    expect(problem({ players: [good.players[0], { ...good.players[0], name: "ann" }] })).toMatch(/twice/);
    expect(problem({ players: good.players.slice(0, 2).map((p) => ({ ...p, cashOut: 1 })) })).toMatch(/must equal/);
    expect(problem({ players: good.players.map((p) => ({ ...p, buyIn: "20" })) })).toMatch(/invalid amount/);
    expect(problem({ id: "abc" })).toBeTruthy();
    expect(readOldNight(null, NOW)).toHaveProperty("problem");
  });
});

it("ticks everyone who owed or was owed, for exactly that", () => {
  expect(paidTicks(readOldNight(good, NOW) as OldNight)).toEqual([
    { player_key: "ann", player_name: "Ann", settled_amount_pence: expect.any(Number) },
    { player_key: "bob", player_name: "Bob", settled_amount_pence: expect.any(Number) },
  ]);
});
