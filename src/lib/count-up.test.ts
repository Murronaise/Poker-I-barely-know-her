import { describe, expect, it } from "vitest";
import { COUNT_UP_MS, canCountUp, countFrame, easeOutCubic, parseCountable } from "./count-up";
import { formatMoney } from "./money";

describe("parseCountable", () => {
  it("splits currency into sign-prefix, amount and decimals", () => {
    expect(parseCountable("£25.00")).toEqual({
      prefix: "£", suffix: "", target: 25, decimals: 2, grouped: false,
    });
  });

  it("keeps a true minus sign in the prefix and counts the magnitude", () => {
    expect(parseCountable(formatMoney(-2525))).toEqual({
      prefix: "−£", suffix: "", target: 2525, decimals: 2, grouped: true,
    });
  });

  it("reads plain integers and keeps any suffix", () => {
    expect(parseCountable("3 nights")).toEqual({
      prefix: "", suffix: " nights", target: 3, decimals: 0, grouped: false,
    });
    expect(parseCountable("#1")).toMatchObject({ prefix: "#", target: 1 });
  });

  it("reads a one-decimal average and a percentage", () => {
    expect(parseCountable("8.5")).toMatchObject({ target: 8.5, decimals: 1 });
    expect(parseCountable("+12%")).toEqual({
      prefix: "+", suffix: "%", target: 12, decimals: 0, grouped: false,
    });
  });

  it("leaves alone text with no number, or more than one number", () => {
    expect(parseCountable("—")).toBeNull();
    expect(parseCountable("")).toBeNull();
    expect(parseCountable("4h 12m")).toBeNull();
    expect(parseCountable("12 Dec 2026")).toBeNull();
  });
});

describe("countFrame", () => {
  it("starts at the zero form of the text, with no sign on zero", () => {
    expect(countFrame(parseCountable("+£75.00")!, 0)).toBe("£0.00");
    expect(countFrame(parseCountable(formatMoney(-25))!, 0)).toBe("£0.00");
  });

  it("keeps the sign and the page's decimals and grouping mid-count", () => {
    const money = parseCountable(formatMoney(-2525))!;
    expect(countFrame(money, 1000.5)).toBe("−£1,000.50");
    expect(countFrame(parseCountable("8.5")!, 4.25)).toBe("4.3");
  });

  it("does not add thousands separators the page does not show", () => {
    expect(countFrame(parseCountable("1234")!, 1234)).toBe("1234");
  });

  it("ends exactly on the target", () => {
    const money = parseCountable(formatMoney(75, { signed: true }))!;
    expect(countFrame(money, 75)).toBe("+£75.00");
  });
});

describe("easeOutCubic", () => {
  it("runs from 0 to 1 and eases out (front-loaded)", () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
    expect(easeOutCubic(-1)).toBe(0);
    expect(easeOutCubic(2)).toBe(1);
  });

  it("uses a short, shared duration", () => {
    expect(COUNT_UP_MS).toBeGreaterThanOrEqual(600);
    expect(COUNT_UP_MS).toBeLessThanOrEqual(900);
  });
});

describe("canCountUp", () => {
  const viewportHeight = 800;

  it("counts anything mounted in the browser, on screen or not", () => {
    expect(canCountUp({ mountedInBrowser: true, top: 100, viewportHeight })).toBe(true);
    expect(canCountUp({ mountedInBrowser: true, top: 1200, viewportHeight })).toBe(true);
  });

  it("leaves a server-rendered number alone once it has been on screen", () => {
    expect(canCountUp({ mountedInBrowser: false, top: 100, viewportHeight })).toBe(false);
    // Already scrolled past.
    expect(canCountUp({ mountedInBrowser: false, top: -300, viewportHeight })).toBe(false);
  });

  it("counts a server-rendered number that is still below the fold", () => {
    expect(canCountUp({ mountedInBrowser: false, top: 800, viewportHeight })).toBe(true);
  });
});
