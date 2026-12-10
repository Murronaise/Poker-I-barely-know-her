import { describe, it, expect } from "vitest";
import {
  buildWhatsAppReminder,
  collectVoters,
  splitByVoted,
  voteReminderPushBody,
} from "./poll-reminder";

describe("buildWhatsAppReminder", () => {
  it("is a general nudge with the threshold and link", () => {
    expect(buildWhatsAppReminder("https://x.test/games/poll", 4)).toBe(
      "🃏 Poker night reminder — get your votes in for the next game!\n" +
        "Pick every date you can make. Any date with 4+ votes becomes a game.\n" +
        "👉 https://x.test/games/poll",
    );
  });
  it("uses the given threshold", () => {
    expect(buildWhatsAppReminder("u", 6)).toContain("6+ votes");
    expect(voteReminderPushBody(5)).toContain("5+ votes");
  });
});

describe("collectVoters / splitByVoted", () => {
  const upcoming = new Set(["o1", "o2"]);
  const r = (o: string, u: string, response: string) => ({ poll_option_id: o, user_id: u, response });

  it("counts yes and maybe on upcoming options only", () => {
    const voted = collectVoters(
      [r("o1", "a", "yes"), r("o2", "b", "maybe"), r("o1", "c", "no"), r("old", "d", "yes")],
      upcoming,
    );
    expect([...voted].sort()).toEqual(["a", "b"]);
  });

  it("splits reachable users into recipients and skipped", () => {
    const { recipients, skippedVoted } = splitByVoted(["a", "b", "c", "c", "e"], new Set(["a", "b", "z"]));
    expect(recipients).toEqual(["c", "e"]);
    expect(skippedVoted).toBe(2);
  });
});
