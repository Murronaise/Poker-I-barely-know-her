import { describe, expect, it } from "vitest";
import { TAGLINE_MAX, checkTagline, taglineMapFromRows } from "./player-tagline";

describe("checkTagline", () => {
  it("keeps a normal line", () => {
    expect(checkTagline("Always bluffs on a Tuesday")).toEqual({
      ok: true,
      value: "Always bluffs on a Tuesday",
    });
  });

  it("trims and collapses whitespace and line breaks", () => {
    expect(checkTagline("  hello \n\t  there  ")).toEqual({ ok: true, value: "hello there" });
  });

  it("treats empty or blank as no tagline (clears it)", () => {
    expect(checkTagline("")).toEqual({ ok: true, value: null });
    expect(checkTagline("   ")).toEqual({ ok: true, value: null });
    expect(checkTagline(null)).toEqual({ ok: true, value: null });
    expect(checkTagline(undefined)).toEqual({ ok: true, value: null });
  });

  it("accepts exactly the maximum length", () => {
    const text = "a".repeat(TAGLINE_MAX);
    expect(checkTagline(text)).toEqual({ ok: true, value: text });
  });

  it("rejects one character over the maximum, without cutting it", () => {
    const result = checkTagline("a".repeat(TAGLINE_MAX + 1));
    expect(result.ok).toBe(false);
  });

  it("counts characters the way the database does (emoji is one)", () => {
    const text = "🃏".repeat(TAGLINE_MAX);
    expect(checkTagline(text)).toEqual({ ok: true, value: text });
    expect(checkTagline("🃏".repeat(TAGLINE_MAX + 1)).ok).toBe(false);
  });

  it("rejects non-text values", () => {
    expect(checkTagline(42).ok).toBe(false);
    expect(checkTagline({ text: "hi" }).ok).toBe(false);
  });

  it("rejects control characters left after tidying", () => {
    expect(checkTagline("bad\u0007bell").ok).toBe(false);
  });
});

describe("taglineMapFromRows", () => {
  it("keeps only players with a non-empty tagline", () => {
    expect(
      taglineMapFromRows([
        { name: "Toby", tagline: "Pot odds? Never heard of them" },
        { name: "Jake", tagline: null },
        { name: "Sam", tagline: "   " },
      ]),
    ).toEqual({ Toby: "Pot odds? Never heard of them" });
  });

  it("returns an empty map when there are no rows", () => {
    expect(taglineMapFromRows([])).toEqual({});
  });
});
