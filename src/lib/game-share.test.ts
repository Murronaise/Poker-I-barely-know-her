import { describe, it, expect } from "vitest";
import { buildResultsCaption, gamePaymentsLoginHref, gamePaymentsPath } from "./game-share";

describe("buildResultsCaption", () => {
  it("is two short lines ending in the Payments-tab link", () => {
    expect(buildResultsCaption("https://x.test", "h718u9q")).toBe(
      ["🏆 Results are in — losers, mark it paid in the app", "👉 https://x.test/games/history/h718u9q?tab=payments"].join("\n"),
    );
  });
  it("copes with a trailing slash and odd ids", () => {
    expect(buildResultsCaption("https://x.test/", "2026-05-01")).toContain("👉 https://x.test/games/history/2026-05-01?tab=payments");
    expect(gamePaymentsPath("a b")).toBe("/games/history/a%20b?tab=payments");
  });
});

describe("gamePaymentsLoginHref", () => {
  it("sends the visitor back to the Payments tab after signing in", () => {
    expect(gamePaymentsLoginHref("h718u9q")).toBe("/login?next=%2Fgames%2Fhistory%2Fh718u9q%3Ftab%3Dpayments");
  });
});
