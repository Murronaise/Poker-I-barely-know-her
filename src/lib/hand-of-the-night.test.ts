import { describe, expect, it } from "vitest";
import { describeGameEventRow, type GameEventRow } from "./game-events-db";
import {
  findNightHand,
  nightHandCards,
  nightHandLabel,
  type NightHand,
  readNightHand,
  sameNightHand,
  savedNightHand,
} from "./hand-of-the-night";
import type { Card } from "./poker-hand";

const c = (rank: number, suit: Card["suit"]): Card => ({ rank, suit });

const boat: NightHand = {
  player: "Kai",
  own: [c(13, "s"), c(4, "c")],
  table: [c(13, "h"), c(13, "d"), c(4, "d")],
  beat: "Toby's flush, ace high",
};
const LABEL = "Hand of the Night: Kai's full house, kings over fours (beat Toby's flush, ace high) · K♠ 4♣ + K♥ K♦ 4♦";

describe("the line in the log", () => {
  it("reads as a sentence, with the cards after it", () => {
    expect(nightHandLabel(boat)).toBe(LABEL);
  });

  it("reads back as the same hand", () => {
    expect(readNightHand("Kai", LABEL)).toEqual(boat);
  });

  it("copes with tens, nobody else showing, and a Hold'em hand that's all on the table", () => {
    const lone: NightHand = { ...boat, own: [c(10, "s"), c(10, "h")], table: [c(10, "d"), c(9, "s"), c(2, "c")], beat: null };
    expect(readNightHand("Kai", nightHandLabel(lone))).toEqual(lone);
    const board: NightHand = { player: "Kai", own: [], table: [10, 11, 12, 13, 14].map((r) => c(r, "h")), beat: null };
    expect(nightHandLabel(board)).toBe("Hand of the Night: Kai's royal flush · 10♥ J♥ Q♥ K♥ A♥");
    expect(readNightHand("Kai", nightHandLabel(board))).toEqual(board);
  });

  it("ignores a line it can't read", () => {
    for (const label of ["", "Hand of the Night: Kai's flush", "x · K♠ 4♣ + K♥ K♦", "x · K♠ 4♣ + K♥ K♦ K♦", "x · K♠ Z♣ + K♥ K♦ 4♦"]) {
      expect(readNightHand("Kai", label)).toBeNull();
    }
    expect(readNightHand(null, LABEL)).toBeNull();
  });
});

it("lays the five cards out with the pair or three first, and knows whose they were", () => {
  expect(nightHandCards(boat).map(({ card, own }) => [card.rank, own])).toEqual([
    [13, true],
    [13, false],
    [13, false],
    [4, true],
    [4, false],
  ]);
});

it("knows the same hand whatever order the cards are in", () => {
  expect(sameNightHand(boat, { ...boat, own: [...boat.own].reverse(), beat: null })).toBe(true);
  expect(sameNightHand(boat, { ...boat, player: "Toby" })).toBe(false);
  expect(sameNightHand(null, null)).toBe(false);
});

describe("which one counts", () => {
  const row = (over: Partial<GameEventRow>): GameEventRow => ({
    id: 1,
    event_type: "hand",
    player_name: "Kai",
    amount_pence: null,
    reverts_event_id: null,
    delta_pence: null,
    label: LABEL,
    occurred_at: "2026-12-22T21:00:00Z",
    ...over,
  });
  const flush = nightHandLabel({
    player: "Toby",
    own: [c(14, "s"), c(9, "s")],
    table: [c(2, "s"), c(5, "s"), c(11, "s")],
    beat: null,
  });

  it("is the last one saved", () => {
    const later = row({ id: 2, player_name: "Toby", label: flush, occurred_at: "2026-12-22T22:00:00Z" });
    expect(savedNightHand([later, row({})])?.hand.player).toBe("Toby");
  });

  it("goes back to the one before if the last was taken back", () => {
    const later = row({ id: 2, player_name: "Toby", label: flush, occurred_at: "2026-12-22T22:00:00Z" });
    const back = row({ id: 3, event_type: "undo", player_name: "Toby", reverts_event_id: 2, label: "taken back" });
    expect(savedNightHand([row({}), later, back])?.hand.player).toBe("Kai");
  });

  it("is nobody's when none was saved", () => {
    expect(savedNightHand([])).toBeNull();
    expect(findNightHand([{ id: 1, type: "bust", player: "Kai", label: "Kai busted out", at: 0 }])).toBeNull();
  });

  it("is the only one in the finished game's log", () => {
    const first = row({ id: 2, player_name: "Toby", label: flush, occurred_at: "2026-12-22T20:00:00Z" });
    expect(describeGameEventRow(first, [first, row({})])).toBeNull();
    expect(describeGameEventRow(row({}), [first, row({})])).toMatchObject({
      boldText: "Kai",
      suffix: " had the Hand of the Night: full house, kings over fours",
      amountPence: null,
    });
    const back = row({ id: 3, event_type: "undo", reverts_event_id: 1, label: "taken back" });
    expect(describeGameEventRow(back, [row({}), back])).toBeNull();
  });
});
