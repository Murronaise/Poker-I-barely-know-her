import { describe, expect, it } from "vitest";
import { formatMoney, formatMoneyPence, isNegativeFormatted, typedNumber } from "./money";

const M = "\u2212";

describe("formatMoney", () => {
  it("formats pounds with two decimals", () => {
    expect(formatMoney(25)).toBe("£25.00");
    expect(formatMoney(0.5)).toBe("£0.50");
    expect(formatMoney(0)).toBe("£0.00");
  });
  it("adds thousands separators", () => {
    expect(formatMoney(2525)).toBe("£2,525.00");
    expect(formatMoney(1234567.891)).toBe("£1,234,567.89");
  });
  it("uses U+2212 for negatives", () => {
    expect(formatMoney(-25)).toBe(`${M}£25.00`);
    expect(formatMoney(-25)).not.toContain("-");
    expect(formatMoney(-1500.5)).toBe(`${M}£1,500.50`);
  });
  it("signed adds + only for positives", () => {
    expect(formatMoney(75, { signed: true })).toBe("+£75.00");
    expect(formatMoney(-75, { signed: true })).toBe(`${M}£75.00`);
    expect(formatMoney(0, { signed: true })).toBe("£0.00");
  });
  it("short leaves off .00, but keeps real pence", () => {
    expect(formatMoney(25, { short: true })).toBe("£25");
    expect(formatMoney(12.5, { short: true })).toBe("£12.50");
    expect(formatMoney(1200, { short: true, signed: true })).toBe("+£1,200");
    expect(formatMoney(-25, { short: true })).toBe(`${M}£25`);
    expect(formatMoney(0, { short: true })).toBe("£0");
  });
  it("tiny values round to £0.00 with no sign", () => {
    expect(formatMoney(-0.001)).toBe("£0.00");
    expect(formatMoney(0.004, { signed: true })).toBe("£0.00");
    expect(formatMoney(-0.004, { signed: true })).toBe("£0.00");
    expect(formatMoney(-0.005)).toBe(`${M}£0.01`);
  });
  it("treats non-finite as zero", () => {
    expect(formatMoney(NaN)).toBe("£0.00");
    expect(formatMoney(Infinity)).toBe("£0.00");
  });
});

describe("formatMoneyPence", () => {
  it("converts pence to pounds", () => {
    expect(formatMoneyPence(2500)).toBe("£25.00");
    expect(formatMoneyPence(5)).toBe("£0.05");
    expect(formatMoneyPence(252500)).toBe("£2,525.00");
  });
  it("handles sign options and negatives", () => {
    expect(formatMoneyPence(-2500)).toBe(`${M}£25.00`);
    expect(formatMoneyPence(7500, { signed: true })).toBe("+£75.00");
    expect(formatMoneyPence(0, { signed: true })).toBe("£0.00");
    expect(formatMoneyPence(NaN)).toBe("£0.00");
  });
});

describe("isNegativeFormatted", () => {
  it("spots formatMoney negatives (true minus) and plain-hyphen percentages", () => {
    expect(isNegativeFormatted(formatMoney(-12, { signed: true }))).toBe(true);
    expect(isNegativeFormatted("-8%")).toBe(true);
  });
  it("is false for positives, zero and empty values", () => {
    expect(isNegativeFormatted(formatMoney(12, { signed: true }))).toBe(false);
    expect(isNegativeFormatted(formatMoney(0, { signed: true }))).toBe(false);
    expect(isNegativeFormatted("+8%")).toBe(false);
    expect(isNegativeFormatted("")).toBe(false);
    expect(isNegativeFormatted(undefined)).toBe(false);
  });
});

describe("typedNumber", () => {
  it("reads amounts however they're typed", () => {
    expect(["20", "£20", "£ 5", "12,50", "12,5", "1,250", "1,250.50", "12,345,678", ".5", "0."].map(typedNumber)).toEqual([
      20, 20, 5, 12.5, 12.5, 1250, 1250.5, 12345678, 0.5, 0,
    ]);
  });
  it("isn't fooled by anything else", () => {
    for (const text of ["", ".", "abc", "-5", "1.2.3", "20x"]) expect(typedNumber(text)).toBeNaN();
  });
});
