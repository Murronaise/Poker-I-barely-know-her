import { describe, expect, it } from "vitest";
import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it("accepts a valid relative path with query", () => {
    expect(safeNext("/games/history/x?tab=payments")).toBe("/games/history/x?tab=payments");
  });
  it("rejects tabs and other control chars", () => {
    expect(safeNext("/\t/evil.com")).toBe("/");
    expect(safeNext("/a\nb")).toBe("/");
  });
  it("rejects protocol-relative, backslash and absolute URLs", () => {
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("/\\evil.com")).toBe("/");
    expect(safeNext("https://evil.com")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });
  it("never resolves off-origin when percent-encoded tab is used", () => {
    const out = safeNext("/%09/evil.com");
    expect(out.startsWith("/")).toBe(true);
    expect(out.startsWith("//")).toBe(false);
  });
  it("rejects addresses that turn into another site once they're tidied up", () => {
    for (const raw of ["/.//evil.com", "/x/..//evil.com", "/%2e//evil.com", "/././/evil.com/a?b=c"]) {
      expect(safeNext(raw)).toBe("/");
    }
  });
  it("rejects login/signup loops", () => {
    expect(safeNext("/login?next=/")).toBe("/");
  });
});
