import { describe, it, expect } from "vitest";
import { shrunkSize } from "./shrink-avatar";

describe("shrunkSize", () => {
  it("leaves small pictures alone", () => {
    expect(shrunkSize(200, 300)).toBeNull();
    expect(shrunkSize(256, 256)).toBeNull();
  });
  it("scales the shorter side to 256", () => {
    expect(shrunkSize(1024, 1024)).toEqual({ width: 256, height: 256 });
    expect(shrunkSize(4000, 3000)).toEqual({ width: 341, height: 256 });
  });
  it("caps the longer side", () => {
    expect(shrunkSize(10000, 1000)).toEqual({ width: 1024, height: 102 });
  });
  it("ignores bad sizes", () => {
    expect(shrunkSize(0, 100)).toBeNull();
  });
});
