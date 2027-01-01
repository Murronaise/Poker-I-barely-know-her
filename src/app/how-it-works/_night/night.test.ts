import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cardKey, categoryName, describeHand, evaluate5, bestOmahaHand } from "@/lib/poker-hand";
import { answerTo, HELPER, helperSays, QUESTIONS, RANKS } from "./hands";
import { after, DEALT, LESSONS } from "./lessons";
import { BEFORE, BUY_IN, NIGHTS, nextNight, PLAYERS, RESULTS, START, tableNow } from "./story";

const keys = (list: { rank: number; suit: string }[]) => list.map((c) => `${c.rank}${c.suit}`);

describe("the lessons", () => {
  it("has thirteen on the table, each with its film and picture", () => {
    expect(DEALT).toHaveLength(13);
    for (const l of LESSONS) for (const kind of ["mp4", "webp"]) expect(existsSync(`public/vault/how/${l.clip}.${kind}`), l.clip).toBe(true);
  });

  it("keeps the one the live table links to", () => {
    expect(LESSONS.map((l) => l.id)).toContain("omaha-rules");
  });

  it("goes all the way round, and back onto the table from Hold'em", () => {
    const seen = new Set<string>();
    for (let l = DEALT[0]; !seen.has(l.id); l = after(l)) seen.add(l.id);
    expect(seen.size).toBe(13);
    expect(after(LESSONS[13]).id).toBe("ranks");
  });
});

describe("the Omaha questions", () => {
  it("mixes yeses and noes", () => {
    expect(QUESTIONS.map((q) => answerTo(q).yes)).toEqual([false, true, false, true]);
  });

  it("deals nine different cards each time", () => {
    for (const q of QUESTIONS) expect(new Set([...q.own, ...q.table].map(cardKey)).size).toBe(9);
  });

  it("explains the hand you've really got", () => {
    for (const q of QUESTIONS) {
      expect(q.why.toLowerCase()).toContain(describeHand(bestOmahaHand(q.own, q.table)).toLowerCase());
    }
  });

  it("shows a tempting hand that breaks the two-and-three rule", () => {
    for (const q of QUESTIONS) {
      const { yes, tempting } = answerTo(q);
      if (yes) continue;
      expect(evaluate5(tempting!).category).toBe(q.about);
      expect(keys(tempting!).filter((k) => keys(q.own).includes(k)).length).not.toBe(2);
    }
  });
});

it("the Hand Helper picture has a full house that isn't one", () => {
  expect(helperSays).toBe("Three tens");
  expect(evaluate5([...HELPER.own.slice(0, 3), ...HELPER.table.slice(0, 2)]).category).toBe(6);
});

it("what beats what: every example is what it says, best first", () => {
  for (const r of RANKS) {
    expect(evaluate5(r.cards).category).toBe(r.category);
    expect(r.name.toLowerCase()).toBe(categoryName(r.category).toLowerCase());
  }
  expect(RANKS.map((r) => r.category)).toEqual([8, 7, 6, 5, 4, 3, 2, 1, 0]);
});

describe("the night", () => {
  it("shows what the host did on your phone, and takes it back", () => {
    const rebought = nextNight(START, { act: "rebuy" });
    expect(tableNow(rebought)).toEqual({ rebuys: 1, samOut: false, pot: 125, stillIn: 4 });
    expect(rebought.news[0].text).toBe("Max rebought +£25");
    const bust = nextNight(nextNight(rebought, { blinds: "20p / 40p" }), { act: "bust" });
    expect(tableNow(bust).stillIn).toBe(3);
    expect(nextNight(bust, { act: "bust" })).toBe(bust);
    const back = nextNight(nextNight(bust, { undo: true }), { undo: true });
    expect(back.news.map((n) => n.text)).toEqual(["Blinds up to 20p / 40p", ...START.news.map((n) => n.text)]);
    expect(nextNight(back, { undo: true })).toBe(back);
  });

  it("never gives two bits of news the same id", () => {
    let night = START;
    for (const move of [{ act: "rebuy" }, { undo: true }, { act: "rebuy" }, { act: "bust" }] as const) night = nextNight(night, move);
    expect(new Set(night.news.map((n) => n.id)).size).toBe(night.news.length);
  });

  it("adds up: every night's results come to nothing", () => {
    for (const night of NIGHTS) expect(Object.values(night).reduce((a, b) => a + b, 0)).toBe(0);
    // Nobody lost more than they put in: Max bought in twice.
    for (const name of PLAYERS) expect(RESULTS[name]).toBeGreaterThanOrEqual(name === "Max" ? -2 * BUY_IN : -BUY_IN);
    expect(Object.keys(BEFORE).sort()).toEqual([...PLAYERS].sort());
  });
});
