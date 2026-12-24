import { describe, expect, it } from "vitest";
import { normalizeLevels } from "./blind-schedule";
import {
  anteAt,
  averageStack,
  canTopUp,
  switchTopUp,
  bountiesWon,
  decodeTournamentParam,
  encodeTournamentParam,
  canBuyBackIn,
  entriesOf,
  finishedPlaces,
  isFinished,
  knockOut,
  levelNumber,
  levelsForNight,
  moneyOf,
  ordinal,
  parseSavedTournament,
  parseTournament,
  prizePool,
  prizesFor,
  stackAdvice,
  stillIn,
  toSavedTournament,
  tournamentResults,
  undoLastKnockOut,
  type TournamentState,
  chipChoices,
  cupMoney,
  listNames,
  untilPaidWords,
} from "./tournament";

const EIGHT = ["Harriet", "Pat", "Jo", "Alex", "Sam", "Kit", "Rowan", "Billie"];
const start: TournamentState = {
  prizePence: 2000,
  bountyPence: 500,
  startingStack: 5000,
  buyBackLevels: 4,
  paidPlaces: 3,
  knockOuts: [],
};
const play = (t: TournamentState, players: string[], outs: [string, string[], boolean?][]) =>
  outs.reduce((s, [who, by, back]) => knockOut(s, players, who, by, back === true), t);

/** The night in the drawings Toby approved. */
const early = play(start, EIGHT, [
  ["Billie", ["Harriet"]],
  ["Sam", ["Pat"], true],
  ["Rowan", ["Jo"]],
  ["Kit", ["Sam"]],
]);
const night = play(early, EIGHT, [
  ["Sam", ["Alex"]],
  ["Alex", ["Pat"]],
  ["Jo", ["Harriet"]],
  ["Pat", ["Harriet"]],
]);

describe("the night in the drawings", () => {
  it("shows five left, £180 of prizes and 9,000 chips each on average", () => {
    expect(stillIn(early, EIGHT)).toEqual(["Harriet", "Pat", "Jo", "Alex", "Sam"]);
    expect(prizePool(early, EIGHT)).toBe(18000);
    expect(averageStack(early, EIGHT)).toBe(9000);
    expect(finishedPlaces(early, EIGHT)).toEqual([
      { name: "Kit", place: 6 },
      { name: "Rowan", place: 7 },
      { name: "Billie", place: 8 },
    ]);
    expect(tournamentResults(early, EIGHT)).toBeNull();
  });

  it("pays what the winner screen says", () => {
    const rows = tournamentResults(night, EIGHT)!;
    expect(rows.map((r) => [r.place, r.name, r.prizePence + r.bountyPence, r.prizePence + r.bountyPence - r.paidPence])).toEqual([
      [1, "Harriet", 11000, 8500],
      [2, "Pat", 6400, 3900],
      [3, "Jo", 4100, 1600],
      [4, "Alex", 500, -2000],
      [5, "Sam", 500, -4500],
      [6, "Kit", 0, -2500],
      [7, "Rowan", 0, -2500],
      [8, "Billie", 0, -2500],
    ]);
    expect(rows[0].knockOuts).toBe(3);
  });
});

describe("money out equals money in", () => {
  // A small repeatable random, so a failure can be run again.
  const random = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  it("for 500 made-up nights", () => {
    for (let n = 1; n <= 500; n++) {
      const r = random(n);
      const players = EIGHT.slice(0, 2 + Math.floor(r() * 7));
      let t: TournamentState = {
        ...start,
        prizePence: Math.floor(r() * 5000) + 1,
        bountyPence: Math.floor(r() * 1000),
        paidPlaces: (1 + Math.floor(r() * 3)) as 1 | 2 | 3,
      };
      let backs = 0;
      const stopAt = r() < 0.3 ? 2 : 1;
      while (stillIn(t, players).length > stopAt) {
        const left = stillIn(t, players);
        const out = left[Math.floor(r() * left.length)];
        const others = left.filter((p) => p !== out);
        const back = backs < 5 && r() < 0.3;
        if (back) backs++;
        t = knockOut(t, players, out, others.slice(0, 1 + Math.floor(r() * others.length)), back);
      }
      if (!isFinished(t, players)) t = { ...t, shared: true };
      const rows = tournamentResults(t, players)!;
      const paid = rows.reduce((s, x) => s + x.paidPence, 0);
      const won = rows.reduce((s, x) => s + x.prizePence + x.bountyPence, 0);
      expect(won).toBe(paid);
      expect(rows.length).toBe(players.length);
      expect(rows.every((x) => x.prizePence >= 0 && x.bountyPence >= 0)).toBe(true);
    }
  });
});

describe("prizes", () => {
  it("rounds the lower places to whole pounds and gives the winner the rest", () => {
    expect(prizesFor(16000, 3, 8)).toEqual([8000, 4800, 3200]);
    expect(prizesFor(12350, 3, 6)).toEqual([6250, 3700, 2400]);
    expect(prizesFor(10000, 2, 6)).toEqual([6500, 3500]);
    expect(prizesFor(9999, 1, 6)).toEqual([9999]);
  });
  it("never pays last place", () => {
    expect(prizesFor(6000, 3, 3)).toEqual([3900, 2100]);
    expect(prizesFor(4000, 3, 2)).toEqual([4000]);
  });
});

describe("knocking out", () => {
  it("shares a bounty between two, to the penny", () => {
    const t = knockOut({ ...start, bountyPence: 501 }, EIGHT, "Sam", ["Pat", "Jo"], false);
    expect(Object.fromEntries(bountiesWon(t))).toEqual({ Pat: 251, Jo: 250 });
  });
  it("ignores one that can't be right", () => {
    expect(knockOut(start, EIGHT, "Sam", [], false)).toBe(start);
    expect(knockOut(start, EIGHT, "Sam", ["Sam"], false)).toBe(start);
    expect(knockOut(early, EIGHT, "Kit", ["Pat"], false)).toBe(early);
    expect(knockOut(early, EIGHT, "Pat", ["Kit"], false)).toBe(early);
    expect(knockOut(night, EIGHT, "Harriet", ["Pat"], false)).toBe(night);
  });
  it("undoes one at a time, sharing first", () => {
    expect(undoLastKnockOut(night).knockOuts).toHaveLength(7);
    expect(undoLastKnockOut({ ...early, shared: true })).toEqual(early);
  });
  it("counts what each player has paid", () => {
    expect(entriesOf(early, "Sam")).toBe(2);
    expect(entriesOf(early, "Pat")).toBe(1);
  });
  it("lets the last few share what's left", () => {
    const rows = tournamentResults({ ...early, shared: true }, EIGHT)!;
    expect(rows.filter((r) => r.place === 1).map((r) => r.prizePence)).toEqual([3600, 3600, 3600, 3600, 3600]);
  });
});

describe("the blinds", () => {
  it("fits 8 players into three hours with 15-minute levels", () => {
    const levels = levelsForNight(3, 8, 4);
    expect(levels[0]).toEqual({ sb: 25, bb: 50, minutes: 15 });
    expect(levels[3]).toMatchObject({ sb: 100, bb: 200 });
    expect(levels[4]).toEqual({ sb: 100, bb: 200, minutes: 10, isBreak: true });
    expect(levels[5]).toMatchObject({ sb: 150, bb: 300 });
    expect(normalizeLevels(levels)).toEqual(levels);
  });
  it("gives longer levels for longer nights", () => {
    expect([2, 3, 4].map((h) => levelsForNight(h, 8, 4)[0].minutes)).toEqual([10, 15, 20]);
  });
  it("numbers the levels without counting the break, and carries on past the end", () => {
    const levels = levelsForNight(3, 8, 4);
    expect([0, 3, 4, 5].map((i) => levelNumber(levels, i))).toEqual([1, 4, 4, 5]);
    expect(levelNumber(levels, levels.length)).toBe(19);
  });
  it("shuts buying back in as its last level ends", () => {
    const levels = levelsForNight(3, 8, 4);
    expect([0, 3, 4, 5].map((i) => canBuyBackIn(start, levels, i))).toEqual([true, true, false, false]);
    expect(canBuyBackIn({ ...start, buyBackLevels: 0 }, levels, 0)).toBe(false);
  });
});

describe("small words", () => {
  it("says where people finished", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st"]);
  });
  it("says how a stack is doing", () => {
    expect(stackAdvice(10000, 300)).toMatchObject({ blinds: 33, tone: "good" });
    expect(stackAdvice(5000, 300).tone).toBe("careful");
    expect(stackAdvice(1000, 300).tone).toBe("short");
  });
});

describe("reading it back", () => {
  it("survives being saved", () => {
    expect(parseTournament(JSON.parse(JSON.stringify(early)))).toEqual(early);
    expect(parseTournament(JSON.parse(JSON.stringify({ ...early, shared: true })))).toEqual({ ...early, shared: true });
  });
  it("refuses nonsense", () => {
    for (const bad of [null, 3, {}, { ...start, paidPlaces: 4 }, { ...start, prizePence: 0, bountyPence: 0 }, { ...start, prizePence: 1.5 }, { ...start, knockOuts: [{ player: "Pat" }] }])
      expect(parseTournament(bad)).toBeNull();
  });
});

describe("saving and sending", () => {
  it("goes into the address and back", () => {
    expect(encodeTournamentParam(start)).toBe("2000-500-5000-4-3");
    expect(decodeTournamentParam("2000-500-5000-4-3")).toEqual(start);
    for (const bad of [null, "", "1-2", "a-b-c-d-e", "0-0-5000-4-3", "2000-500-5000-4-9"]) expect(decodeTournamentParam(bad)).toBeNull();
  });
  it("keeps the places with a saved night", () => {
    const saved = toSavedTournament(tournamentResults(night, EIGHT)!);
    expect(saved.places[0]).toEqual({ name: "Harriet", place: 1, knockOuts: 3 });
    expect(parseSavedTournament(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    for (const bad of [null, undefined, {}, { places: [] }, { places: [{ name: "Pat" }] }]) expect(parseSavedTournament(bad)).toBeNull();
  });
});

describe("money for the other screens", () => {
  it("leaves the cash-out empty while someone's still playing", () => {
    const m = moneyOf(early, EIGHT);
    expect(m.get("Sam")).toEqual({ buyIn: 50, cashOut: null });
    expect(m.get("Kit")).toEqual({ buyIn: 25, cashOut: 0 });
  });
  it("balances at the end", () => {
    const m = [...moneyOf(night, EIGHT).values()];
    expect(m.reduce((s, x) => s + x.buyIn, 0)).toBe(225);
    expect(m.reduce((s, x) => s + (x.cashOut ?? 0), 0)).toBe(225);
  });
});

describe("the words on a player's phone", () => {
  it("offers round numbers of chips either side of the average", () => {
    expect(chipChoices(11250)).toEqual([6000, 11000, 17000]);
    expect(chipChoices(5000)).toEqual([3000, 5000, 8000]);
    expect(chipChoices(45000)).toEqual([25000, 45000, 70000]);
    expect(chipChoices(1)).toEqual([500]);
  });
  it("says how far off the prizes are", () => {
    expect(untilPaidWords(3, 3)).toBe("Everyone left gets paid");
    expect(untilPaidWords(4, 3)).toBe("One more out and the rest get paid");
    expect(untilPaidWords(7, 3)).toBe("4 more out and the rest get paid");
  });
  it("writes money and names the short way", () => {
    expect(cupMoney(2500)).toBe("£25");
    expect(cupMoney(250)).toBe("£2.50");
    expect(listNames(["Ann", "Bob", "Cat"])).toBe("Ann, Bob and Cat");
  });
});

describe("antes and top-ups", () => {
  const four = ["Harriet", "Pat", "Jo", "Alex"];
  const levels = levelsForNight(3, 4, 4);
  const rest = levels.findIndex((l) => l.isBreak);
  const cup: TournamentState = { ...start, antes: true, topUp: true };

  it("starts antes after the break, and only when they're on", () => {
    expect([rest - 1, rest, rest + 1].map((i) => anteAt(cup, levels, i, 300))).toEqual([0, 0, 300]);
    expect(anteAt(start, levels, rest + 1, 300)).toBe(0);
  });
  it("shuts top-ups when the break ends", () => {
    expect([0, rest, rest + 1].map((i) => canTopUp(cup, levels, i))).toEqual([true, true, false]);
    expect(canTopUp(start, levels, 0)).toBe(false);
  });
  it("puts the money in the prizes and the chips on the table, once each", () => {
    const t = switchTopUp(cup, four, "Pat");
    expect(prizePool(t, four)).toBe(10000);
    expect(averageStack(t, four)).toBe(6250);
    expect(switchTopUp(t, four, "Pat").toppedUp).toEqual([]);
  });
  it("still comes out even at the end", () => {
    let t = switchTopUp(switchTopUp(cup, four, "Pat"), four, "Jo");
    t = knockOut(t, four, "Pat", ["Jo"], true);
    t = knockOut(t, four, "Pat", ["Jo", "Alex"], false);
    t = knockOut(knockOut(t, four, "Alex", ["Jo"], false), four, "Harriet", ["Jo"], false);
    const money = [...moneyOf(t, four).values()];
    expect(money.reduce((n, m) => n + m.buyIn, 0)).toBeCloseTo(money.reduce((n, m) => n + (m.cashOut ?? 0), 0), 5);
    expect(tournamentResults(t, four)!.find((r) => r.name === "Pat")!.paidPence).toBe(7000);
  });
  it("won't top up someone who's out", () => {
    const t = knockOut(cup, four, "Pat", ["Jo"], false);
    expect(switchTopUp(t, four, "Pat")).toBe(t);
  });
  it("travels in the address and through storage, and old addresses still open", () => {
    expect(decodeTournamentParam(encodeTournamentParam(cup))).toEqual(cup);
    expect(decodeTournamentParam("2000-500-5000-4-3")).toEqual(start);
    const t = switchTopUp(cup, four, "Jo");
    expect(parseTournament(JSON.parse(JSON.stringify(t)))).toEqual(t);
  });
});
