import { describe, expect, it } from "vitest";
import type { Card } from "@/lib/poker-hand";
import {
  addHand,
  canSwitch,
  createShowdown,
  describeSpot,
  fillRow,
  headline,
  judge,
  nextSpot,
  nightHandFrom,
  onlyThese,
  placeCard,
  reason,
  removeCard,
  type ShowdownState,
  stageOf,
  switchVariant,
  TABLE,
  takenKeys,
  undoLast,
} from "./showdown";

const SUIT: Record<string, Card["suit"]> = { s: "s", h: "h", d: "d", c: "c" };
const RANK: Record<string, number> = { T: 10, J: 11, Q: 12, K: 13, A: 14 };
/** "Ks 4c" as cards. */
const cards = (text: string): Card[] =>
  text.split(" ").map((t) => ({ rank: RANK[t[0]] ?? Number(t[0]), suit: SUIT[t[1]] }));

/** Fills the next space over and over, the way tapping cards in does. */
const deal = (s: ShowdownState, text: string) =>
  cards(text).reduce((state, c) => placeCard(state, nextSpot(state)!, c), s);

/** A whole showdown: the table, then everyone who showed. */
const showdown = (board: string, hands: Record<string, string>, variant: "omaha" | "holdem" = "omaha") =>
  Object.entries(hands).reduce((s, [name, own]) => deal(addHand(s, name), own), deal(createShowdown(variant), board));

describe("putting cards in", () => {
  it("fills the table, then waits for a name", () => {
    const s = deal(createShowdown(), "Kh Kd 4d 9s 2c");
    expect(nextSpot(s)).toBeNull();
    expect(nextSpot(addHand(s, "Kai"))).toEqual({ row: "Kai", index: 0 });
  });

  it("finishes the hand you're on before going back to the table", () => {
    let s = addHand(deal(createShowdown(), "Kh Kd 4d"), "Kai");
    s = deal(s, "Ks 4c 7h 8h");
    expect(nextSpot(s)).toEqual({ row: TABLE, index: 3 });
  });

  it("swaps a name tapped by mistake for the next one", () => {
    const s = addHand(addHand(deal(createShowdown(), "Kh Kd 4d 9s 2c"), "Kai"), "Toby");
    expect(s.hands.map((h) => h.name)).toEqual(["Toby"]);
  });

  it("undoes cards one at a time, then the name", () => {
    let s = deal(addHand(deal(createShowdown(), "Kh Kd 4d 9s 2c"), "Kai"), "Ks 4c");
    s = undoLast(undoLast(s));
    expect(s.hands).toEqual([{ name: "Kai", cards: [null, null, null, null], done: false }]);
    s = undoLast(s);
    expect(s.hands).toEqual([]);
    expect(nextSpot(undoLast(s))).toEqual({ row: TABLE, index: 4 });
    expect(undoLast(createShowdown())).toEqual(createShowdown());
  });

  it("changes a card without upsetting Undo, and won't offer one that's in use", () => {
    const at = { row: "Kai", index: 1 };
    let s = showdown("Kh Kd 4d 9s 2c", { Kai: "Ks 4c 7h 8h" });
    s = placeCard(s, at, cards("4s")[0]);
    expect(s.order).toHaveLength(9);
    expect(takenKeys(s, at).has("4s")).toBe(false);
    expect(takenKeys(s, null).has("4s")).toBe(true);
    expect(nextSpot(removeCard(s, at))).toEqual(at);
  });

  it("says which card is next, and keeps a suit open for the rest of the flop or hand", () => {
    const s = addHand(createShowdown(), "Kai");
    expect(describeSpot(s, { row: TABLE, index: 1 })).toBe("Flop, card 2 of 3");
    expect(describeSpot(s, { row: TABLE, index: 3 })).toBe("Turn");
    expect(describeSpot(s, { row: "Kai", index: 1 })).toBe("Kai's card 2 of 4");
    expect(stageOf({ row: TABLE, index: 0 })).toBe(stageOf({ row: TABLE, index: 2 }));
    expect(stageOf({ row: TABLE, index: 3 })).not.toBe(stageOf({ row: TABLE, index: 4 }));
    expect(stageOf({ row: "Kai", index: 0 })).toBe(stageOf({ row: "Kai", index: 3 }));
  });

  it("switches game only before anyone's cards are in", () => {
    const s = addHand(createShowdown(), "Kai");
    expect(canSwitch(s)).toBe(true);
    expect(switchVariant(s).hands[0].cards).toHaveLength(2);
    expect(canSwitch(deal(s, "Ks"))).toBe(false);
  });

  it("takes a row straight from the Hand Helper", () => {
    const s = fillRow(createShowdown(), TABLE, cards("Kh Kd 4d"));
    expect(nextSpot(s)).toEqual({ row: TABLE, index: 3 });
    expect(undoLast(s).board.filter(Boolean)).toHaveLength(2);
  });
});

describe("who wins", () => {
  const say = (s: ShowdownState) => [headline(judge(s)), reason(judge(s))];

  it("names the winner and what they beat", () => {
    const s = showdown("Kh Kd 4d 9d 2c", { Toby: "Ad 3d 7h 8h", Kai: "Ks 4c 7s 8s" });
    expect(say(s)).toEqual(["Kai wins", "Beats Toby's flush, ace high."]);
  });

  it("goes by Omaha's rule: exactly two of their own", () => {
    // Four diamonds on the table and one in Toby's hand is not a flush.
    const s = showdown("Kd 9d 4d 2d 7c", { Toby: "Ad Ks 3s 8h", Kai: "7h 7s Jc Qc" });
    const verdict = judge(s);
    expect(headline(verdict)).toBe("Kai wins");
    expect(verdict.shown.find((h) => h.name === "Toby")?.trap).toMatchObject({ ownCards: 1 });
    // The same cards in Hold'em would be.
    expect(judge(showdown("Kd 9d 4d 2d 7c", { Toby: "Ad Ks", Kai: "7h 7s" }, "holdem")).winners[0].name).toBe("Toby");
  });

  it("only explains a hand that isn't one to someone who'd have won with it", () => {
    const trapOf = (s: ShowdownState, name: string) => judge(s).shown.find((h) => h.name === name)?.trap;
    // Toby's "flush" wouldn't have beaten Kai's full house anyway.
    expect(trapOf(showdown("Kd 9d 4d 2d 9c", { Toby: "Ad Ks 3s 8h", Kai: "9h 4s Jc Qc" }), "Toby")).toBeNull();
    // On his own he might well think he has one.
    const alone = showdown("Kd 9d 4d 2d 7c", { Toby: "Ad Ks 3s 8h" });
    expect(trapOf(alone, "Toby")).not.toBeNull();
    // Not while someone else's cards are going in.
    expect(trapOf(deal(addHand(alone, "Kai"), "7h"), "Toby")).toBeNull();
    // A split pot he thinks is all his: the straight's real, the flush isn't.
    const split = showdown("Kh Qd Jd 4s 2c", { Toby: "As Ts 3s 5s", Kai: "Ac Tc 6h 7h" });
    expect(trapOf(split, "Toby")).toMatchObject({ ownCards: 4 });
    expect(trapOf(split, "Kai")).toBeNull();
  });

  it("explains a hand that comes down to the next card", () => {
    const s = showdown("Kh 8d 4d 9s 2c", { Toby: "Kd Jc 3s 5s", Kai: "Ks Ac 6h 7h" });
    expect(say(s)).toEqual(["Kai wins", "Toby has the same, but Kai's ace beats Toby's jack."]);
  });

  it("splits the pot", () => {
    const board = "Kh Qd Jd 4s 2c";
    const s = showdown(board, { Toby: "As Ts 3s 5s", Kai: "Ac Tc 6h 7h", Jake: "Kd Ks 8c 8h" });
    expect(say(s)).toEqual(["Toby and Kai split it", "Beats Jake's three kings."]);
    expect(nightHandFrom(s, judge(s))).toBeNull();
  });

  it("says who's ahead when there are cards to come", () => {
    const s = showdown("Kh Kd 4d", { Toby: "Ad 3d 7h 8h", Kai: "Ks 4c 7s 8s" });
    expect(headline(judge(s))).toBe("Kai's ahead");
    expect(nightHandFrom(s, judge(s))).toBeNull();
    expect(headline(judge(showdown("Kh Qd Jd", { Toby: "As Ts 3s 5s", Kai: "Ac Tc 6h 7h" })))).toBe("Toby and Kai are level");
  });

  it("keeps a hand from the flop when everyone else folded", () => {
    const s = showdown("Kh Kd 4d", { Kai: "Ks 4c 7s 8s" });
    expect(nightHandFrom(s, judge(s))).toEqual({
      player: "Kai",
      own: cards("Ks 4c"),
      table: cards("Kh Kd 4d"),
      beat: null,
    });
  });

  it("waits until everyone's cards are in", () => {
    let s = showdown("Kh Kd 4d 9d 2c", { Toby: "Ad 3d 7h 8h" });
    expect(headline(judge(s))).toBe("Toby");
    expect(judge(addHand(s, "Kai")).winners).toHaveLength(1);
    s = deal(addHand(s, "Kai"), "Ks 4c");
    expect(judge(s).winners).toEqual([]);
    expect(judge(s).shown.map((h) => h.name)).toEqual(["Toby"]);
    // Unless that's all they showed.
    expect(headline(judge(onlyThese(s, "Kai")))).toBe("Kai wins");
    expect(nextSpot(onlyThese(s, "Kai"))).toBeNull();
  });

  it("has nothing to say without a flop", () => {
    expect(judge(deal(addHand(createShowdown(), "Kai"), "Ks 4c 7h 8h"))).toMatchObject({ shown: [], winners: [] });
  });

  it("hands the winning five over for Hand of the Night", () => {
    const s = showdown("Kh Kd 4d 9d 2c", { Toby: "Ad 3d 7h 8h", Kai: "Ks 4c 7s 8s" });
    expect(nightHandFrom(s, judge(s))).toEqual({
      player: "Kai",
      own: cards("Ks 4c"),
      table: cards("Kh Kd 4d"),
      beat: "Toby's flush, ace high",
    });
  });
});
