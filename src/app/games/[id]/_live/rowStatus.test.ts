import { describe, expect, it } from "vitest";
import { nextPlaying, rowStatus, undoCashOutLabel } from "./rowStatus";

// BUG7: typing into Cash Out used to settle (and visually "bust") the player on
// the very first keystroke, because any non-null cash-out counted as finished.
describe("rowStatus", () => {
  it("keeps a player playing while their cash-out is still being typed", () => {
    // Host has typed "5" on the way to "50": the box is still focused.
    expect(rowStatus({ cashOut: 5 }, true)).toBe("playing");
    expect(rowStatus({ cashOut: 50 }, true)).toBe("playing");
  });

  it("does not treat a typed non-zero cash-out as a bust once it is committed", () => {
    expect(rowStatus({ cashOut: 50 }, false)).toBe("cashed-out");
    expect(rowStatus({ cashOut: 0.5 }, false)).toBe("cashed-out");
    expect(rowStatus({ cashOut: 50 }, false)).not.toBe("busted");
  });

  it("only a committed £0 cash-out is a bust", () => {
    expect(rowStatus({ cashOut: 0 }, false)).toBe("busted");
  });

  it("an empty cash-out is still playing", () => {
    expect(rowStatus({ cashOut: null }, false)).toBe("playing");
    expect(rowStatus({ cashOut: null }, true)).toBe("playing");
  });
});

describe("nextPlaying", () => {
  const table = [
    { name: "Ann", cashOut: null },
    { name: "Bob", cashOut: 0 },
    { name: "Cat", cashOut: null },
    { name: "Dan", cashOut: 40 },
  ];
  it("skips anyone who's out", () => {
    expect(nextPlaying(table, "Ann")).toBe("Cat");
  });
  it("stops at the end rather than going round again", () => {
    expect(nextPlaying(table, "Cat")).toBeNull();
    expect(nextPlaying(table, "Dan")).toBeNull();
  });
});

describe("undoCashOutLabel", () => {
  it("calls undoing a £0 cash-out a bust undo", () => {
    expect(undoCashOutLabel("Ann", 0)).toBe("Ann bust undone");
  });
  it("does not call undoing a normal cash-out a bust", () => {
    expect(undoCashOutLabel("Ann", 50)).toBe("Ann cash-out undone");
  });
});
