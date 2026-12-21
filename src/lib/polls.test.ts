import { describe, it, expect } from "vitest";
import { overlayPendingVotes, type Rsvp } from "./polls";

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
