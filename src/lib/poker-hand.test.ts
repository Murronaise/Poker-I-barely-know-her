import { describe, expect, it } from "vitest";
import {
  bestHoldemHand,
  bestOmahaHand,
  boardThreats,
  combinations,
  compareHandValues,
  computeOuts,
  describeHand,
  evaluate5,
  HandCategory,
  handParts,
  layOut,
  omahaTrap,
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

describe("saying what a hand is", () => {
  it.each([
    ["As Ks Qs Js 10s", "Royal flush"],
    ["9h 8h 7h 6h 5h", "Straight flush, nine high"],
    ["6s 6h 6d 6c 2h", "Four sixes"],
    ["Ks Kh Kd 4c 4h", "Full house, kings over fours"],
    ["Ah 9h 7h 4h 2h", "Flush, ace high"],
    ["Ah 2s 3d 4c 5h", "Straight, five high"],
    ["8s 8h 8d Kc 2h", "Three eights"],
    ["Qs Qh 5d 5c 2h", "Two pair, queens and fives"],
    ["6s 6h Ad 9c 2h", "Pair of sixes"],
    ["As Jh 9d 4c 2h", "Ace high"],
  ])("%s is %s", (hand, words) => {
    expect(describeHand(evaluate5(cards(hand.split(" "))))).toBe(words);
  });

  it("lays the cards out the way you'd read them", () => {
    const order = (hand: string) =>
      layOut(evaluate5(cards(hand.split(" ")))).map((x) => x.rank);
    expect(order("2h 9s 7c 9h 4d")).toEqual([9, 9, 2, 4, 7]);
    expect(order("4c Ks 4h Kh Kd")).toEqual([13, 13, 13, 4, 4]);
    expect(order("9h Qd 10s Ks Jh")).toEqual([9, 10, 11, 12, 13]);
    // An ace-to-five straight starts with its ace, and a royal flush ends with it.
    expect(order("Ah 3d 5h 2s 4c")).toEqual([14, 2, 3, 4, 5]);
    expect(order("Qs As 10s Ks Js")).toEqual([10, 11, 12, 13, 14]);
  });

  it.each([
    ["Kc 8s 2h 8h 8d", [8, 8, 8], [2, 13]],
    ["2h 9s 7c 9h 4d", [9, 9], [2, 4, 7]],
    ["5s Qh Qd 3c 5c", [12, 12, 5, 5], [3]],
    ["6s 6h 2h 6d 6c", [6, 6, 6, 6], [2]],
    ["Kd 9s Ac 4h 2d", [14], [2, 4, 9, 13]],
    ["Ah 9h 7h 4h 2h", [2, 4, 7, 9, 14], []],
    ["4c Ks 4h Kh Kd", [13, 13, 13, 4, 4], []],
  ])("knows which of %s make the hand and which are spare", (hand, made, spare) => {
    const parts = handParts(evaluate5(cards(hand.split(" "))));
    expect(parts.made.map((x) => x.rank)).toEqual(made);
    expect(parts.spare.map((x) => x.rank)).toEqual(spare);
  });

});

describe("omahaTrap — a hand that looks better than Omaha allows", () => {
  const trap = (hole: string, board: string) => omahaTrap(cards(hole.split(" ")), cards(board.split(" ")));

  it("spots a flush that would only use one of your cards", () => {
    // Really a straight: K and Q from your hand, with J, 10 and 9 from the table.
    expect(trap("Ks Ah Qd 7c", "9h Jh 5h 10s 2h")).toEqual({ category: HandCategory.Flush, ownCards: 1 });
  });

  it("spots a hand that's all on the table", () => {
    expect(trap("2s 3h 5d 7c", "Ks Kh Kd Qs Qh")).toEqual({ category: HandCategory.FullHouse, ownCards: 0 });
  });

  it("spots three or four of a kind in your own hand", () => {
    expect(trap("9s 9h 9d 2c", "Ks 7h 4d")).toEqual({ category: HandCategory.ThreeOfAKind, ownCards: 3 });
    expect(trap("9s 9h 9d 9c", "Ks 7h 4d")).toEqual({ category: HandCategory.FourOfAKind, ownCards: 4 });
  });

  it("stays quiet when the hand is real, or it's too early to say", () => {
    expect(trap("Ah Kh Qd 7c", "9h Jh 5h 10s 2c")).toBeNull();
    expect(omahaTrap(cards(["Ks", "Ah", "Qd", "7c"]), cards(["9h", "Jh"]))).toBeNull();
  });
});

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

describe("boardThreats — what beats the current hand on this board", () => {
  // Board has a made 9s pair, 3 hearts and a lone Queen. Hole makes two pair,
  // Queens and Nines, with a 7 kicker — the scenario walked through with
  // Toby while designing the hand helper's strength meter.
  const hole = cards(["Qs", "7d", "2c", "3d"]);
  const board = cards(["Qh", "9h", "9c", "4h"]);

  it("finds the ceiling and every category that actually beats the current hand", () => {
    const result = boardThreats("omaha", hole, board);
    expect(result.current.category).toBe(HandCategory.TwoPair);
    expect(result.ceiling).toBe(HandCategory.FourOfAKind);
    // TwoPair itself shows up here too — a pocket pair of Kings or Aces
    // makes a bigger two pair than the current Queens and Nines.
    expect(result.threats.map((t) => t.category)).toEqual([
      HandCategory.TwoPair,
      HandCategory.ThreeOfAKind,
      HandCategory.Flush,
      HandCategory.FullHouse,
      HandCategory.FourOfAKind,
    ]);
  });

  it("describes a single-combo threat concretely rather than generically", () => {
    const result = boardThreats("omaha", hole, board);
    const quads = result.threats.find((t) => t.category === HandCategory.FourOfAKind)!;
    expect(quads.reason).toBe("Both remaining 9s");
    expect(quads.likelihood).toBe("rare");
    expect(quads.cards).toEqual([
      { rank: 9, suit: "s" },
      { rank: 9, suit: "d" },
    ]);
  });

  it("describes a shared-rank threat as a rank-only wildcard", () => {
    const result = boardThreats("omaha", hole, board);
    const trips = result.threats.find((t) => t.category === HandCategory.ThreeOfAKind)!;
    expect(trips.reason).toBe("Anyone holding a 9");
    expect(trips.cards).toEqual([{ rank: 9, suit: null }]);
  });

  it("describes a shared-suit threat as a suit-only wildcard pair", () => {
    const result = boardThreats("omaha", hole, board);
    const flush = result.threats.find((t) => t.category === HandCategory.Flush)!;
    expect(flush.reason).toBe("Any two hearts");
    expect(flush.likelihood).toBe("possible");
    expect(flush.cards).toEqual([
      { rank: null, suit: "h" },
      { rank: null, suit: "h" },
    ]);
  });

  it("flags a same-category-but-better hand too, not just a strictly higher category", () => {
    // A pocket pair of Kings (or Aces) makes a *better* two pair than the
    // current Queens and Nines — still "Two Pair", but a real threat: a
    // same-category combo only has to beat the current hand's full value,
    // not reach a whole new category.
    const result = boardThreats("omaha", hole, board);
    const twoPair = result.threats.find((t) => t.category === HandCategory.TwoPair);
    expect(twoPair).toBeDefined();
  });

  it("reports no threats and a matching ceiling when already holding the nuts", () => {
    const nutsHole = cards(["9s", "9d", "2c", "3d"]);
    const result = boardThreats("omaha", nutsHole, board);
    expect(result.current.category).toBe(HandCategory.FourOfAKind);
    expect(result.ceiling).toBe(HandCategory.FourOfAKind);
    expect(result.threats).toEqual([]);
  });

  // Board pairs the tens, so a hand that's already a full house (fives over
  // tens) can still be beaten by a BETTER full house of several different
  // shapes, not just the (different-category) quads — the case Toby found
  // missing from a real game.
  describe("on a double-paired board, with an already-made full house", () => {
    const pairedHole = cards(["2s", "6s", "5d", "5c"]);
    const pairedBoard = cards(["5s", "8c", "10d", "10c", "Kd"]);

    it("still finds the quads threat (a different, higher category)", () => {
      const result = boardThreats("omaha", pairedHole, pairedBoard);
      expect(result.current.category).toBe(HandCategory.FullHouse);
      expect(result.current.tiebreak).toEqual([5, 10]);
      expect(result.ceiling).toBe(HandCategory.FourOfAKind);
      const quads = result.threats.find((t) => t.category === HandCategory.FourOfAKind)!;
      expect(quads.reason).toBe("Both remaining 10s");
    });

    it("also flags every bigger full house of the SAME category", () => {
      const result = boardThreats("omaha", pairedHole, pairedBoard);
      const fullHouse = result.threats.find((t) => t.category === HandCategory.FullHouse);
      expect(fullHouse).toBeDefined();

      // Every 2-card combo that makes a full house beating Fives-over-Tens:
      // Kings full of Tens (KK), Tens full of Kings (10+K), Tens full of
      // Eights (10+8), Eights full of Tens (88), and Tens full of Fives —
      // reachable after all with just ONE 5 (5h) plus a third ten, pairing
      // with the board's own 5s rather than needing a pocket pair of 5s.
      const beatsCurrent = (combo: Card[]) =>
        compareHandValues(bestOmahaHand(combo, pairedBoard), { category: HandCategory.FullHouse, tiebreak: [5, 10], cards: [] }) > 0;
      const unseen = cards(["Ks", "Kh", "Kc", "10s", "10h", "8s", "8h", "8d", "5h"]);
      const qualifyingCount = combinations(unseen, 2).filter(
        (combo) => bestOmahaHand(combo, pairedBoard).category === HandCategory.FullHouse && beatsCurrent(combo),
      ).length;
      expect(qualifyingCount).toBe(3 + 6 + 6 + 3 + 2); // KK, 10+K, 10+8, 88, 10+5h
    });
  });

  describe("on a board with two separate pairs, full house via only ONE shared card", () => {
    // Eights full of Fives, board pairs the 8s AND the 6s. The only unseen
    // 8 (8s) beats this, but ONLY when paired with a 6 (to make eights full
    // of sixes) — paired with a dead card it only makes trips. A rank-only
    // description ("Anyone holding an 8") would wrongly include those dead
    // pairings too; this is the bug Toby found live.
    const hole = cards(["5s", "5h", "9d", "8c"]);
    const board = cards(["6h", "5d", "8d", "8h", "6c"]);

    it("does not overclaim 'anyone holding an 8' — only an 8 WITH a 6 wins", () => {
      const result = boardThreats("omaha", hole, board);
      expect(result.current.category).toBe(HandCategory.FullHouse);
      expect(result.current.tiebreak).toEqual([8, 5]);
      const fullHouse = result.threats.find((t) => t.category === HandCategory.FullHouse)!;
      expect(fullHouse.reason).not.toMatch(/anyone holding/i);
      expect(fullHouse.reason).toBe("e.g. a 6 with an 8");
    });

    it("still finds quads as a single-combo threat", () => {
      const result = boardThreats("omaha", hole, board);
      const quads = result.threats.find((t) => t.category === HandCategory.FourOfAKind)!;
      expect(quads.reason).toBe("Both remaining Sixes");
    });

    it("a pocket pair of tens does NOT beat this — only two pair, nowhere near a full house", () => {
      const tens = cards(["10s", "10h"]);
      const value = bestOmahaHand(tens, board);
      expect(value.category).toBe(HandCategory.TwoPair);
      expect(compareHandValues(value, bestOmahaHand(hole, board))).toBeLessThan(0);
    });
  });

  describe("on a board where holding a King always helps, but never stays in the same bucket", () => {
    // Board is five CONSECUTIVE ranks (9-10-J-K-Q) with four of them suited —
    // so connected that holding any unseen King always reaches at least a
    // pair, yet the board's own run means a King paired with most partners
    // actually completes a straight (or better), not a plain pair. A rank
    // can "always reach category X or better" (exhaustive) without every
    // real X-category hand actually containing that rank (grounded) — both
    // must hold before a bucket gets described as "Anyone holding a <rank>".
    // This is the live bug Toby found: both the High Card and Pair rows
    // wrongly said "Anyone holding a K" here.
    const hole = cards(["Ah", "2s", "3c", "4d"]);
    const board = cards(["Kh", "Qh", "Jh", "10h", "9s"]);

    it("never describes the High Card or Pair threat as a King wildcard", () => {
      const result = boardThreats("omaha", hole, board);
      for (const threat of result.threats) {
        if (threat.category === HandCategory.HighCard || threat.category === HandCategory.Pair) {
          expect(threat.reason).not.toBe("Anyone holding a K");
          expect(threat.cards).not.toEqual([{ rank: 13, suit: null }]);
        }
      }
    });

    it("still finds the narrow High Card threat: an Ace kicker of 5 or better", () => {
      // We hold the only Ah; an opponent's As/Ac/Ad paired with a 5+ kicker
      // (using the board's K, Q, J) out-kicks our A-K-Q-J-4.
      const result = boardThreats("omaha", hole, board);
      expect(result.current.category).toBe(HandCategory.HighCard);
      expect(result.current.tiebreak).toEqual([14, 13, 12, 11, 4]);
      const highCard = result.threats.find((t) => t.category === HandCategory.HighCard);
      expect(highCard).toBeDefined();
      expect(highCard!.reason).toMatch(/^e\.g\. a 5 with an A$/);
    });

    it("has no Two Pair threat — every two-pair-making combo on this board escalates to a straight or better", () => {
      // The board (9-10-J-Q-K) is itself five consecutive ranks, so any two
      // hole cards that could pair two different board ranks also complete a
      // straight using the board's other three ranks — a real consequence of
      // this board's texture, not a gap in the threat list.
      const result = boardThreats("omaha", hole, board);
      expect(result.threats.map((t) => t.category)).not.toContain(HandCategory.TwoPair);
    });
  });
});
