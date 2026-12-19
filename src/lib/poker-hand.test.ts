import { describe, expect, it } from "vitest";
import {
  bestHoldemHand,
  bestOmahaHand,
  compareHandValues,
  computeOuts,
  evaluate5,
  HandCategory,
  type Card,
} from "./poker-hand";

const c = (spec: string): Card => {
  const suit = spec.slice(-1) as Card["suit"];
  const rankStr = spec.slice(0, -1);
  const rank =
    rankStr === "A" ? 14 : rankStr === "K" ? 13 : rankStr === "Q" ? 12 : rankStr === "J" ? 11 : Number(rankStr);
  return { rank, suit };
};
const cards = (specs: string[]): Card[] => specs.map(c);

describe("evaluate5 — standard hand ranking", () => {
  it("ranks a plain pair", () => {
    const v = evaluate5(cards(["9s", "9h", "4d", "7c", "2h"]));
    expect(v.category).toBe(HandCategory.Pair);
    expect(v.tiebreak).toEqual([9, 7, 4, 2]);
  });

  it("ranks two pair, higher pair first", () => {
    const v = evaluate5(cards(["4s", "4h", "9d", "9c", "2h"]));
    expect(v.category).toBe(HandCategory.TwoPair);
    expect(v.tiebreak).toEqual([9, 4, 2]);
  });

  it("ranks three of a kind", () => {
    const v = evaluate5(cards(["7s", "7h", "7d", "Kc", "2h"]));
    expect(v.category).toBe(HandCategory.ThreeOfAKind);
    expect(v.tiebreak).toEqual([7, 13, 2]);
  });

  it("ranks a flush by its five cards, high to low", () => {
    const v = evaluate5(cards(["2h", "9h", "7h", "Kh", "4h"]));
    expect(v.category).toBe(HandCategory.Flush);
    expect(v.tiebreak).toEqual([13, 9, 7, 4, 2]);
  });

  it("ranks a straight", () => {
    const v = evaluate5(cards(["6s", "7h", "8d", "9c", "10h"]));
    expect(v.category).toBe(HandCategory.Straight);
    expect(v.tiebreak).toEqual([10]);
  });

  it("ranks the wheel (A-2-3-4-5) as a 5-high straight, not ace-high", () => {
    const v = evaluate5(cards(["As", "2h", "3d", "4c", "5h"]));
    expect(v.category).toBe(HandCategory.Straight);
    expect(v.tiebreak).toEqual([5]);
  });

  it("does not mistake a non-sequential hand for a straight", () => {
    const v = evaluate5(cards(["As", "2h", "3d", "4c", "9h"]));
    expect(v.category).not.toBe(HandCategory.Straight);
  });

  it("ranks a full house, trips over the pair", () => {
    const v = evaluate5(cards(["Ks", "Kh", "Kd", "4c", "4h"]));
    expect(v.category).toBe(HandCategory.FullHouse);
    expect(v.tiebreak).toEqual([13, 4]);
  });

  it("ranks four of a kind", () => {
    const v = evaluate5(cards(["7s", "7h", "7d", "7c", "Kh"]));
    expect(v.category).toBe(HandCategory.FourOfAKind);
    expect(v.tiebreak).toEqual([7, 13]);
  });

  it("ranks a straight flush", () => {
    const v = evaluate5(cards(["9h", "10h", "Jh", "Qh", "Kh"]));
    expect(v.category).toBe(HandCategory.StraightFlush);
    expect(v.tiebreak).toEqual([13]);
  });

  it("ranks a wheel straight flush correctly below a 6-high straight flush", () => {
    const wheel = evaluate5(cards(["Ah", "2h", "3h", "4h", "5h"]));
    const sixHigh = evaluate5(cards(["2d", "3d", "4d", "5d", "6d"]));
    expect(wheel.category).toBe(HandCategory.StraightFlush);
    expect(wheel.tiebreak).toEqual([5]);
    expect(compareHandValues(sixHigh, wheel)).toBe(1);
  });

  it("breaks a tie between two pairs of Kings by kicker", () => {
    const strongerKicker = evaluate5(cards(["Ks", "Kh", "Ad", "7c", "2h"]));
    const weakerKicker = evaluate5(cards(["Kd", "Kc", "Qd", "7h", "2d"]));
    expect(compareHandValues(strongerKicker, weakerKicker)).toBe(1);
    expect(compareHandValues(weakerKicker, strongerKicker)).toBe(-1);
  });

  it("treats identical hands as equal", () => {
    const a = evaluate5(cards(["9s", "9h", "4d", "7c", "2h"]));
    const b = evaluate5(cards(["9d", "9c", "4h", "7s", "2d"]));
    expect(compareHandValues(a, b)).toBe(0);
  });
});

describe("bestHoldemHand — best 5 of any combination", () => {
  it("picks the best 5-card hand out of hole + board", () => {
    const hole = cards(["Ah", "Kh"]);
    const board = cards(["Qh", "Jh", "10h", "2c", "3d"]);
    const v = bestHoldemHand(hole, board);
    expect(v.category).toBe(HandCategory.StraightFlush);
    expect(v.tiebreak).toEqual([14]); // royal flush, treated as ace-high straight flush
  });

  it("uses both hole cards when that makes the better hand", () => {
    const hole = cards(["9s", "9h"]);
    const board = cards(["9d", "4c", "4h", "2s", "7d"]);
    const v = bestHoldemHand(hole, board);
    expect(v.category).toBe(HandCategory.FullHouse);
    expect(v.tiebreak).toEqual([9, 4]);
  });
});

describe("bestOmahaHand — exactly 2 hole + exactly 3 board", () => {
  it("builds a flush only when 2 of the hole cards share the flush suit", () => {
    const hole = cards(["Ah", "9h", "3c", "7d"]);
    const board = cards(["2h", "5h", "Kh", "4d"]);
    const v = bestOmahaHand(hole, board);
    expect(v.category).toBe(HandCategory.Flush);
    // Must use exactly 2 hole cards (Ah, 9h) + exactly 3 board cards.
    expect(v.tiebreak).toEqual([14, 13, 9, 5, 2]);
  });

  it(
    "rejects a flush that would need only 1 hole card, unlike a naive best-5-of-everything evaluator",
    () => {
      // Classic Omaha trap: the board alone shows 4 cards of one suit, and the
      // player holds only ONE card of that suit. A Hold'em-style "best 5 of
      // all 8 cards" evaluator happily builds a flush from 1 hole + 4 board
      // cards — illegal in Omaha, which requires exactly 2 hole cards.
      const hole = cards(["Ah", "3c", "7d", "9s"]);
      const board = cards(["2h", "5h", "9h", "Kh"]);

      // The naive (wrong) approach: ignore the 2-and-3 split and just take the
      // best 5 cards out of the combined pool, the way bestHoldemHand does.
      const naive = bestHoldemHand(hole, board);
      expect(naive.category).toBe(HandCategory.Flush); // Ah + 2h,5h,9h,Kh — illegal in Omaha

      // The correct Omaha answer cannot use that flush (only Ah is a heart in
      // hole, and Omaha needs exactly 2 hole cards of the suit). The best it
      // can do is pair the 9s (hole) with the 9h (board).
      const correct = bestOmahaHand(hole, board);
      expect(correct.category).toBe(HandCategory.Pair);
      expect(correct.tiebreak).toEqual([9, 14, 13, 5]);
      expect(compareHandValues(naive, correct)).toBe(1);
    },
  );

  it("never uses 3 hole cards even if that would make a better hand", () => {
    // Hole has three Kings; a naive evaluator might want to use all three
    // plus 2 board cards for trips without ever pairing the board, but Omaha
    // never allows more than 2 hole cards.
    const hole = cards(["Ks", "Kh", "Kd", "2c"]);
    const board = cards(["7h", "8d", "9c", "4s"]);
    const v = bestOmahaHand(hole, board);
    // With exactly 2 Kings allowed, the best is a pair of Kings (no board
    // King to make trips), not three-of-a-kind.
    expect(v.category).toBe(HandCategory.Pair);
    expect(v.tiebreak[0]).toBe(13);
  });

  it("requires at least a 3-card board", () => {
    expect(() => bestOmahaHand(cards(["As", "Ks", "Qs", "Js"]), cards(["2h", "3h"]))).toThrow();
  });
});

describe("computeOuts — draws at the flop and turn", () => {
  it("counts flush outs on the flop", () => {
    // Four hearts between hole + board (flush draw), 9 hearts remain unseen.
    const hole = cards(["Ah", "Kh", "3c", "7d"]);
    const board = cards(["2h", "9h", "4d"]);
    const result = computeOuts("omaha", hole, board);
    const flushDraw = result.draws.find((d) => d.category === HandCategory.Flush);
    expect(flushDraw?.outs).toBe(9);
  });

  it("counts straight outs on the turn", () => {
    // Open-ended straight draw: 9,10 in hand-ish shape with 7,8 on board — any
    // 6 or J completes it. Use Hold'em for a simple, unambiguous setup.
    const hole = cards(["9s", "10d"]);
    const board = cards(["7h", "8d", "2c", "3s"]);
    const result = computeOuts("holdem", hole, board);
    const straightDraw = result.draws.find((d) => d.category === HandCategory.Straight);
    expect(straightDraw?.outs).toBe(8); // four 6s + four Jacks
  });

  it("throws once the river is down — nothing left to draw to", () => {
    const hole = cards(["9s", "10d"]);
    const board = cards(["7h", "8d", "2c", "3s", "4h"]);
    expect(() => computeOuts("holdem", hole, board)).toThrow();
  });
});
