import { describe, expect, it } from "vitest";
import { isOwnLiveTable, labelForPath, visit } from "./nav-history";

describe("isOwnLiveTable", () => {
  it("spots the table and the watch screen of the game whose results are open", () => {
    expect(isOwnLiveTable("/games/ab12", "/games/history/ab12")).toBe(true);
    expect(isOwnLiveTable("/games/ab12?buyin=25&venue=Home", "/games/history/ab12")).toBe(true);
    expect(isOwnLiveTable("/games/ab12/watch", "/games/history/ab12?from=table")).toBe(true);
  });

  it("leaves every other way in alone", () => {
    expect(isOwnLiveTable("/games", "/games/history/ab12")).toBe(false);
    expect(isOwnLiveTable("/games/other", "/games/history/ab12")).toBe(false);
    expect(isOwnLiveTable("/games/history/ab12", "/games/history/ab13")).toBe(false);
    // Popping out to another page mid-game must still offer the way back.
    expect(isOwnLiveTable("/games/ab12", "/how-it-works")).toBe(false);
    expect(isOwnLiveTable("/games/ab12", "/games")).toBe(false);
  });
});

describe("labelForPath", () => {
  it("uses each page's one name", () => {
    expect(labelForPath("/")).toBe("Home");
    expect(labelForPath("/games/poll")).toBe("Polls");
    expect(labelForPath("/players")).toBe("Players");
    expect(labelForPath("/games/ab12/watch")).toBe("Live table");
    expect(labelForPath("/games/history/ab12")).toBe("Game");
    expect(labelForPath("/recap/2026/story")).toBe("2026 Story");
  });
});

describe("visit", () => {
  it("adds a new page", () => {
    expect(visit(["/", "/leaderboards"], "/profile/kai")).toEqual(["/", "/leaderboards", "/profile/kai"]);
  });

  it("steps back instead of adding, and keeps the latest filters", () => {
    expect(visit(["/", "/stats?year=2025", "/profile/kai"], "/stats?year=2026")).toEqual(["/", "/stats?year=2026"]);
  });

  it("doesn't count a refresh or a filter as a new page", () => {
    expect(visit(["/", "/stats"], "/stats?year=2026")).toEqual(["/", "/stats?year=2026"]);
    expect(visit([], "/")).toEqual(["/"]);
  });
});
