import { expect, it } from "vitest";
import { amountsUpTo } from "./chart-scale";

it("goes up to a round amount", () => {
  expect([0, 0.3, 10, 37, 110, 201, 999].map(amountsUpTo)).toEqual([10, 0.5, 10, 50, 200, 250, 1000]);
});
