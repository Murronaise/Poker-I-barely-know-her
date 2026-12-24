import { describe, it, expect } from "vitest";
import {
  buildWhatsAppReminder,
  collectVoters,
  pollPreviewVersion,
  splitByVoted,
  VOTE_REMINDER_TITLE,
  voteReminderPushBody,
} from "./poll-reminder";

describe("buildWhatsAppReminder", () => {
  const now = new Date("2026-12-10T14:32:09Z");
  const url = "https://x.test/games/poll";

  it("is a two-line caption with a versioned link", () => {
    expect(buildWhatsAppReminder(url, now)).toBe(
      ["🃏 Get your votes in", "👉 https://x.test/games/poll?v=20261210-1432"].join("\n"),
    );
  });
  it("adds a per-minute v param so each reminder gets a fresh preview", () => {
    const a = buildWhatsAppReminder(url, new Date("2026-12-10T14:32:00Z"));
    const b = buildWhatsAppReminder(url, new Date("2026-12-10T14:33:00Z"));
    expect(a).toContain("?v=20261210-1432");
    expect(b).toContain("?v=20261210-1433");
    expect(pollPreviewVersion(now)).toBe("20261210-1432");
  });
  it("appends with & when the link already has a query", () => {
    expect(buildWhatsAppReminder("https://x.test/p?a=1", now)).toContain("/p?a=1&v=20261210-1432");
  });
});

describe("push copy", () => {
  it("uses the given threshold", () => {
    expect(voteReminderPushBody(5)).toBe("Tap the dates you can make. 5+ votes = game on.");
    expect(VOTE_REMINDER_TITLE).toBe("🃏 Poker night: get your votes in");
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

  it("counts someone who's said no to every date, but not to only some", () => {
    const voted = collectVoters([r("o1", "a", "no"), r("o2", "a", "no"), r("o1", "b", "no"), r("old", "b", "no")], upcoming);
    expect([...voted]).toEqual(["a"]);
  });

  it("splits reachable users into recipients and skipped", () => {
    const { recipients, skippedVoted } = splitByVoted(["a", "b", "c", "c", "e"], new Set(["a", "b", "z"]));
    expect(recipients).toEqual(["c", "e"]);
    expect(skippedVoted).toBe(2);
  });
});
