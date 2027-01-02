import { expect, it } from "vitest";
import { leanAt } from "./wobble";

it("rocks right, then left, smaller each time, and ends flat", () => {
  const [right, left, again] = [0.12, 0.37, 0.62].map(leanAt);
  expect(right).toBeGreaterThan(0.3);
  expect(left).toBeLessThan(-0.2);
  expect(again).toBeGreaterThan(0);
  expect(again).toBeLessThan(-left);
  expect([leanAt(0), leanAt(1), leanAt(2)]).toEqual([0, 0, 0]);
});
