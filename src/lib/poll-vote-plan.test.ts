import { describe, it, expect } from "vitest";
import { planVoteChange } from "./polls";
import type { Rsvp, RsvpResponse } from "./polls";

const row = (id: string, response: RsvpResponse, option = "opt1", user = "me"): Rsvp => ({
  id, poll_id: "p", poll_option_id: option, user_id: user, response, created_at: "", updated_at: "",
});

describe("planVoteChange: normal taps", () => {
  it("first tap inserts", () => {
    expect(planVoteChange([], "me", "opt1", { kind: "tap", response: "yes" })).toMatchObject({
      action: "insert", next: "yes", previous: null,
    });
  });
  it("tapping the same vote clears it", () => {
    expect(planVoteChange([row("r1", "yes")], "me", "opt1", { kind: "tap", response: "yes" })).toMatchObject({
      action: "delete", rowId: "r1", next: null, previous: "yes",
    });
  });
  it("tapping another answer switches it", () => {
    expect(planVoteChange([row("r1", "yes")], "me", "opt1", { kind: "tap", response: "maybe" })).toMatchObject({
      action: "update", rowId: "r1", next: "maybe", previous: "yes",
    });
  });
});

// BUG11: Undo used to re-run the original tap against the vote list as it was when the
// toast appeared. These pin down what Undo must do against the list as it is NOW.
describe("planVoteChange: an answer a host added", () => {
  const added = [{ ...row("r1", "yes"), added_by: "toby" }];
  it("becomes mine if I give the same one, instead of being cleared", () => {
    expect(planVoteChange(added, "me", "opt1", { kind: "tap", response: "yes" })).toMatchObject({ action: "update", rowId: "r1", next: "yes", previous: "yes" });
    expect(planVoteChange(added, "me", "opt1", { kind: "set", response: "yes" }).action).toBe("update");
  });
  it("switches like any other", () => {
    expect(planVoteChange(added, "me", "opt1", { kind: "tap", response: "no" })).toMatchObject({ action: "update", next: "no", previous: "yes" });
  });
});

describe("planVoteChange: undo (set the vote back to what it was)", () => {
  it("undoing a first vote deletes the row that vote created", () => {
    const afterFirstVote = [row("saved-1", "yes")];
    expect(planVoteChange(afterFirstVote, "me", "opt1", { kind: "set", response: null })).toMatchObject({
      action: "delete", rowId: "saved-1", next: null,
    });
  });
  it("undoing a switch puts the old answer back with an update, not a delete", () => {
    const afterSwitch = [row("r1", "maybe")];
    expect(planVoteChange(afterSwitch, "me", "opt1", { kind: "set", response: "yes" })).toMatchObject({
      action: "update", rowId: "r1", next: "yes",
    });
  });
  it("undoing a clear re-inserts the old vote", () => {
    expect(planVoteChange([], "me", "opt1", { kind: "set", response: "no" })).toMatchObject({
      action: "insert", next: "no",
    });
  });
  it("does nothing when the vote is already what undo wants", () => {
    expect(planVoteChange([row("r1", "yes")], "me", "opt1", { kind: "set", response: "yes" }).action).toBe("none");
    expect(planVoteChange([], "me", "opt1", { kind: "set", response: null }).action).toBe("none");
  });
  it("only looks at my vote on that option", () => {
    const list = [row("x", "yes", "opt1", "bob"), row("y", "no", "opt2", "me")];
    expect(planVoteChange(list, "me", "opt1", { kind: "tap", response: "yes" }).action).toBe("insert");
  });
});
