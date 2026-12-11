import { describe, it, expect } from "vitest";
import { bearerMatches } from "./cron-auth";

describe("bearerMatches", () => {
  it("accepts the exact bearer secret", () => {
    expect(bearerMatches("Bearer s3cret", "s3cret")).toBe(true);
    expect(bearerMatches("bearer s3cret", "s3cret")).toBe(true);
  });
  it("rejects wrong, short, long, missing or malformed values", () => {
    expect(bearerMatches("Bearer s3cre", "s3cret")).toBe(false);
    expect(bearerMatches("Bearer s3crett", "s3cret")).toBe(false);
    expect(bearerMatches("Bearer nope!!", "s3cret")).toBe(false);
    expect(bearerMatches("s3cret", "s3cret")).toBe(false);
    expect(bearerMatches(null, "s3cret")).toBe(false);
    expect(bearerMatches("", "s3cret")).toBe(false);
    expect(bearerMatches("Bearer s3cret", "")).toBe(false);
  });
});
