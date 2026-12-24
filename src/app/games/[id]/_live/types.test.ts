import { describe, expect, it } from "vitest";
import { calculateSessionDuration } from "./types";

describe("how long the night was", () => {
  const start = "2026-12-24T19:30:00.000Z";
  const at = (iso: string) => Date.parse(iso);

  it("runs from the first deal to when the game was ended, not when it got saved", () => {
    expect(calculateSessionDuration([{ type: "start", ts: start }], at("2026-12-24T23:45:00.000Z"))).toBe(255);
  });

  it("is never nothing", () => {
    expect(calculateSessionDuration([{ type: "start", ts: start }], at(start))).toBe(1);
    expect(calculateSessionDuration([], at(start))).toBe(1);
  });
});
