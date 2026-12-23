import { describe, expect, it } from "vitest";
import { payOut, penceFromText, splitPots, type HandBet } from "./side-pots";

const bet = (name: string, pounds: number, folded = false): HandBet => ({ name, pence: Math.round(pounds * 100), folded });

describe("splitPots", () => {
  it("makes one pot when everyone's in for the same", () => {
    expect(splitPots([bet("A", 10), bet("B", 10)])).toEqual({
      pots: [{ key: "A|B", pence: 2000, players: ["A", "B"] }],
      back: null,
    });
  });

  it("makes a side pot the short stack can't win", () => {
    const { pots, back } = splitPots([bet("A", 10), bet("B", 25), bet("C", 25)]);
    expect(pots.map((p) => [p.pence, p.players])).toEqual([
      [3000, ["A", "B", "C"]],
      [3000, ["B", "C"]],
    ]);
    expect(back).toBeNull();
  });

  it("handles three different all-ins", () => {
    const { pots, back } = splitPots([bet("A", 5), bet("B", 12.5), bet("C", 30), bet("D", 30)]);
    expect(pots.map((p) => p.pence)).toEqual([2000, 2250, 3500]);
    expect(back).toBeNull();
  });

  it("gives back what nobody matched", () => {
    const { pots, back } = splitPots([bet("A", 10), bet("B", 40)]);
    expect(pots.map((p) => p.pence)).toEqual([2000]);
    expect(back).toEqual({ name: "B", pence: 3000 });
  });

  it("keeps a folded player's money in, but they can't win it", () => {
    const { pots, back } = splitPots([bet("A", 10), bet("B", 5, true), bet("C", 20, true), bet("D", 50)]);
    expect(back).toEqual({ name: "D", pence: 3000 });
    expect(pots.map((p) => [p.pence, p.players])).toEqual([
      [3500, ["A", "D"]],
      [2000, ["D"]],
    ]);
  });

  it("never loses or invents a penny", () => {
    let seed = 7;
    const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let i = 0; i < 500; i++) {
      const bets = Array.from({ length: 2 + rand(7) }, (_, k) => ({
        name: `P${k}`,
        pence: rand(5000),
        folded: rand(3) === 0,
      }));
      const split = splitPots(bets);
      const total = split.pots.reduce((s, p) => s + p.pence, 0) + (split.back?.pence ?? 0);
      const inFor = bets.reduce((s, b) => s + b.pence, 0);
      if (bets.some((b) => !b.folded && b.pence > 0)) expect(total).toBe(inFor);
      const chosen = Object.fromEntries(split.pots.map((p) => [p.key, p.players.slice(0, 1 + rand(3))]));
      const paid = payOut(split, chosen, 10);
      expect(paid.each.reduce((s, e) => s + e.pence, 0) + paid.oddPence).toBe(total);
    }
  });

  it("has nothing to split before anyone's bet", () => {
    expect(splitPots([bet("A", 0), bet("B", 0)])).toEqual({ pots: [], back: null });
  });
});

describe("payOut", () => {
  const split = splitPots([bet("A", 10), bet("B", 25), bet("C", 25)]);

  it("waits for every pot to have a winner", () => {
    expect(payOut(split, { "A|B|C": ["A"] }).done).toBe(false);
    expect(payOut(split, { "A|B|C": ["A"], "B|C": ["B"] })).toEqual({
      each: [{ name: "A", pence: 3000 }, { name: "B", pence: 3000 }],
      oddPence: 0,
      done: true,
    });
  });

  it("splits a tie down to the smallest chip, and says what's left over", () => {
    const three = splitPots([bet("A", 10), bet("B", 10), bet("C", 10), bet("D", 10, true)]);
    expect(payOut(three, { "A|B|C": ["A", "B", "C"] }, 10)).toEqual({
      each: ["A", "B", "C"].map((name) => ({ name, pence: 1330 })),
      oddPence: 10,
      done: true,
    });
  });
});

it("reads amounts the way people type them", () => {
  expect(["12.50", "12,5", "£7", ".5", "", "abc", "1.234", "-2"].map(penceFromText)).toEqual([
    1250, 1250, 700, 50, null, null, null, null,
  ]);
});
