import { describe, expect, it } from "vitest";
import { placeOnWheel, turnsTo } from "./wheel";

describe("the photo wheel", () => {
  it("goes the short way round", () => {
    expect(turnsTo(8, 0, 9)).toBe(-1);
    expect(turnsTo(2, 0, 9)).toBe(2);
    expect(turnsTo(0, 0, 1)).toBe(0);
  });

  it("always shows whoever's in front, for any number of players", () => {
    for (const n of [1, 2, 3, 4, 6, 7, 9, 12, 30]) for (let p = 0; p < n; p++) expect(placeOnWheel(p, p, n)).toMatchObject({ opacity: 1, light: 1, z: 100 });
  });

  it("never lets anybody be seen swapping sides", () => {
    for (const n of [2, 3, 4, 5, 6]) expect(placeOnWheel(0, n / 2, n).opacity).toBe(0);
  });
});
