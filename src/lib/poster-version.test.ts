import { describe, it, expect } from "vitest";
import { posterVersion } from "./poster-version";

describe("posterVersion", () => {
  it("is stable for the same content", () => {
    expect(posterVersion("a:10|b:-10")).toBe(posterVersion("a:10|b:-10"));
  });
  it("changes when the content changes", () => {
    expect(posterVersion("a:10|b:-10")).not.toBe(posterVersion("a:20|b:-20"));
  });
  it("handles empty content", () => {
    expect(posterVersion("")).toMatch(/^[0-9a-z]+$/);
  });
});
