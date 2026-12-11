import { describe, it, expect } from "vitest";
import { selectGameDayGroups, selectWeekendReminderRecipients } from "./reminder-recipients";

const r = (user_id: string, poll_option_id: string, response: string) => ({
  user_id,
  poll_option_id,
  response,
});

describe("selectWeekendReminderRecipients", () => {
  const reachable = ["a", "b", "c", "d", "e"];
  const optionIds = ["fri", "sat"];

  it("skips people who are in on any night", () => {
    const out = selectWeekendReminderRecipients({
      reachableUserIds: reachable,
      optionIds,
      rsvps: [r("a", "fri", "yes"), r("b", "sat", "yes")],
    });
    expect(out.recipients).toEqual(["c", "d", "e"]);
    expect(out.inCount).toBe(2);
  });

  it("skips people who said no to every night", () => {
    const out = selectWeekendReminderRecipients({
      reachableUserIds: reachable,
      optionIds,
      rsvps: [r("c", "fri", "no"), r("c", "sat", "no")],
    });
    expect(out.recipients).toEqual(["a", "b", "d", "e"]);
  });

  it("still nudges someone who said no to only some nights, or maybe", () => {
    const out = selectWeekendReminderRecipients({
      reachableUserIds: reachable,
      optionIds,
      rsvps: [r("c", "fri", "no"), r("d", "fri", "no"), r("d", "sat", "maybe")],
    });
    expect(out.recipients).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("yes on one night and no on the other counts as in", () => {
    const out = selectWeekendReminderRecipients({
      reachableUserIds: ["a"],
      optionIds,
      rsvps: [r("a", "fri", "no"), r("a", "sat", "yes")],
    });
    expect(out.recipients).toEqual([]);
  });

  it("a weekend with a single night: no to it is no to everything", () => {
    const out = selectWeekendReminderRecipients({
      reachableUserIds: ["a", "b"],
      optionIds: ["sat"],
      rsvps: [r("a", "sat", "no")],
    });
    expect(out.recipients).toEqual(["b"]);
  });
});

describe("selectGameDayGroups", () => {
  const reachable = ["a", "b", "c", "d", "e"];

  it("splits yes, maybe and unanswered; leaves no alone", () => {
    const out = selectGameDayGroups({
      reachableUserIds: reachable,
      rsvps: [r("a", "o", "yes"), r("b", "o", "maybe"), r("c", "o", "no")],
    });
    expect(out.in).toEqual(["a"]);
    expect(out.maybe).toEqual(["b"]);
    expect(out.unanswered).toEqual(["d", "e"]);
    expect(out.inCount).toBe(1);
  });

  it("yes beats maybe beats no across several options", () => {
    const out = selectGameDayGroups({
      reachableUserIds: ["a", "b"],
      rsvps: [r("a", "o1", "maybe"), r("a", "o2", "yes"), r("b", "o1", "no"), r("b", "o2", "maybe")],
    });
    expect(out.in).toEqual(["a"]);
    expect(out.maybe).toEqual(["b"]);
  });

  it("counts yes voters even without a phone", () => {
    const out = selectGameDayGroups({
      reachableUserIds: ["a"],
      rsvps: [r("x", "o", "yes"), r("y", "o", "yes")],
    });
    expect(out.inCount).toBe(2);
    expect(out.in).toEqual([]);
  });
});
