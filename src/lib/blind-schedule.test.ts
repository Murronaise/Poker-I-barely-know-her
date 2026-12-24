import { describe, expect, it } from "vitest";
import {
  buildScheduleLevels,
  followingLevel,
  generateStepLevels,
  defaultCustomLevels,
  MAX_LEVELS,
  catchUpSchedule,
  decodeScheduleParam,
  encodeScheduleParam,
  generateDoublingLevels,
  levelAt,
  nextIndex,
  nextPlayingIndex,
  normalizeLevels,
  parseScheduleConfig,
  type BlindLevel,
} from "./blind-schedule";

const MIN = 60_000;
const L = (sb: number, bb: number, minutes: number): BlindLevel => ({ sb, bb, minutes });
const brk = (minutes: number): BlindLevel => ({ sb: 0, bb: 0, minutes, isBreak: true });

describe("generateDoublingLevels", () => {
  it("doubles until the cap is hit exactly", () => {
    const lv = generateDoublingLevels({ sb: 0.1, bb: 0.2, minutes: 20, capBb: 1.6 })!;
    expect(lv.map((l) => l.bb)).toEqual([0.2, 0.4, 0.8, 1.6]);
    expect(lv.map((l) => l.sb)).toEqual([0.1, 0.2, 0.4, 0.8]);
    expect(lv.every((l) => l.minutes === 20)).toBe(true);
  });
  it("lands on the cap rather than overshooting", () => {
    const lv = generateDoublingLevels({ sb: 0.1, bb: 0.2, minutes: 15, capBb: 1 })!;
    expect(lv.map((l) => l.bb)).toEqual([0.2, 0.4, 0.8, 1]);
    expect(lv[lv.length - 1].sb).toBe(0.5);
  });
  it("cap at or below the starting bb gives one level", () => {
    expect(generateDoublingLevels({ sb: 0.1, bb: 0.2, minutes: 15, capBb: 0.2 })).toHaveLength(1);
    expect(generateDoublingLevels({ sb: 0.1, bb: 0.2, minutes: 15, capBb: 0.1 })).toHaveLength(1);
    expect(generateDoublingLevels({ sb: 0.1, bb: 0.2, minutes: 15, capBb: NaN })).toHaveLength(1);
  });
  it("never exceeds MAX_LEVELS, even with a silly cap", () => {
    const lv = generateDoublingLevels({ sb: 0.01, bb: 0.02, minutes: 5, capBb: 1e12 })!;
    expect(lv.length).toBeLessThanOrEqual(MAX_LEVELS);
  });
  it("rejects invalid input and clamps minutes", () => {
    expect(generateDoublingLevels({ sb: 0.2, bb: 0.1, minutes: 5, capBb: 1 })).toBeNull();
    expect(generateDoublingLevels({ sb: 0, bb: 0.1, minutes: 5, capBb: 1 })).toBeNull();
    expect(generateDoublingLevels({ sb: 0.1, bb: 0.2, minutes: 0, capBb: 1 })).toBeNull();
    expect(generateDoublingLevels({ sb: 0.1, bb: 0.2, minutes: 9999, capBb: 0.2 })![0].minutes).toBe(240);
  });
});

describe("normalizeLevels / navigation", () => {
  it("drops leading breaks and invalid levels, copies blinds into breaks", () => {
    const out = normalizeLevels([brk(5), L(0.1, 0.2, 10), brk(5), L(0.3, 0.2, 10), { bad: 1 }, L(0.2, 0.4, 10)])!;
    expect(out).toEqual([L(0.1, 0.2, 10), { sb: 0.1, bb: 0.2, minutes: 5, isBreak: true }, L(0.2, 0.4, 10)]);
  });
  it("null when nothing playable", () => {
    expect(normalizeLevels([brk(5)])).toBeNull();
    expect(normalizeLevels([])).toBeNull();
  });
  it("levelAt repeats the last playing level past the end", () => {
    const levels = normalizeLevels([L(0.1, 0.2, 10), L(0.2, 0.4, 10), brk(5)])!;
    expect(levelAt(levels, 5)).toEqual(L(0.2, 0.4, 10));
    expect(nextIndex(levels, 99)).toBe(levels.length);
    expect(nextPlayingIndex(levels, 1)).toBe(levels.length);
  });
  it("encode/decode round-trips", () => {
    const levels = normalizeLevels([L(0.1, 0.2, 10), brk(5), L(0.2, 0.4, 15)])!;
    expect(decodeScheduleParam(encodeScheduleParam(levels))).toEqual(levels);
    expect(decodeScheduleParam("!!!")).toBeNull();
    expect(decodeScheduleParam(null)).toBeNull();
  });
});

describe("catchUpSchedule", () => {
  const levels = normalizeLevels([L(0.1, 0.2, 10), L(0.2, 0.4, 10), brk(5), L(0.4, 0.8, 10)])!;
  const t0 = 1_000_000_000;

  it("moves one level when just past the end", () => {
    const r = catchUpSchedule(levels, 0, 1, t0, t0 + 1000);
    expect(r.index).toBe(1);
    expect(r.blindLevel).toBe(2);
    expect(r.endsAt).toBe(t0 + 10 * MIN);
    expect(r.steps.map((s) => s.index)).toEqual([1]);
  });

  it("after a long sleep lands on the level containing now, with true remaining time", () => {
    // Level 0 ended at t0. L1: t0..t0+10, break: +10..+15, L3: +15..+25.
    const now = t0 + 17 * MIN;
    const r = catchUpSchedule(levels, 0, 1, t0, now);
    expect(r.index).toBe(3);
    expect(r.blindLevel).toBe(3); // break doesn't bump the number
    expect(r.endsAt).toBe(t0 + 25 * MIN);
    expect(r.endsAt - now).toBe(8 * MIN);
    expect(r.steps.map((s) => s.index)).toEqual([1, 2, 3]);
    expect(r.steps[1].level.isBreak).toBe(true);
    expect(r.steps[2].startedAt).toBe(t0 + 15 * MIN);
  });

  it("endsAt is always strictly after now (boundary: exactly at a level end)", () => {
    const now = t0 + 10 * MIN;
    const r = catchUpSchedule(levels, 0, 1, t0, now);
    expect(r.endsAt).toBeGreaterThan(now);
    expect(r.index).toBe(2); // the break starts exactly now
  });

  it("past the schedule end, the last level repeats arithmetically", () => {
    const now = t0 + 25 * MIN + 95 * MIN; // 95 min into the tail, 10 min repeats
    const r = catchUpSchedule(levels, 0, 1, t0, now, 10);
    expect(r.index).toBe(levels.length);
    expect(r.endsAt).toBeGreaterThan(now);
    expect(r.endsAt - now).toBeLessThanOrEqual(10 * MIN);
    expect((r.endsAt - (t0 + 25 * MIN)) % (10 * MIN)).toBe(0);
    expect(r.blindLevel).toBe(3);
    expect(r.repeats).toBe(10);
  });

  it("a day of sleep doesn't hang or lose the clock", () => {
    const now = t0 + 24 * 60 * MIN;
    const r = catchUpSchedule(levels, 0, 1, t0, now, 7);
    expect(r.endsAt).toBeGreaterThan(now);
    expect(r.endsAt - now).toBeLessThanOrEqual(7 * MIN);
  });
});

describe("generateStepLevels", () => {
  const pairs = (l: { sb: number; bb: number }[] | null) => l!.map((x) => [x.sb, x.bb]);
  it("goes up by the starting blinds until the top", () => {
    expect(pairs(generateStepLevels({ sb: 0.1, bb: 0.2, minutes: 20, capBb: 1 }))).toEqual([
      [0.1, 0.2], [0.2, 0.4], [0.3, 0.6], [0.4, 0.8], [0.5, 1],
    ]);
  });
  it("lands on a top that falls between two levels", () => {
    expect(pairs(generateStepLevels({ sb: 0.1, bb: 0.2, minutes: 20, capBb: 0.5 }))).toEqual([
      [0.1, 0.2], [0.2, 0.4], [0.25, 0.5],
    ]);
  });
  it("copes with odd blinds, silly tops and bad ones", () => {
    expect(pairs(generateStepLevels({ sb: 0.05, bb: 0.15, minutes: 20, capBb: 0.45 }))).toEqual([
      [0.05, 0.15], [0.1, 0.3], [0.15, 0.45],
    ]);
    expect(generateStepLevels({ sb: 0.1, bb: 0.2, minutes: 20, capBb: NaN })).toHaveLength(1);
    expect(generateStepLevels({ sb: 0.1, bb: 0.2, minutes: 20, capBb: 0.1 })).toHaveLength(1);
    expect(generateStepLevels({ sb: 0.1, bb: 0.2, minutes: 20, capBb: 1e9 })).toHaveLength(MAX_LEVELS);
    expect(generateStepLevels({ sb: 0, bb: 0.2, minutes: 20, capBb: 1 })).toBeNull();
  });
  it("is remembered and rebuilt", () => {
    const cfg = { mode: "step", sb: 0.1, bb: 0.2, minutes: 20, capBb: 1 };
    expect(parseScheduleConfig(cfg)).toEqual(cfg);
    expect(buildScheduleLevels(parseScheduleConfig(cfg)!)).toHaveLength(5);
  });
});

describe("followingLevel", () => {
  it("carries on a steady climb, ignoring breaks", () => {
    const l = defaultCustomLevels(30);
    expect(followingLevel([...l, { sb: 0.5, bb: 1, minutes: 10, isBreak: true }])).toEqual({ sb: 0.6, bb: 1.2, minutes: 30 });
  });
  it("otherwise doubles", () => {
    const at = (sb: number) => ({ sb, bb: sb * 2, minutes: 15 });
    expect(followingLevel([at(0.1), at(0.2), at(0.4)])).toEqual({ sb: 0.8, bb: 1.6, minutes: 15 });
    expect(followingLevel([at(0.1), at(0.2)])?.sb).toBe(0.4);
    expect(followingLevel([])).toBeNull();
  });
});

describe("defaultCustomLevels", () => {
  it("is the host's 10p/20p to 50p/£1 progression", () => {
    expect(defaultCustomLevels(45)).toEqual([
      { sb: 0.1, bb: 0.2, minutes: 45 },
      { sb: 0.2, bb: 0.4, minutes: 45 },
      { sb: 0.3, bb: 0.6, minutes: 45 },
      { sb: 0.4, bb: 0.8, minutes: 45 },
      { sb: 0.5, bb: 1, minutes: 45 },
    ]);
    expect(defaultCustomLevels().every((l) => l.minutes === 60)).toBe(true);
  });
  it("is accepted as a valid schedule", () => {
    expect(normalizeLevels(defaultCustomLevels())).toHaveLength(5);
  });
});
