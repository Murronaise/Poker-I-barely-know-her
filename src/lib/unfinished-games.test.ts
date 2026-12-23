import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  leftovers: vi.fn(),
  claim: vi.fn(),
  release: vi.fn(),
  alert: vi.fn(),
}));
vi.mock("@/lib/live-games-active", () => ({ fetchLeftoverLiveGames: mocks.leftovers }));
vi.mock("@/lib/push-sends", () => ({ claimPushSend: mocks.claim, releasePushSend: mocks.release }));
vi.mock("@/lib/admin-alert", () => ({ alertAdmins: mocks.alert }));

import { needsEnding, remindUnfinishedGames } from "./unfinished-games";

const now = new Date("2026-12-20T08:00:00Z");
const game = (id: string, updatedAt: string) => ({ id, updatedAt, venue: null });
const sb = {} as never;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.claim.mockResolvedValue({ status: "claimed" });
  mocks.release.mockResolvedValue(null);
  mocks.alert.mockResolvedValue({ sent: 1, errors: [] });
});

it("picks last night's game, not one still going or one from weeks ago", () => {
  const games = [
    game("last-night", "2026-12-20T01:40:00Z"),
    game("still-going", "2026-12-20T07:30:00Z"),
    game("weeks-ago", "2026-12-01T01:00:00Z"),
  ];
  expect(needsEnding(games, now).map((g) => g.id)).toEqual(["last-night"]);
});

describe("remindUnfinishedGames", () => {
  it("does nothing when every game's been ended", async () => {
    mocks.leftovers.mockResolvedValue([]);
    expect((await remindUnfinishedGames(sb, now)).skipped).toBe(true);
    expect(mocks.alert).not.toHaveBeenCalled();
  });

  it("sends the hosts straight to the game", async () => {
    mocks.leftovers.mockResolvedValue([game("abc", "2026-12-20T01:40:00Z")]);
    const out = await remindUnfinishedGames(sb, now);
    expect(out).toMatchObject({ games: ["abc"], sent: 1, errors: [] });
    expect(mocks.alert.mock.calls[0][2]).toBe("/games/abc");
  });

  it("only says it once", async () => {
    mocks.leftovers.mockResolvedValue([game("abc", "2026-12-20T01:40:00Z")]);
    mocks.claim.mockResolvedValue({ status: "duplicate" });
    await remindUnfinishedGames(sb, now);
    expect(mocks.alert).not.toHaveBeenCalled();
  });

  it("can try again if nothing got through", async () => {
    mocks.leftovers.mockResolvedValue([game("abc", "2026-12-20T01:40:00Z")]);
    mocks.alert.mockResolvedValue({ sent: 0, errors: ["push service down"] });
    await remindUnfinishedGames(sb, now);
    expect(mocks.release).toHaveBeenCalledWith(sb, "unfinished-game", "abc");
  });
});
