import { describe, expect, it } from "vitest";
import {
  paymentReminderBody,
  paymentReminderRef,
  escapeLike,
  paymentReminderRefLike,
  paymentReminderUrl,
  selectPaymentReminderRecipients,
} from "./payment-reminder";
import type { HistoricalGame, HistoricalPlayer } from "./historical-games";
import { ADMIN_PLAYER } from "./local-store";

const P = (name: string, buyIn: number, cashOut: number, food = 0): HistoricalPlayer => ({
  name,
  buyIn,
  cashOut,
  food,
});
const game: HistoricalGame = {
  id: "2026-12-05",
  date: "5 Dec 2026",
  duration: "3h 00m",
  blinds: "£0.10 / £0.20",
  totalPot: 0,
  location: "Test",
  players: [
    P(ADMIN_PLAYER, 25, 10), // host lost: never reminded
    P("Ann", 25, 60), // winner
    P("Bob", 25, 10), // lost
    P("Cat", 25, 0), // lost
    P("Dan", 25, 5), // lost
    P("Eve", 25, 5), // lost, no account
  ],
};

const base = {
  game,
  settledKeys: new Set<string>(),
  pendingClaimKeys: new Set<string>(),
  userIdsByName: new Map<string, string[]>([
    [ADMIN_PLAYER.toLowerCase(), ["u-host"]],
    ["ann", ["u-ann"]],
    ["bob", ["u-bob"]],
    ["cat", ["u-cat"]],
    ["dan", ["u-dan"]],
    ["eve", []],
  ]),
  reachableUserIds: new Set(["u-host", "u-ann", "u-bob", "u-cat", "u-dan"]),
};

describe("selectPaymentReminderRecipients", () => {
  it("picks the losers, not the winners or the host", () => {
    const r = selectPaymentReminderRecipients(base);
    expect(r.unpaidNames).toEqual(["Bob", "Cat", "Dan", "Eve"]);
    expect(r.recipientUserIds.sort()).toEqual(["u-bob", "u-cat", "u-dan"]);
    expect(r.recipientUserIds).not.toContain("u-ann");
    expect(r.recipientUserIds).not.toContain("u-host");
  });

  it("excludes players already marked settled", () => {
    const r = selectPaymentReminderRecipients({ ...base, settledKeys: new Set(["bob"]) });
    expect(r.unpaidNames).toEqual(["Cat", "Dan", "Eve"]);
    expect(r.recipientUserIds).not.toContain("u-bob");
  });

  it("excludes players with a pending I've-paid claim", () => {
    const r = selectPaymentReminderRecipients({ ...base, pendingClaimKeys: new Set(["cat"]) });
    expect(r.unpaidNames).toEqual(["Bob", "Dan", "Eve"]);
    expect(r.recipientUserIds).not.toContain("u-cat");
    expect(r.notReachable).not.toContain("Cat");
  });

  it("never includes the host, even when they lost and have an account", () => {
    const r = selectPaymentReminderRecipients(base);
    expect(r.unpaidNames).not.toContain(ADMIN_PLAYER);
    expect(r.notReachable).not.toContain(ADMIN_PLAYER);
  });

  it("lists a loser with no account in notReachable", () => {
    const r = selectPaymentReminderRecipients(base);
    expect(r.notReachable).toEqual(["Eve"]);
  });

  it("lists a loser whose account has no push subscription in notReachable", () => {
    const r = selectPaymentReminderRecipients({
      ...base,
      reachableUserIds: new Set(["u-bob", "u-cat"]),
    });
    expect(r.notReachable).toEqual(["Dan", "Eve"]);
    expect(r.recipientUserIds.sort()).toEqual(["u-bob", "u-cat"]);
  });

  it("keeps only the reachable account when a name has two", () => {
    const userIdsByName = new Map(base.userIdsByName);
    userIdsByName.set("bob", ["u-bob", "u-bob-old"]);
    const r = selectPaymentReminderRecipients({ ...base, userIdsByName });
    expect(r.recipientUserIds).toContain("u-bob");
    expect(r.recipientUserIds).not.toContain("u-bob-old");
    expect(r.notReachable).not.toContain("Bob");
  });

  it("counts food as owed, so a poker winner who ate more than they won is unpaid", () => {
    const g: HistoricalGame = {
      ...game,
      players: [P(ADMIN_PLAYER, 25, 25), P("Ann", 25, 30, 8)],
    };
    const r = selectPaymentReminderRecipients({ ...base, game: g });
    expect(r.unpaidNames).toEqual(["Ann"]);
  });

  it("returns nothing when everyone has settled", () => {
    const r = selectPaymentReminderRecipients({
      ...base,
      settledKeys: new Set(["bob", "cat", "dan", "eve"]),
    });
    expect(r).toEqual({ unpaidNames: [], notReachable: [], recipientUserIds: [] });
  });
});

describe("copy and refs", () => {
  it("builds the push body and link", () => {
    expect(paymentReminderBody("Sat 5 Dec")).toBe("You lost on Sat 5 Dec — tap to mark it paid in the app.");
    expect(paymentReminderUrl("2026-12-05")).toBe("/games/history/2026-12-05?tab=payments");
  });

  it("buckets refs per game per 12 hours", () => {
    const a = paymentReminderRef("g1", new Date("2026-12-05T01:00:00Z"));
    const b = paymentReminderRef("g1", new Date("2026-12-05T11:00:00Z"));
    const c = paymentReminderRef("g1", new Date("2026-12-05T13:00:00Z"));
    expect(a).toBe(b);
    expect(a).not.toBe(c);
    expect(a.startsWith("g1:")).toBe(true);
    const pattern = paymentReminderRefLike("g1");
    expect(pattern).toBe("g1:%");
    expect(a.startsWith(pattern.slice(0, -1))).toBe(true);
  });

  it("escapes LIKE wildcards in the game id", () => {
    expect(escapeLike("a%b_c\\d")).toBe("a\\%b\\_c\\\\d");
    expect(paymentReminderRefLike("g_1%")).toBe("g\\_1\\%:%");
  });

  it("matches stamped force refs too, via LIKE semantics", () => {
    // Emulate Postgres LIKE with backslash escape.
    const like = (value: string, pattern: string) =>
      new RegExp(
        "^" +
          pattern.replace(/\\(.)|(.)/g, (_m, esc: string | undefined, ch: string | undefined) =>
            esc !== undefined
              ? esc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
              : ch === "%"
                ? ".*"
                : ch === "_"
                  ? "."
                  : ch!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
          ) +
          "$",
      ).test(value);
    const now = new Date("2026-12-05T10:00:00Z");
    const bucket = paymentReminderRef("g_1", now);
    const pattern = paymentReminderRefLike("g_1");
    expect(like(bucket, pattern)).toBe(true);
    expect(like(`${bucket}:${now.getTime()}`, pattern)).toBe(true);
    expect(like(paymentReminderRef("gX1", now), pattern)).toBe(false);
  });
});
