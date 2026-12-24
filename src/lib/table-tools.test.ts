import { describe, expect, it } from "vitest";
import {
  addShotTime, pauseShot, readBombPots, rescaleByWinningsPence, runShot, shareOut, shotLeft, splitBill, startBombPots,
} from "./table-tools";

const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);

describe("splitting a bill", () => {
  it("comes to the penny, with the odd ones to the first few", () => {
    expect(splitBill(1000, 3)).toEqual([334, 333, 333]);
    expect(splitBill(4735, 6)).toEqual([790, 789, 789, 789, 789, 789]);
    expect(splitBill(2, 5)).toEqual([1, 1, 0, 0, 0]);
    expect(splitBill(500, 0)).toEqual([]);
  });
  it("never loses a penny, whatever the weights", () => {
    for (let pence = 0; pence < 400; pence += 7) {
      const shares = shareOut(pence, [3, 0, 11, 7.5, 1]);
      expect(sum(shares)).toBe(pence);
      expect(shares[1]).toBe(0);
    }
  });
});

describe("sharing a miscount by who won most", () => {
  const buyIns = [2500, 2500, 5000, 2500];
  it("takes too much off the winners, most from the biggest win", () => {
    const out = rescaleByWinningsPence(buyIns, [6500, 3500, 3500, 0])!;
    expect(out.diffCents).toBe(1000);
    expect(out.amountsPence).toEqual([5700, 3300, 3500, 0]);
    expect(sum(out.amountsPence)).toBe(sum(buyIns));
  });
  it("gives what's missing to the winners the same way", () => {
    const out = rescaleByWinningsPence(buyIns, [6500, 3500, 1999, 0])!;
    expect(out.diffCents).toBe(-501);
    expect(out.amountsPence[2]).toBe(1999);
    expect(sum(out.amountsPence)).toBe(sum(buyIns));
  });
  it("never takes a winner below their buy-in", () => {
    const out = rescaleByWinningsPence([1000, 1000], [1700, 1300])!;
    expect(out.amountsPence).toEqual([1000, 1000]);
  });
  it("has nothing to go by when nobody's up", () => {
    expect(rescaleByWinningsPence([1000, 1000], [900, 1000])).toBeNull();
  });
});

describe("the shot clock", () => {
  it("counts down, stops and carries on", () => {
    const running = runShot({ leftMs: 30_000 }, 1000);
    expect(shotLeft(running, 11_000)).toBe(20_000);
    const stopped = pauseShot(running, 11_000);
    expect(shotLeft(stopped, 99_000)).toBe(20_000);
    expect(shotLeft(runShot(stopped, 50_000), 60_000)).toBe(10_000);
    expect(shotLeft(running, 99_000)).toBe(0);
  });
  it("adds time without changing whether it's running", () => {
    expect(shotLeft(addShotTime({ endsAt: 5000 }, 30_000, 1000), 1000)).toBe(34_000);
    expect(addShotTime({ leftMs: 2000 }, 30_000, 1000)).toEqual({ leftMs: 32_000 });
    expect(shotLeft(addShotTime({ endsAt: 5000 }, 30_000, 9000), 9000)).toBe(30_000);
  });
});

describe("bomb pots", () => {
  it("come round again, and survive a reload", () => {
    const on = startBombPots(45, 1000);
    expect(on.dueAt).toBe(1000 + 45 * 60_000);
    expect(readBombPots(JSON.stringify(on), 2000)).toEqual(on);
  });
  it("forget another night, and rubbish", () => {
    const on = startBombPots(30, 0);
    expect(readBombPots(JSON.stringify(on), 24 * 3_600_000)).toBeNull();
    for (const bad of [null, "", "{", "null", "{}", '{"everyMin":0,"dueAt":5}', '{"everyMin":"30","dueAt":5}']) {
      expect(readBombPots(bad, 0)).toBeNull();
    }
  });
});
