import { describe, expect, it } from "vitest";
import { seasonRoom } from "./season-room";

const on = (date: string) => seasonRoom(new Date(`${date}T12:00:00Z`));

describe("the basement on Home", () => {
  it("is dressed for Christmas until New Year takes over", () => {
    expect(on("2026-11-30")).toBe("room-plain");
    expect(on("2026-12-01")).toBe("room-xmas");
    expect(on("2026-12-29")).toBe("room-xmas");
    expect(on("2026-12-30")).toBe("room-newyear");
    expect(on("2027-01-01")).toBe("room-newyear");
    expect(on("2027-01-02")).toBe("room-plain");
  });
  it("has pumpkins for the last week of October, and sun all summer", () => {
    expect(on("2027-10-23")).toBe("room-plain");
    expect(on("2027-10-24")).toBe("room-spooky");
    expect(on("2027-10-31")).toBe("room-spooky");
    expect(on("2027-11-01")).toBe("room-plain");
    expect(on("2027-05-31")).toBe("room-plain");
    expect(on("2027-06-01")).toBe("room-summer");
    expect(on("2027-08-31")).toBe("room-summer");
    expect(on("2027-09-01")).toBe("room-plain");
  });
});
