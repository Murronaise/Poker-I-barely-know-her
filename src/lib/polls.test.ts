import { describe, it, expect } from "vitest";
import { currentOrNextBoundaryPair, nextMonthlyBoundaryPair, overlayPendingVotes, type Rsvp } from "./polls";

// December 2026: Fridays are 4, 11, 18, 25. First Friday of Jan 2027 is the 1st.
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

describe("currentOrNextBoundaryPair", () => {
  it("nextMonthlyBoundaryPair alone skips the current weekend on the last Friday", () => {
    const p = nextMonthlyBoundaryPair(new Date(2026, 11, 25));
    expect(iso(p.lastFriday)).toBe("2027-01-29");
  });

  it.each([
    ["Fri", new Date(2026, 11, 25)],
    ["Sat", new Date(2026, 11, 26)],
    ["Sun", new Date(2026, 11, 27)],
    ["Mon before", new Date(2026, 11, 21)],
    ["Thu before", new Date(2026, 11, 24)],
  ])("keeps the current last weekend on %s", (_label, today) => {
    const p = currentOrNextBoundaryPair(today);
    expect(iso(p.lastFriday)).toBe("2026-12-25");
    expect(iso(p.firstFridayNext)).toBe("2027-01-01");
  });

  it("moves on once the last weekend is over", () => {
    const p = currentOrNextBoundaryPair(new Date(2026, 11, 28));
    expect(iso(p.lastFriday)).toBe("2027-01-29");
  });

  it("handles a last weekend that spills into the next month (Sun the 1st)", () => {
    // Fri 30 Oct 2026 is the last Friday of October; Sun 1 Nov is still that weekend.
    const p = currentOrNextBoundaryPair(new Date(2026, 10, 1));
    expect(iso(p.lastFriday)).toBe("2026-10-30");
    expect(iso(p.firstFridayNext)).toBe("2026-11-06");
  });
});

describe("overlayPendingVotes", () => {
  const r = (id: string, opt: string, user: string, response: Rsvp["response"] = "yes"): Rsvp => ({
    id, poll_id: "p", poll_option_id: opt, user_id: user, response, created_at: "", updated_at: "",
  });

  it("returns the fetched rows when nothing is pending", () => {
    const fetched = [r("1", "a", "me")];
    expect(overlayPendingVotes(fetched, new Map())).toEqual(fetched);
  });

  it("re-applies a pending vote the fetch missed and keeps other people's rows", () => {
    const pending = new Map([["a", { userId: "me", rsvp: r("temp-1", "a", "me") }]]);
    const out = overlayPendingVotes([r("2", "a", "bob")], pending);
    expect(out.map((x) => x.id).sort()).toEqual(["2", "temp-1"]);
  });

  it("drops my row for an option I just toggled off", () => {
    const pending = new Map([["a", { userId: "me", rsvp: null }]]);
    const out = overlayPendingVotes([r("1", "a", "me"), r("2", "b", "me")], pending);
    expect(out.map((x) => x.id)).toEqual(["2"]);
  });
});
