import { describe, expect, it } from "vitest";
import { countUp, countUpOrder, countUpText, nextBlank } from "./countUp";

const p = (name: string, buyIn: number, cashOut: number | null) => ({ name, buyIn, cashOut });

describe("countUp", () => {
  it("starts with the whole pot still to count", () => {
    const c = countUp([p("Ann", 25, null), p("Bob", 50, null)]);
    expect(c).toMatchObject({ potPence: 7500, countedPence: 0, leftPence: 7500, state: "counting", lastOne: null });
    expect(c.blanks).toEqual(["Ann", "Bob"]);
  });

  it("counts a bust as in, not as missing", () => {
    const c = countUp([p("Ann", 25, 0), p("Bob", 25, 50)]);
    expect(c.blanks).toEqual([]);
    expect(c.state).toBe("balanced");
  });

  it("works out what the last player should have", () => {
    const c = countUp([p("Ann", 25, 62.5), p("Bob", 50, null), p("Cat", 25, 0)]);
    expect(c.lastOne).toEqual({ name: "Bob", pence: 3750 });
  });

  it("offers no figure for the last player once too much is counted", () => {
    const c = countUp([p("Ann", 25, 80), p("Bob", 25, null)]);
    expect(c.state).toBe("over");
    expect(c.leftPence).toBe(-3000);
    expect(c.lastOne).toBeNull();
  });

  it("knows when everyone is in but it doesn't add up", () => {
    expect(countUp([p("Ann", 25, 20), p("Bob", 25, 26)]).state).toBe("short");
    expect(countUp([p("Ann", 25, 25), p("Bob", 25, 25.01)]).state).toBe("over");
  });

  it("matches to the penny whatever the decimals do", () => {
    // 0.1 + 0.2 isn't exactly 0.3 to a computer.
    expect(countUp([p("Ann", 0.1, 0.3), p("Bob", 0.2, 0)]).state).toBe("balanced");
    const many = Array.from({ length: 9 }, (_, i) => p(`P${i}`, 20.1, i === 0 ? 180.9 : 0));
    expect(countUp(many).state).toBe("balanced");
  });
});

describe("countUpText", () => {
  const say = (...players: ReturnType<typeof p>[]) => countUpText(countUp(players));
  it("says what's left, in plain words", () => {
    expect(say(p("Ann", 100, 137.5), p("Bob", 100, null))).toEqual({
      title: "£62.50 still to count",
      detail: "out of £200.00",
    });
    expect(say(p("Ann", 25, 54), p("Bob", 25, null)).title).toBe("£4.00 too much");
    expect(say(p("Ann", 25, 46), p("Bob", 25, 0)).title).toBe("£4.00 missing");
    expect(say(p("Ann", 25, 50), p("Bob", 25, 0)).title).toBe("All £50.00 counted");
  });
});

describe("getting round the list", () => {
  const table = [p("Out", 25, 40), p("Ann", 25, null), p("Bust", 25, 0), p("Bob", 25, null)];

  it("puts those still to count first, and keeps table order within each group", () => {
    expect(countUpOrder(table)).toEqual(["Ann", "Bob", "Out", "Bust"]);
  });

  it("moves to the next empty box, back round to the top, and stops at the end", () => {
    const order = countUpOrder(table);
    expect(nextBlank(order, ["Ann", "Bob"], "Ann")).toBe("Bob");
    expect(nextBlank(order, ["Ann", "Bob"], "Bob")).toBe("Ann");
    expect(nextBlank(order, ["Ann"], "Ann")).toBeNull();
    expect(nextBlank(order, [], "Out")).toBeNull();
  });
});
