import { describe, expect, it } from "vitest";
import { placed } from "./night-places";

const p = (name: string, buyIn: number, cashOut: number) => ({ name, buyIn, cashOut });

describe("placed", () => {
  it("puts the biggest profit first", () => {
    expect(placed([p("Kai", 20, 0), p("Toby", 20, 40)]).map((x) => [x.name, x.net, x.place])).toEqual([
      ["Toby", 20, 1],
      ["Kai", -20, 2],
    ]);
  });

  it("gives the same place to anyone level, to the penny", () => {
    const list = placed([p("Toby", 10, 20.1), p("Kai", 20, 30.1), p("Jake", 30, 9.8)]);
    expect(list.map((x) => [x.name, x.place])).toEqual([
      ["Kai", 1],
      ["Toby", 1],
      ["Jake", 3],
    ]);
  });
});
