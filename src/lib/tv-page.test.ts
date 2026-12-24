import { describe, expect, it } from "vitest";
import { GET } from "@/app/tv/route";
import { tvPage } from "./tv-page";
import { TV_VERSION } from "./tv-version";

describe("the TV's page", () => {
  it("is sent as it is, and never kept, so a TV that reloads gets the newest", async () => {
    const page = GET();
    expect(page.headers.get("cache-control")).toBe("no-store");
    expect(page.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(await page.text()).toBe(tvPage(TV_VERSION));
  });
  it("asks for every file at this version, in the order they need each other", () => {
    expect([...tvPage("2.12.197").matchAll(/<script src="([^"]+)"/g)].map((m) => m[1])).toEqual([
      "/tv-art/draw.js?v=2.12.197",
      "/tv-art/changes.js?v=2.12.197",
      "/tv-art/moments.js?v=2.12.197",
      "/tv-art/tv.js?v=2.12.197",
    ]);
  });
  it("tells the script which version it is, so that it knows when there's a new one", () => {
    expect(tvPage("2.12.197")).toContain('<body data-v="2.12.197">');
  });
  it("can't be broken by an odd version", () => {
    expect(tvPage('1"><b>')).not.toContain("<b>");
  });
  it("stays out of search engines", () => {
    expect(tvPage("1")).toContain('<meta name="robots" content="noindex,nofollow">');
  });
});
