import { describe, expect, it } from "vitest";
import {
  applyExchangeToRow,
  suggestSwap,
  canSubmitExchange,
  canSubmitFinalCount,
  claimsMatch,
  countDeclinedRequests,
  describeChipBreakdown,
  describeExchangeEvent,
  exchangeBalance,
  hasAnyCount,
  parseChipCountMap,
  parseClaim,
  rebuyAskFor,
  type ChipCountMap,
} from "./chip-requests";
import type { ChipDenom } from "./chip-count";

const SET: ChipDenom[] = [
  { id: "white", label: "White", color: "#fff", pence: 10 },
  { id: "red", label: "Red", color: "#f00", pence: 20 },
  { id: "blue", label: "Blue", color: "#00f", pence: 100 },
];

describe("hasAnyCount", () => {
  it("false for undefined, empty, or all-zero", () => {
    expect(hasAnyCount(undefined)).toBe(false);
    expect(hasAnyCount({})).toBe(false);
    expect(hasAnyCount({ red: 0 })).toBe(false);
  });
  it("true once something is positive", () => {
    expect(hasAnyCount({ red: 1 })).toBe(true);
    expect(hasAnyCount({ red: 0, blue: 2 })).toBe(true);
  });
});

describe("parseChipCountMap", () => {
  it("accepts a well-formed map, dropping explicit zeros", () => {
    expect(parseChipCountMap({ red: 2, white: 0 })).toEqual({ red: 2 });
  });
  it("accepts an empty object", () => {
    expect(parseChipCountMap({})).toEqual({});
  });
  it("rejects non-objects, arrays, and null", () => {
    expect(parseChipCountMap(null)).toBeNull();
    expect(parseChipCountMap("red")).toBeNull();
    expect(parseChipCountMap(42)).toBeNull();
    expect(parseChipCountMap([1, 2])).toBeNull();
  });
  it("rejects a negative, non-integer, or non-numeric count", () => {
    expect(parseChipCountMap({ red: -1 })).toBeNull();
    expect(parseChipCountMap({ red: 1.5 })).toBeNull();
    expect(parseChipCountMap({ red: "2" })).toBeNull();
    expect(parseChipCountMap({ red: NaN })).toBeNull();
    expect(parseChipCountMap({ red: Infinity })).toBeNull();
  });
  it("rejects a non-string/empty key", () => {
    // Object.entries always gives string keys, but an empty key must still fail.
    expect(parseChipCountMap({ "": 1 })).toBeNull();
  });
});

describe("parseClaim", () => {
  it("parses a valid final_count claim", () => {
    expect(parseClaim("final_count", { counts: { red: 3 } })).toEqual({ counts: { red: 3 } });
  });
  it("rejects a final_count claim missing counts", () => {
    expect(parseClaim("final_count", {})).toBeNull();
    expect(parseClaim("final_count", { counts: null })).toBeNull();
  });
  it("parses a valid exchange claim", () => {
    expect(parseClaim("exchange", { giving: { red: 2 }, receiving: { blue: 1 } })).toEqual({
      giving: { red: 2 },
      receiving: { blue: 1 },
    });
  });
  it("rejects an exchange claim missing either side", () => {
    expect(parseClaim("exchange", { giving: { red: 2 } })).toBeNull();
    expect(parseClaim("exchange", { receiving: { blue: 1 } })).toBeNull();
    expect(parseClaim("exchange", { giving: "nope", receiving: { blue: 1 } })).toBeNull();
  });
  it("rejects a non-object value entirely", () => {
    expect(parseClaim("final_count", null)).toBeNull();
    expect(parseClaim("final_count", "counts")).toBeNull();
  });
});

describe("claimsMatch", () => {
  it("matches identical maps", () => {
    expect(claimsMatch({ red: 2, blue: 1 }, { red: 2, blue: 1 })).toBe(true);
  });
  it("matches regardless of key order / explicit zero vs absent", () => {
    expect(claimsMatch({ blue: 1, red: 2, white: 0 }, { red: 2, blue: 1 })).toBe(true);
  });
  it("both empty match", () => {
    expect(claimsMatch({}, undefined)).toBe(true);
  });
  it("detects a different count on a shared denom", () => {
    expect(claimsMatch({ red: 2 }, { red: 3 })).toBe(false);
  });
  it("detects an extra denom on one side", () => {
    expect(claimsMatch({ red: 2 }, { red: 2, blue: 1 })).toBe(false);
  });
});

describe("exchangeBalance", () => {
  it("balanced when both sides are worth exactly the same and non-zero", () => {
    // 10 white (10p) = 100p = 1 blue (100p)
    const b = exchangeBalance(SET, { white: 10 }, { blue: 1 });
    expect(b).toEqual({ givingPence: 100, receivingPence: 100, balanced: true });
  });
  it("not balanced when the sides differ", () => {
    const b = exchangeBalance(SET, { white: 5 }, { blue: 1 });
    expect(b.balanced).toBe(false);
  });
  it("not balanced when both sides are empty (0 = 0, but nothing to trade)", () => {
    const b = exchangeBalance(SET, {}, {});
    expect(b).toEqual({ givingPence: 0, receivingPence: 0, balanced: false });
  });
  it("not balanced when only one side has chips", () => {
    expect(exchangeBalance(SET, { white: 10 }, {}).balanced).toBe(false);
    expect(exchangeBalance(SET, {}, { blue: 1 }).balanced).toBe(false);
  });
  it("ignores denoms not in the current set (e.g. a chip removed since submission)", () => {
    const b = exchangeBalance(SET, { white: 10, "removed-denom": 99 }, { blue: 1 });
    expect(b.givingPence).toBe(100);
  });
});

describe("canSubmitFinalCount / canSubmitExchange", () => {
  it("final count needs at least one chip", () => {
    expect(canSubmitFinalCount(undefined)).toBe(false);
    expect(canSubmitFinalCount({})).toBe(false);
    expect(canSubmitFinalCount({ red: 1 })).toBe(true);
  });
  it("exchange needs the two sides to balance", () => {
    expect(canSubmitExchange(SET, { white: 10 }, { blue: 1 })).toBe(true);
    expect(canSubmitExchange(SET, { white: 9 }, { blue: 1 })).toBe(false);
    expect(canSubmitExchange(SET, {}, {})).toBe(false);
  });
});

describe("applyExchangeToRow", () => {
  it("subtracts given chips and adds received chips", () => {
    const row: ChipCountMap = { white: 20, red: 4 };
    const next = applyExchangeToRow(row, { white: 10 }, { blue: 1 });
    expect(next).toEqual({ white: 10, red: 4, blue: 1 });
  });
  it("starts from an empty/undefined row", () => {
    expect(applyExchangeToRow(undefined, {}, { blue: 2 })).toEqual({ blue: 2 });
  });
  it("clamps at 0 instead of going negative when the row under-counts what's given", () => {
    const row: ChipCountMap = { white: 3 };
    const next = applyExchangeToRow(row, { white: 10 }, { blue: 1 });
    expect(next.white).toBeUndefined();
    expect(next.blue).toBe(1);
  });
  it("removing every chip of a denom deletes the key rather than leaving a 0", () => {
    const next = applyExchangeToRow({ white: 10 }, { white: 10 }, {});
    expect(next).toEqual({});
    expect(Object.prototype.hasOwnProperty.call(next, "white")).toBe(false);
  });
  it("adding to an existing denom accumulates rather than overwrites", () => {
    const next = applyExchangeToRow({ blue: 1 }, {}, { blue: 2 });
    expect(next.blue).toBe(3);
  });
});

describe("describeChipBreakdown / describeExchangeEvent", () => {
  it("lists chips in the set's own order, separated by commas", () => {
    expect(describeChipBreakdown(SET, { blue: 1, white: 20, red: 4 })).toBe("20 white, 4 red, 1 blue");
  });
  it("omits zero/absent denoms", () => {
    expect(describeChipBreakdown(SET, { white: 20, red: 0 })).toBe("20 white");
  });
  it("empty map yields an empty string", () => {
    expect(describeChipBreakdown(SET, {})).toBe("");
  });
  it("builds the full exchange sentence (set order: White, Red, Blue)", () => {
    expect(describeExchangeEvent("Toby", SET, { red: 20, white: 4 }, { blue: 2 })).toBe(
      "Toby swapped 4 white, 20 red for 2 blue",
    );
  });
});

describe("countDeclinedRequests", () => {
  it("counts only rejected rows, not pending/confirmed/cancelled", () => {
    const rows = [
      { status: "pending" as const },
      { status: "rejected" as const },
      { status: "confirmed" as const },
      { status: "rejected" as const },
      { status: "cancelled" as const },
    ];
    expect(countDeclinedRequests(rows)).toBe(2);
  });
  it("zero for a clean history or no history at all", () => {
    expect(countDeclinedRequests([])).toBe(0);
    expect(countDeclinedRequests([{ status: "confirmed" }])).toBe(0);
  });
});

describe("rebuy requests", () => {
  const players = [
    { name: "Tom", cashOut: null },
    { name: "Ann", cashOut: 0 },
    { name: "Bob", cashOut: 31.5 },
  ];

  it("finds the asker however they spell it, and says if a rebuy makes sense", () => {
    expect(rebuyAskFor(players, " tom")).toEqual({ name: "Tom", state: "playing" });
    expect(rebuyAskFor(players, "Ann").state).toBe("bust");
    expect(rebuyAskFor(players, "Bob").state).toBe("cashed-out");
    expect(rebuyAskFor(players, "Zoe")).toEqual({ name: "Zoe", state: "missing" });
  });

  it("only reads a sensible amount", () => {
    expect(parseClaim("rebuy", { amount: 2500 })).toEqual({ amount: 2500 });
    for (const amount of [0, -5, 12.5, "25", undefined]) expect(parseClaim("rebuy", { amount })).toBeNull();
  });
});

describe("suggestSwap", () => {
  const set = [10, 20, 50, 100, 200].map((pence) => ({ id: `c${pence}`, label: `${pence}`, color: "#fff", pence }));
  const worth = (m: ChipCountMap) => set.reduce((sum, d) => sum + (m[d.id] ?? 0) * d.pence, 0);
  it("always comes to the same, both ways", () => {
    for (let a = 0; a <= 25; a++)
      for (let b = 0; b <= 6; b++)
        for (const giving of [{ c10: a, c100: b }, { c20: a, c200: b }, { c50: a, c10: b }] as ChipCountMap[])
          for (const bigger of [true, false]) expect(worth(suggestSwap(set, giving, bigger))).toBe(worth(giving));
  });
  it("mixes the colours, and goes the way it's asked", () => {
    expect(suggestSwap(set, { c10: 10 }, true)).toEqual({ c100: 1 });
    expect(suggestSwap(set, { c10: 74 }, true)).toEqual({ c200: 2, c100: 2, c50: 2, c20: 2 });
    expect(suggestSwap(set, { c200: 1 }, false)).toEqual({ c100: 1, c50: 1, c20: 2, c10: 1 });
    expect(suggestSwap(set, {}, true)).toEqual({});
  });
  it("leaves what the colours can't make", () => {
    expect(suggestSwap([set[1], set[2]], { c50: 1 }, false)).toEqual({ c20: 2 });
  });
});
