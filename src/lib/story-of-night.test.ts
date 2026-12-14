import { describe, expect, it } from "vitest";
import type { GameEventRow } from "./game-events-db";
import {
  computeFirstOut,
  computeMostRebuys,
  computeBiggestComeback,
  computeStoryOfTheNight,
  hasStory,
  COMEBACK_THRESHOLD_PENCE,
} from "./story-of-night";

const START = "2026-12-13T20:00:00.000Z";

let nextId = 1;
const row = (over: Partial<GameEventRow> = {}): GameEventRow => ({
  // Only consumes the shared auto-counter when the caller doesn't pin an
  // explicit id — so a test that mixes auto-id rows with explicit ids (to
  // set up a specific reverts_event_id) can never collide with the counter.
  id: over.id ?? nextId++,
  event_type: "buyin",
  player_name: "Kai",
  amount_pence: 2500,
  reverts_event_id: null,
  delta_pence: null,
  label: "",
  occurred_at: START,
  ...over,
});

const minutesAfterStart = (m: number) => new Date(new Date(START).getTime() + m * 60_000).toISOString();

describe("computeFirstOut", () => {
  it("returns null with no event log at all", () => {
    expect(computeFirstOut([])).toBeNull();
  });

  it("returns null when there's a log but nobody busted", () => {
    const rows = [row({ event_type: "start", player_name: undefined, occurred_at: START }), row({ event_type: "buyin" })];
    expect(computeFirstOut(rows)).toBeNull();
  });

  it("returns null when there's no 'start' marker to measure minutes from", () => {
    const rows = [row({ event_type: "bust", player_name: "Kai", occurred_at: minutesAfterStart(10) })];
    expect(computeFirstOut(rows)).toBeNull();
  });

  it("picks the earliest bust and reports minutes since the start event", () => {
    const rows = [
      row({ event_type: "start", occurred_at: START }),
      row({ event_type: "bust", player_name: "Mo", occurred_at: minutesAfterStart(38) }),
      row({ event_type: "bust", player_name: "Sam", occurred_at: minutesAfterStart(60) }),
    ];
    expect(computeFirstOut(rows)).toEqual({ player: "Mo", minutesIn: 38 });
  });

  it("ignores a bust that was undone", () => {
    // Explicit, obviously-distinct ids throughout: this test checks exact
    // id-based revert matching, so it must not rely on the shared `nextId`
    // auto-counter (shared across every test in this file) for anything
    // that `reverts_event_id` needs to line up against.
    const start = row({ id: 900, event_type: "start", occurred_at: START });
    const bust1 = row({ id: 901, event_type: "bust", player_name: "Mo", occurred_at: minutesAfterStart(10) });
    const undo = row({ id: 902, event_type: "undo", player_name: "Mo", reverts_event_id: 901, occurred_at: minutesAfterStart(11) });
    const bust2 = row({ id: 903, event_type: "bust", player_name: "Sam", occurred_at: minutesAfterStart(45) });
    const rows = [start, bust1, undo, bust2];
    expect(computeFirstOut(rows)).toEqual({ player: "Sam", minutesIn: 45 });
  });

  it("works for a single-player game", () => {
    const rows = [
      row({ event_type: "start", occurred_at: START }),
      row({ event_type: "bust", player_name: "Solo", occurred_at: minutesAfterStart(5) }),
    ];
    expect(computeFirstOut(rows)).toEqual({ player: "Solo", minutesIn: 5 });
  });
});

describe("computeMostRebuys", () => {
  it("returns null with no event log at all", () => {
    expect(computeMostRebuys([])).toBeNull();
  });

  it("returns null when nobody rebought", () => {
    const rows = [row({ event_type: "start" }), row({ event_type: "buyin" }), row({ event_type: "bust" })];
    expect(computeMostRebuys(rows)).toBeNull();
  });

  it("picks whoever rebought the most times", () => {
    const rows = [
      row({ event_type: "rebuy", player_name: "Mo", amount_pence: 2000 }),
      row({ event_type: "rebuy", player_name: "Mo", amount_pence: 2000 }),
      row({ event_type: "rebuy", player_name: "Mo", amount_pence: 2000 }),
      row({ event_type: "rebuy", player_name: "Sam", amount_pence: 2500 }),
    ];
    expect(computeMostRebuys(rows)).toEqual({ player: "Mo", rebuys: 3, totalPence: 6000 });
  });

  it("breaks a count tie by whoever topped up more money", () => {
    const rows = [
      row({ event_type: "rebuy", player_name: "Mo", amount_pence: 1000 }),
      row({ event_type: "rebuy", player_name: "Mo", amount_pence: 1000 }),
      row({ event_type: "rebuy", player_name: "Sam", amount_pence: 3000 }),
      row({ event_type: "rebuy", player_name: "Sam", amount_pence: 3000 }),
    ];
    expect(computeMostRebuys(rows)?.player).toBe("Sam");
  });

  it("breaks a full tie (count and total) alphabetically", () => {
    const rows = [
      row({ event_type: "rebuy", player_name: "Zed", amount_pence: 2000 }),
      row({ event_type: "rebuy", player_name: "Ann", amount_pence: 2000 }),
    ];
    expect(computeMostRebuys(rows)?.player).toBe("Ann");
  });

  it("doesn't count a rebuy that was undone", () => {
    const r1 = row({ id: 20, event_type: "rebuy", player_name: "Mo", amount_pence: 2000 });
    const undo = row({ id: 21, event_type: "undo", player_name: "Mo", reverts_event_id: 20 });
    const r2 = row({ id: 22, event_type: "rebuy", player_name: "Sam", amount_pence: 1000 });
    expect(computeMostRebuys([r1, undo, r2])).toEqual({ player: "Sam", rebuys: 1, totalPence: 1000 });
  });

  it("works for a single-player game", () => {
    const rows = [row({ event_type: "rebuy", player_name: "Solo", amount_pence: 2500 })];
    expect(computeMostRebuys(rows)).toEqual({ player: "Solo", rebuys: 1, totalPence: 2500 });
  });
});

describe("computeBiggestComeback", () => {
  it("returns null with no event log at all", () => {
    expect(computeBiggestComeback([], new Map())).toBeNull();
  });

  it("returns null when the low point doesn't clear the threshold", () => {
    const rows = [
      row({ event_type: "start", occurred_at: START }),
      row({ event_type: "buyin", player_name: "Toby", amount_pence: COMEBACK_THRESHOLD_PENCE - 1, occurred_at: minutesAfterStart(0) }),
    ];
    const finalNets = new Map([["toby", 1000]]);
    expect(computeBiggestComeback(rows, finalNets)).toBeNull();
  });

  it("returns a candidate once the low point clears the threshold and the player finished positive", () => {
    const rows = [
      row({ event_type: "start", occurred_at: START }),
      row({ event_type: "buyin", player_name: "Toby", amount_pence: 2500, occurred_at: minutesAfterStart(0) }),
      row({ event_type: "rebuy", player_name: "Toby", amount_pence: 1500, occurred_at: minutesAfterStart(45) }),
    ];
    // Down £40 at the 45-minute mark (their last rebuy), finished +£64.50.
    const finalNets = new Map([["toby", 6450]]);
    expect(computeBiggestComeback(rows, finalNets)).toEqual({
      player: "Toby",
      lowPence: -4000,
      finalPence: 6450,
      minutesIn: 45,
    });
  });

  it("excludes a player who never finished positive", () => {
    const rows = [
      row({ event_type: "start", occurred_at: START }),
      row({ event_type: "buyin", player_name: "Toby", amount_pence: 4000, occurred_at: minutesAfterStart(0) }),
    ];
    const finalNets = new Map([["toby", -500]]);
    expect(computeBiggestComeback(rows, finalNets)).toBeNull();
  });

  it("excludes a player with no final-net entry at all (shouldn't happen, but don't crash)", () => {
    const rows = [row({ event_type: "buyin", player_name: "Toby", amount_pence: 4000, occurred_at: START })];
    expect(computeBiggestComeback(rows, new Map())).toBeNull();
  });

  it("picks the bigger swing when two players both clear the threshold", () => {
    const rows = [
      row({ event_type: "start", occurred_at: START }),
      row({ event_type: "buyin", player_name: "Toby", amount_pence: 4000, occurred_at: minutesAfterStart(10) }),
      row({ event_type: "buyin", player_name: "Kai", amount_pence: 1000, occurred_at: minutesAfterStart(10) }),
    ];
    const finalNets = new Map([
      ["toby", 500], // swing = 500 - (-4000) = 4500
      ["kai", 6000], // swing = 6000 - (-1000) = 7000, bigger swing wins
    ]);
    expect(computeBiggestComeback(rows, finalNets)?.player).toBe("Kai");
  });

  it("breaks a tied swing by the bigger final net, then by name", () => {
    const rows = [
      row({ event_type: "start", occurred_at: START }),
      row({ event_type: "buyin", player_name: "Zed", amount_pence: 2000, occurred_at: minutesAfterStart(5) }),
      row({ event_type: "buyin", player_name: "Ann", amount_pence: 1000, occurred_at: minutesAfterStart(5) }),
    ];
    // Zed: low -2000, final 3000 -> swing 5000. Ann: low -1000, final 4000 -> swing 5000 (tie).
    // Ann's final net is bigger, so Ann wins the tie.
    const finalNets = new Map([
      ["zed", 3000],
      ["ann", 4000],
    ]);
    expect(computeBiggestComeback(rows, finalNets)?.player).toBe("Ann");
  });

  it("works for a single-player game", () => {
    const rows = [
      row({ event_type: "start", occurred_at: START }),
      row({ event_type: "buyin", player_name: "Solo", amount_pence: 3000, occurred_at: minutesAfterStart(0) }),
    ];
    const finalNets = new Map([["solo", 1000]]);
    expect(computeBiggestComeback(rows, finalNets)).toEqual({
      player: "Solo",
      lowPence: -3000,
      finalPence: 1000,
      minutesIn: 0,
    });
  });

  it("doesn't count an undone rebuy toward the invested total", () => {
    const b = row({ id: 30, event_type: "buyin", player_name: "Toby", amount_pence: 2500, occurred_at: minutesAfterStart(0) });
    const r = row({ id: 31, event_type: "rebuy", player_name: "Toby", amount_pence: 5000, occurred_at: minutesAfterStart(5) });
    const undo = row({ id: 32, event_type: "undo", player_name: "Toby", reverts_event_id: 31, occurred_at: minutesAfterStart(6) });
    const rows = [row({ event_type: "start", occurred_at: START }), b, r, undo];
    const finalNets = new Map([["toby", 1000]]);
    // Without the undone £50 rebuy, invested = £25, which doesn't clear £5... wait it does (2500 > 500).
    // Low should be -2500 (the undone rebuy excluded), not -7500.
    expect(computeBiggestComeback(rows, finalNets)).toEqual({
      player: "Toby",
      lowPence: -2500,
      finalPence: 1000,
      minutesIn: 0,
    });
  });
});

describe("computeStoryOfTheNight / hasStory", () => {
  it("every line is null, and hasStory is false, for an empty event log", () => {
    const story = computeStoryOfTheNight([], new Map());
    expect(story).toEqual({ firstOut: null, mostRebuys: null, biggestComeback: null });
    expect(hasStory(story)).toBe(false);
  });

  it("hasStory is true when at least one line applies", () => {
    const rows = [row({ event_type: "rebuy", player_name: "Mo", amount_pence: 2000 })];
    const story = computeStoryOfTheNight(rows, new Map());
    expect(story.mostRebuys).not.toBeNull();
    expect(story.firstOut).toBeNull();
    expect(story.biggestComeback).toBeNull();
    expect(hasStory(story)).toBe(true);
  });
});
