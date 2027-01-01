import { describe, expect, it } from "vitest";
import {
  bestHand,
  combinations,
  compareHandValues,
  evaluate5,
  fullDeck,
  HandCategory,
  unseenCards,
  type Card,
  type Variant,
} from "./poker-hand";
import { chanceText, MAX_OPPONENTS, scoreHand, scoreType, seeded, startOdds } from "./poker-odds";

const cards = (specs: string): Card[] =>
  specs.split(" ").map((spec) => {
    const rank = spec.slice(0, -1);
    return { rank: { A: 14, K: 13, Q: 12, J: 11 }[rank] ?? Number(rank), suit: spec.slice(-1) as Card["suit"] };
  });


function draw(deck: Card[], count: number, random: () => number): Card[] {
  const left = [...deck];
  return Array.from({ length: count }, () => left.splice(Math.floor(random() * left.length), 1)[0]);
}

const show = (hand: Card[]) => hand.map((c) => `${c.rank}${c.suit}`).join(" ");

describe("the quick ranking", () => {
  // Rare hands barely turn up in a full deck, so the other decks are full of them.
  it.each([
    ["any cards", fullDeck()],
    ["tens and up", fullDeck().filter((c) => c.rank >= 10)],
    ["all spades", fullDeck().filter((c) => c.suit === "s")],
    ["aces and small cards", fullDeck().filter((c) => c.rank === 14 || c.rank <= 6)],
  ])("agrees with evaluate5 on 8,000 pairs of hands: %s", (_name, deck) => {
    const random = seeded(1);
    const wrong: string[] = [];
    for (let i = 0; i < 8000; i++) {
      const [a, b] = [draw(deck, 5, random), draw(deck, 5, random)];
      const [va, vb] = [evaluate5(a), evaluate5(b)];
      const [sa, sb] = [scoreHand("holdem", a.slice(0, 2), a.slice(2)), scoreHand("holdem", b.slice(0, 2), b.slice(2))];
      if (Math.sign(sa - sb) !== compareHandValues(va, vb) || scoreType(sa) !== va.category) {
        wrong.push(`${show(a)} v ${show(b)}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it.each(["omaha", "holdem"] as Variant[])("picks the same winner as the full check in %s", (variant) => {
    const random = seeded(2);
    const size = variant === "omaha" ? 4 : 2;
    const wrong: string[] = [];
    for (let i = 0; i < 900; i++) {
      const dealt = draw(fullDeck(), size * 2 + 3 + (i % 3), random);
      const [a, b, board] = [dealt.slice(0, size), dealt.slice(size, size * 2), dealt.slice(size * 2)];
      const slow = compareHandValues(bestHand(variant, a, board), bestHand(variant, b, board));
      if (Math.sign(scoreHand(variant, a, board) - scoreHand(variant, b, board)) !== slow) {
        wrong.push(`${show(a)} v ${show(b)} on ${show(board)}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe("the chance to win", () => {
  it("matches every possible opponent, counted one by one", () => {
    const hole = cards("Ks Qd");
    const board = cards("Kh 9h 4c 2d 7h");
    const mine = bestHand("holdem", hole, board);
    const everyone = combinations(unseenCards([hole, board]), 2);
    let share = 0;
    const ahead = new Map<HandCategory, number>();
    for (const theirs of everyone) {
      const v = bestHand("holdem", theirs, board);
      const c = compareHandValues(mine, v);
      share += c > 0 ? 1 : c === 0 ? 0.5 : 0;
      if (c < 0) ahead.set(v.category, (ahead.get(v.category) ?? 0) + 1);
    }
    const odds = startOdds({ variant: "holdem", hole, board, opponents: 1 }, seeded(3)).deal(20000);
    expect(Math.abs(odds.win - share / everyone.length)).toBeLessThan(0.012);
    expect(odds.ahead.map((a) => a.category).sort()).toEqual([...ahead.keys()].sort());
    expect(odds.behind).toBeGreaterThanOrEqual(odds.ahead[0].chance);
    expect(odds.behind).toBeLessThanOrEqual(odds.ahead.reduce((sum, a) => sum + a.chance, 0));
    for (const { category, chance } of odds.ahead) {
      expect(Math.abs(chance - ahead.get(category)! / everyone.length)).toBeLessThan(0.012);
    }
  });

  it("gives a pair of aces about 85% against one other hand", () => {
    const { win } = startOdds({ variant: "holdem", hole: cards("As Ah"), board: [], opponents: 1 }, seeded(4)).deal(20000);
    expect(win).toBeGreaterThan(0.842);
    expect(win).toBeLessThan(0.862);
  });

  it.each([
    ["holdem", "As Ks", "Qs Js 10s 2d 3c"],
    ["omaha", "As Ks 2d 3c", "Qs Js 10s 4h 5h"],
  ] as [Variant, string, string][])("is certain with a hand nobody can match, so no card is dealt twice: %s", (variant, hole, board) => {
    const odds = startOdds(
      { variant, hole: cards(hole), board: cards(board), opponents: MAX_OPPONENTS },
      seeded(5),
    ).deal(3000);
    expect(odds.win).toBe(1);
    expect(odds.ahead).toEqual([]);
  });

  it("doesn't change when you look again, or put the same cards in another way round", () => {
    const input = { variant: "omaha" as const, hole: cards("10d 10s 4c 6h"), board: cards("10c 4h 2d"), opponents: 6 };
    const first = startOdds(input).deal(400);
    expect(startOdds(input).deal(400)).toEqual(first);
    const shuffled = { ...input, hole: cards("6h 4c 10s 10d"), board: cards("2d 10c 4h") };
    expect(startOdds(shuffled).deal(400)).toEqual(first);
    expect(startOdds({ ...input, hole: cards("10d 10s 4c 7h") }).deal(400)).not.toEqual(first);
  });

  it("counts a split pot as your share of it", () => {
    const royal = { variant: "holdem" as const, hole: cards("2d 3c"), board: cards("As Ks Qs Js 10s") };
    expect(startOdds({ ...royal, opponents: 1 }, seeded(6)).deal(200).win).toBe(0.5);
    expect(startOdds({ ...royal, opponents: 3 }, seeded(6)).deal(200).win).toBe(0.25);
  });

  it("has enough cards for the fullest Omaha table", () => {
    const { win, ahead, behind, improve } = startOdds(
      { variant: "omaha", hole: cards("As Ah Kd Qc"), board: [], opponents: MAX_OPPONENTS },
      seeded(7),
    ).deal(1500);
    expect(win).toBeGreaterThan(0.1);
    expect(win).toBeLessThan(0.4);
    expect(ahead).toEqual([]);
    expect(behind).toBe(0);
    // Two aces in your hand is at least a pair, whatever comes.
    expect(improve.reduce((sum, i) => sum + i.chance, 0)).toBeCloseTo(1);
    expect(improve.some((i) => i.category === HandCategory.HighCard)).toBe(false);
  });
});

describe("what you could still get", () => {
  const drawing = { variant: "holdem" as const, hole: cards("As 7s"), board: cards("Ks 9s 2d 4h"), opponents: 2 };

  it("gets a four-card flush home 9 times in 46", () => {
    const { improve } = startOdds(drawing, seeded(8)).deal(20000);
    const flush = improve.find((i) => i.category === HandCategory.Flush);
    expect(Math.abs((flush?.chance ?? 0) - 9 / 46)).toBeLessThan(0.012);
    expect(improve.map((i) => i.chance)).toEqual(improve.map((i) => i.chance).sort((a, b) => b - a));
  });

  it("has nothing left to offer on the river", () => {
    const river = { ...drawing, board: cards("Ks 9s 2d 4h 5c") };
    expect(startOdds(river, seeded(9)).deal(300).improve).toEqual([]);
  });

  it("gives the same answer in slices as in one go", () => {
    const sliced = startOdds(drawing, seeded(10));
    sliced.deal(400);
    sliced.deal(400);
    expect(sliced.deal(400)).toEqual(startOdds(drawing, seeded(10)).deal(1200));
  });
});

describe("putting the chance into words", () => {
  it.each([[0.354, "35%"], [0.01, "1%"], [0.99, "99%"], [0.009, "<1%"], [0.991, ">99%"], [0, "<1%"], [1, ">99%"]])("%s is %s", (chance, words) =>
    expect(chanceText(chance)).toBe(words),
  );

  it("only says 0% or 100% when that's certain", () => {
    expect([chanceText(0, true), chanceText(1, true)]).toEqual(["0%", "100%"]);
  });

  it("doesn't call a hand hopeless because it won none of the pretend deals", () => {
    const [hole, board] = [cards("10s 7s Ks 6d"), cards("3s Ac 6h 2d 4h")];
    const { win } = startOdds({ variant: "omaha", hole, board, opponents: 5 }).deal(4000);
    expect([win, chanceText(win)]).toEqual([0, "<1%"]);
    // Five hands the others could be holding, and it beats the lot.
    for (const other of ["7h 8s 9s 10h", "8h 9h Jh Qs", "9d 10d Js Kh", "8d Jd Qh Kd", "8c 9c Qd Kc"]) {
      expect(scoreHand("omaha", cards(other), board)).toBeLessThan(scoreHand("omaha", hole, board));
    }
  });
});
