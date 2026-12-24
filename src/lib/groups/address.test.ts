import { describe, expect, it } from "vitest";
import { codeIn, inGroup, withoutGroup } from "./address";

const C = "hilltop-code";

describe("a group's addresses", () => {
  it.each([["/g/hilltop-code/stats", C, "/stats"], ["/g/hilltop-code", C, "/"], ["/g/hilltop-code?a=1", C, "/?a=1"], ["/g/hilltop-code/games/history/x?tab=payments#top", C, "/games/history/x?tab=payments#top"],
    ["/stats", null, "/stats"], ["/", null, "/"], ["/games", null, "/games"], ["/g/short/stats", null, "/g/short/stats"], ["/g/bad%2Fcode/stats", null, "/g/bad%2Fcode/stats"], ["/g/", null, "/g/"]])("reads %s", (path, code, plain) => {
    expect([codeIn(path), withoutGroup(path)]).toEqual([code, plain]);
  });
  it.each([["/stats", "/g/hilltop-code/stats"], ["/", "/g/hilltop-code"], ["/?tab=x", "/g/hilltop-code?tab=x"], ["/#next", "/g/hilltop-code#next"], ["/api/rsvp", "/g/hilltop-code/api/rsvp"], ["/profile/Kai?x=1", "/g/hilltop-code/profile/Kai?x=1"],
    ["/account#balance", "/g/hilltop-code/account#balance"], ["/admin/starters", "/admin/starters"], ["/tv/7h2c9sJdQs", "/g/hilltop-code/tv/7h2c9sJdQs"], ["/tv", "/tv"], ["/login?next=/admin", "/login?next=/admin"], ["/statsy", "/statsy"], ["https://x.test/stats", "https://x.test/stats"], ["//x.test/stats", "//x.test/stats"], ["#top", "#top"], ["?a=1", "?a=1"], ["/g/other-code/stats", "/g/other-code/stats"]])("sends %s to %s", (href, to) => {
    expect(inGroup(C, href)).toBe(to);
    expect(inGroup(null, href)).toBe(href);
  });
});
