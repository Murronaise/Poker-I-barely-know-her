import { describe, expect, it } from "vitest";
import type { Card } from "@/lib/poker-hand";
import {
  cardsIn,
  createHandHelperDraft,
  describeSpace,
  lowToHigh,
  type HandHelperState,
  nextEmpty,
  nextHand,
  opponentsIn,
  placeCard,
  removeCard,
  reorderRow,
  stageOf,
  switchVariant,
  takenKeys,
  undoLast,
} from "./handHelper";

const card = (rank: number, suit: Card["suit"] = "s"): Card => ({ rank, suit });

/** Fills the next space over and over, the way tapping cards in does. */
function deal(s: HandHelperState, ...cards: Card[]): HandHelperState {
  return cards.reduce((state, c) => placeCard(state, nextEmpty(state)!, c), s);
}
const ranks = (row: (Card | null)[]) => row.map((c) => c?.rank ?? null);

const own = [card(14), card(13), card(12), card(11)];
const flop = [card(2, "h"), card(3, "h"), card(4, "h")];

describe("putting cards in", () => {
  it("fills your own four, then the table from left to right", () => {
    const s = deal(createHandHelperDraft(), ...own, ...flop);
    expect(ranks(s.hole)).toEqual([14, 13, 12, 11]);
    expect(ranks(s.board)).toEqual([2, 3, 4, null, null]);
    expect(nextEmpty(s)).toEqual({ row: "board", index: 3 });
  });

  it("knows when the hand is complete", () => {
    expect(nextEmpty(deal(createHandHelperDraft(), ...own, ...flop, card(5), card(6)))).toBeNull();
  });

  it("swaps a card in place, and Undo still takes back the last one entered", () => {
    const s = placeCard(deal(createHandHelperDraft(), ...own), { row: "hole", index: 0 }, card(9, "d"));
    expect(ranks(s.hole)).toEqual([9, 13, 12, 11]);
    expect(ranks(undoLast(s).hole)).toEqual([9, 13, 12, null]);
  });

  it("leaves a gap when one is taken out, and fills that gap next", () => {
    const s = removeCard(deal(createHandHelperDraft(), ...own, ...flop), { row: "board", index: 1 });
    expect(ranks(s.board)).toEqual([2, null, 4, null, null]);
    expect(nextEmpty(s)).toEqual({ row: "board", index: 1 });
    expect(cardsIn(s.board)).toHaveLength(2);
    // The gap isn't something Undo should try to take back again.
    expect(ranks(undoLast(s).board)).toEqual([2, null, null, null, null]);
  });

  it("lets you put a row in your own order", () => {
    const s = deal(createHandHelperDraft(), ...own, ...flop);
    expect(ranks(reorderRow(s, "hole", ["11s", "14s", "12s", "13s"]).hole)).toEqual([11, 14, 12, 13]);
    expect(ranks(reorderRow(s, "board", ["4h", "2h", "3h"]).board)).toEqual([4, 2, 3, null, null]);
    // A gap stays a gap.
    const gap = removeCard(s, { row: "board", index: 1 });
    expect(ranks(reorderRow(gap, "board", ["4h", "2h"]).board)).toEqual([4, null, 2, null, null]);
  });

  it("takes no notice of an order for cards that have changed since", () => {
    const s = deal(createHandHelperDraft(), ...own);
    for (const keys of [["14s", "13s", "12s"], ["14s", "13s", "12s", "9d"], ["14s", "14s", "13s", "12s"]]) expect(reorderRow(s, "hole", keys)).toBe(s);
  });

  it("undoes the last card you put in, even if you've moved it, and closes the gap", () => {
    const s = reorderRow(deal(createHandHelperDraft(), ...own, ...flop, card(9)), "board", ["9s", "2h", "3h", "4h"]);
    const once = undoLast(s);
    expect(ranks(once.board)).toEqual([2, 3, 4, null, null]);
    expect(nextEmpty(once)).toEqual({ row: "board", index: 3 });
    expect(ranks(undoLast(once).board)).toEqual([2, 3, null, null, null]);
  });

  it("has nothing to undo on an empty hand", () => {
    const s = createHandHelperDraft();
    expect(undoLast(s)).toBe(s);
  });

  it("won't offer a card that's in another space, but will offer the one being changed", () => {
    const s = deal(createHandHelperDraft(), ...own);
    expect(takenKeys(s, nextEmpty(s)).size).toBe(4);
    expect(takenKeys(s, { row: "hole", index: 0 }).size).toBe(3);
  });
});

describe("switching game and starting again", () => {
  it("loses nothing if you tap over to Hold'em by mistake and back again", () => {
    const before = deal(createHandHelperDraft(), ...own, ...flop);
    const holdem = switchVariant(before);
    expect(ranks(holdem.hole)).toEqual([14, 13]);
    expect(ranks(holdem.board)).toEqual([2, 3, 4, null, null]);
    expect(holdem.order).toHaveLength(5);
    expect(switchVariant(holdem)).toEqual(before);
  });

  it("doesn't bring a card back twice if it's been used on the table since", () => {
    const holdem = switchVariant(deal(createHandHelperDraft(), ...own));
    const omaha = switchVariant(deal(holdem, card(12)));
    expect(ranks(omaha.hole)).toEqual([14, 13, null, 11]);
    expect(ranks(omaha.board)).toEqual([12, null, null, null, null]);
    expect(nextEmpty(omaha)).toEqual({ row: "hole", index: 2 });
    expect(omaha.order).toHaveLength(4);
  });

  it("starts with two empty spaces when Omaha follows a hand of Hold'em", () => {
    const omaha = switchVariant(deal(nextHand(switchVariant(createHandHelperDraft())), card(9), card(8)));
    expect(ranks(omaha.hole)).toEqual([9, 8, null, null]);
  });

  it("clears the cards for the next hand but keeps the game, the cover and the number of others", () => {
    const s = nextHand({ ...switchVariant(deal(createHandHelperDraft(), ...own)), covered: true, opponents: 2 });
    expect(s).toEqual({
      variant: "holdem",
      hole: [null, null],
      board: [null, null, null, null, null],
      aside: [],
      arranged: false,
      order: [],
      opponents: 2,
      covered: true,
    });
  });
});

describe("low to high", () => {
  it("sorts your cards and the flop, and leaves the turn and river", () => {
    const s = deal(createHandHelperDraft(), ...own, card(9, "h"), card(3, "h"), card(4, "h"), card(2, "d"));
    const sorted = lowToHigh(s);
    expect(ranks(sorted.hole)).toEqual([11, 12, 13, 14]);
    expect(ranks(sorted.board)).toEqual([3, 4, 9, 2, null]);
    expect(lowToHigh(sorted)).toBe(sorted);
    // Undo still takes back the last card that went in.
    expect(ranks(undoLast(sorted).board)).toEqual([3, 4, 9, null, null]);
  });

  it("leaves your cards alone once you've put them in your own order", () => {
    const s = { ...deal(createHandHelperDraft(), ...own), arranged: true };
    expect(lowToHigh(s)).toBe(s);
  });
});

describe("the words and numbers around it", () => {
  it("says which card is next", () => {
    const s = createHandHelperDraft();
    expect(describeSpace(s, { row: "hole", index: 1 })).toBe("Your card 2 of 4");
    expect(describeSpace(s, { row: "board", index: 0 })).toBe("Flop, card 1 of 3");
    expect(describeSpace(s, { row: "board", index: 3 })).toBe("Turn");
    expect(describeSpace(s, { row: "board", index: 4 })).toBe("River");
  });

  it("knows when the hand moves on a stage", () => {
    expect([0, 2, 3, 4].map((index) => stageOf({ row: "board", index }))).toEqual(["flop", "flop", "turn", "river"]);
    expect(stageOf({ row: "hole", index: 3 })).toBe("own");
    expect(stageOf(null)).toBeNull();
  });

  it("counts everyone still in as an opponent, unless you've said otherwise", () => {
    const s = createHandHelperDraft();
    expect(opponentsIn(s, 7)).toBe(6);
    expect(opponentsIn(s, 1)).toBe(1);
    expect(opponentsIn(s, 10)).toBe(9);
    expect(opponentsIn(s, 12)).toBe(10);
    expect(opponentsIn({ ...s, opponents: 2 }, 7)).toBe(2);
    // Ten in the game, six of them playing: it stays at five others, hand after hand.
    expect(opponentsIn(nextHand(nextHand({ ...s, opponents: 5 })), 10)).toBe(5);
    expect(opponentsIn(nextHand(s), 10)).toBe(9);
  });
});
