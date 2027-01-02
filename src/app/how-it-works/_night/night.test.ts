import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cardKey, categoryName, describeHand, evaluate5, bestOmahaHand } from "@/lib/poker-hand";
import { answerTo, QUESTIONS, RANKS } from "./hands";
import { after, groupOf, GROUPS, LESSONS, stepsOf } from "./lessons";

const keys = (list: { rank: number; suit: string }[]) => list.map((c) => `${c.rank}${c.suit}`);

describe("the lessons", () => {
  it("has a film and a picture for each, and never one address for two things", () => {
    const ids = [...GROUPS, ...LESSONS].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of LESSONS) for (const file of [`${l.clip}.mp4`, `${l.clip}.webp`, `play/${l.clip}.mp4`, `play/${l.clip}.webp`]) expect(existsSync(`public/vault/how/${file}`), file).toBe(true);
  });

  it("gives every step time to be seen, one after another", () => {
    for (const l of LESSONS) {
      const steps = stepsOf(l);
      expect(steps[0].from).toBe(0);
      for (const step of steps) expect(step.to - step.from, `${l.id}: ${step.say}`).toBeGreaterThan(1);
    }
  });

  it("keeps the ones the app links to, each in its own group", () => {
    expect(groupOf("omaha-rules")?.title).toBe("Learn poker");
    expect(groupOf("holdem")?.title).toBe("Learn poker");
    expect(groupOf("host")?.title).toBe("Be the host");
    expect(groupOf("nothing")).toBeUndefined();
  });

  it("goes all the way round", () => {
    const seen = new Set<string>();
    for (let l = LESSONS[0]; !seen.has(l.id); l = after(l)) seen.add(l.id);
    expect(seen.size).toBe(LESSONS.length);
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

it("what beats what: every example is what it says, best first", () => {
  for (const r of RANKS) {
    expect(evaluate5(r.cards).category).toBe(r.category);
    expect(r.name.toLowerCase()).toBe(categoryName(r.category).toLowerCase());
  }
  expect(RANKS.map((r) => r.category)).toEqual([8, 7, 6, 5, 4, 3, 2, 1, 0]);
});
