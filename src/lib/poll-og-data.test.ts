import { describe, it, expect } from "vitest";
import { buildPollTiles, formatPollTileDate, optionIdsForTiles } from "./poll-og-data";

describe("formatPollTileDate", () => {
  it("formats as weekday day month", () => {
    expect(formatPollTileDate("2027-01-08")).toBe("Fri 8 Jan");
  });
});

describe("buildPollTiles", () => {
  const polls = [
    { id: "p1", status: "open", confirmed_option_id: null },
    { id: "p2", status: "confirmed", confirmed_option_id: "c1" },
    { id: "p3", status: "cancelled", confirmed_option_id: null },
  ];
  const options = [
    { id: "a", poll_id: "p1", game_date: "2027-01-08" },
    { id: "b", poll_id: "p1", game_date: "2027-01-09" },
    { id: "old", poll_id: "p1", game_date: "2026-12-01" },
    { id: "c1", poll_id: "p2", game_date: "2027-01-15" },
    { id: "c2", poll_id: "p2", game_date: "2027-01-16" },
    { id: "x", poll_id: "p3", game_date: "2027-01-22" },
  ];
  const yes = new Map([["a", 4], ["b", 1]]);

  it("keeps upcoming open options and the confirmed one only, soonest first", () => {
    const tiles = buildPollTiles(polls, options, yes, "2026-12-10");
    expect(tiles.map((t) => t.date)).toEqual(["2027-01-08", "2027-01-09", "2027-01-15"]);
    expect(tiles[0]).toMatchObject({ yes: 4, gameOn: true, confirmed: false });
    expect(tiles[1]).toMatchObject({ yes: 1, gameOn: false });
    expect(tiles[2]).toMatchObject({ confirmed: true, gameOn: true });
  });
  it("limits the number of tiles", () => {
    expect(buildPollTiles(polls, options, yes, "2026-12-10", 4, 2)).toHaveLength(2);
  });

  it("marks a date confirmed when the admin locked it in (push_sends), even in an open poll", () => {
    const tiles = buildPollTiles(polls, options, yes, "2026-12-10", 4, 4, new Set(["2027-01-09"]));
    expect(tiles.find((t) => t.date === "2027-01-09")).toMatchObject({ confirmed: true, gameOn: true, yes: 1 });
    expect(tiles.find((t) => t.date === "2027-01-08")).toMatchObject({ confirmed: false });
  });
  it("ignores locked-in dates that are not on the card", () => {
    const tiles = buildPollTiles(polls, options, yes, "2026-12-10", 4, 4, new Set(["2027-01-22"]));
    expect(tiles.some((t) => t.date === "2027-01-22")).toBe(false);
  });
});

describe("optionIdsForTiles", () => {
  const polls = [
    { id: "p1", status: "open", confirmed_option_id: null },
    { id: "p2", status: "open", confirmed_option_id: null },
  ];
  const options = [
    { id: "a", poll_id: "p1", game_date: "2027-01-08" },
    { id: "b", poll_id: "p1", game_date: "2027-01-09" },
    { id: "c", poll_id: "p1", game_date: "2027-01-15" },
    { id: "d", poll_id: "p2", game_date: "2027-01-08" },
    { id: "e", poll_id: "p1", game_date: "2027-02-05" },
  ];

  it("only covers the dates the card shows (and every option on them)", () => {
    const tiles = buildPollTiles(polls, options, new Map(), "2026-12-10", 4, 3);
    expect(tiles.map((t) => t.date)).toEqual(["2027-01-08", "2027-01-09", "2027-01-15"]);
    const ids = optionIdsForTiles(polls, options, tiles, "2026-12-10");
    expect([...ids].sort()).toEqual(["a", "b", "c", "d"]);
    expect(ids.has("e")).toBe(false);
  });
});
