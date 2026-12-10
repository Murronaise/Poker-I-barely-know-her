import { describe, it, expect } from "vitest";
import { buildPollReminder, formatReminderDate } from "./poll-reminder";

const opts = [
  { id: "o1", game_date: "2026-01-02" }, // past
  { id: "o2", game_date: "2026-01-08" },
  { id: "o3", game_date: "2026-01-09" },
  { id: "o4", game_date: "2026-01-16" },
  { id: "o5", game_date: "2026-01-23" },
];
const users = { a: "Alice", b: "Bob", c: "Cat", d: "Dan" };
const base = {
  options: opts,
  rsvps: [],
  users,
  confirmedDates: new Set<string>(),
  todayIso: "2026-01-05",
  pollUrl: "https://x.test/games/poll",
};
const y = (opt: string, user: string) => ({ poll_option_id: opt, user_id: user, response: "yes" });

describe("buildPollReminder", () => {
  it("formats dates", () => {
    expect(formatReminderDate("2026-01-09")).toBe("Fri 9 Jan");
  });

  it("orders top 3 by yes votes, excluding past dates", () => {
    const msg = buildPollReminder({
      ...base,
      rsvps: [y("o1", "a"), y("o1", "b"), y("o1", "c"), y("o2", "a"), y("o3", "a"), y("o3", "b"), y("o4", "a"), y("o5", "a")],
    });
    expect(msg).not.toContain("Fri 2 Jan");
    const i3 = msg.indexOf("Fri 9 Jan");
    const i2 = msg.indexOf("Thu 8 Jan");
    expect(i3).toBeGreaterThan(-1);
    expect(i3).toBeLessThan(i2);
    expect(msg).not.toContain("Fri 23 Jan"); // 4th place, cut
    expect(msg).toContain("Fri 9 Jan — 2 yes (Alice, Bob)");
  });

  it("hides names above 4 yes and adds confirmed note", () => {
    const five = { ...users, e: "Eve" };
    const msg = buildPollReminder({
      ...base,
      users: five,
      confirmedDates: new Set(["2026-01-09"]),
      rsvps: ["a", "b", "c", "d", "e"].map((u) => y("o3", u)),
    });
    expect(msg).toContain("Fri 9 Jan — 5 yes ✅ confirmed");
    expect(msg).not.toContain("5 yes (");
  });

  it("lists players who have not voted on any upcoming date", () => {
    const msg = buildPollReminder({
      ...base,
      rsvps: [y("o2", "a"), { poll_option_id: "o3", user_id: "b", response: "no" }, y("o1", "c")],
    });
    expect(msg).toContain("Still to vote: Cat, Dan");
  });

  it("skips still-to-vote when everyone voted", () => {
    const msg = buildPollReminder({ ...base, rsvps: ["a", "b", "c", "d"].map((u) => y("o2", u)) });
    expect(msg).not.toContain("Still to vote");
  });

  it("handles no votes at all", () => {
    const msg = buildPollReminder(base);
    expect(msg).toContain("No yes votes yet");
    expect(msg).toContain("Still to vote: Alice, Bob, Cat, Dan");
    expect(msg).toContain("https://x.test/games/poll");
  });
});
