import { describe, expect, it } from "vitest";
import { escapeIlike } from "./sql-escape";

describe("escapeIlike", () => {
  it("escapes underscores", () => {
    expect(escapeIlike("Jo_Jo")).toBe("Jo\\_Jo");
  });

  it("escapes percent signs", () => {
    expect(escapeIlike("100%Pro")).toBe("100\\%Pro");
  });

  it("escapes backslashes", () => {
    expect(escapeIlike("a\\b")).toBe("a\\\\b");
  });

  it("leaves a plain name unchanged", () => {
    expect(escapeIlike("Toby")).toBe("Toby");
  });
});
