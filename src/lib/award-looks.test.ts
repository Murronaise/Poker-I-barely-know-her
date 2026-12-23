import { describe, expect, it } from "vitest";
import { splitStat } from "./award-looks";

describe("splitStat", () => {
  it("splits an award's figure into its number and its unit", () => {
    expect(splitStat("+£39.01 a night")).toEqual({ number: "+£39.01", unit: "a night" });
    expect(splitStat("6 nights")).toEqual({ number: "6", unit: "nights" });
    expect(splitStat("+£1,248.23 climb")).toEqual({ number: "+£1,248.23", unit: "climb" });
  });
  it("leaves the unit empty when there isn't one", () => {
    expect(splitStat("+£48.23")).toEqual({ number: "+£48.23", unit: "" });
  });
});
