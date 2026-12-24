import { describe, expect, it } from "vitest";
import { fewestPayments, unpaidBalances, type Balance } from "./direct-payments";

const people = (...pence: number[]): Balance[] => pence.map((p, i) => ({ name: `P${i}`, pence: p }));
const squares = (balances: Balance[]) => {
  const left = new Map(balances.map((b) => [b.name, b.pence]));
  for (const p of fewestPayments(balances)!) {
    expect(p.pence).toBeGreaterThan(0);
    expect(p.from).not.toBe(p.to);
    left.set(p.from, left.get(p.from)! + p.pence);
    left.set(p.to, left.get(p.to)! - p.pence);
  }
  return [...left.values()].every((v) => v === 0);
};

describe("fewest payments", () => {
  it("finds pairs that cancel out", () => expect(fewestPayments(people(-2000, 3500, 2000, -3500))).toHaveLength(2));
  it("finds groups the obvious way misses", () => {
    // Biggest-first takes four; -5+3+2 and -4+4 only need three.
    const b = people(-500, 300, 200, -400, 400);
    expect(fewestPayments(b)).toHaveLength(3);
    expect(squares(b)).toBe(true);
  });
  it("has nothing to do when everyone's square", () => expect(fewestPayments(people(0, 0))).toEqual([]));
  it("won't guess when the money doesn't add up", () => expect(fewestPayments(people(100, -50))).toBeNull());
  it("always squares everyone, never in more payments than people less one", () => {
    let seed = 7;
    const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let i = 0; i < 60; i++) {
      const b = people(...Array.from({ length: 2 + roll(i < 55 ? 8 : 15) }, () => (roll(41) - 20) * 250));
      b.push({ name: "last", pence: 0 - b.reduce((n, x) => n + x.pence, 0) });
      expect(squares(b)).toBe(true);
      expect(fewestPayments(b)!.length).toBeLessThanOrEqual(Math.max(0, b.filter((x) => x.pence).length - 1));
    }
  });
  it("is quick with a full table", () => {
    const b = people(...Array.from({ length: 13 }, (_, i) => (i % 2 ? 1 : -1) * (i + 1) * 137));
    b.push({ name: "last", pence: 0 - b.reduce((n, x) => n + x.pence, 0) });
    const from = performance.now();
    expect(squares(b)).toBe(true);
    expect(performance.now() - from).toBeLessThan(500);
  });
});

it("makes the host whatever's left over", () => {
  expect(unpaidBalances("Toby", [{ name: "Kai", pence: 2500 }], [{ name: "Ben", pence: 3500 }])).toContainEqual({ name: "Toby", pence: -1000 });
});
