import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("./refresh-shared-data", () => ({
  refreshSharedDataSafely: vi.fn(async () => {}),
}));

import {
  fetchSavedGamesOrThrow,
  isMissingSaveGameRpc,
  playedAtFromEvents,
  resolveEditedPlayedAt,
  saveFinalizedGame,
  updateGameAndPlayers,
  validateGameWrite,
  type SaveFinalizedGameInput,
} from "./games-db";
import { gamesInSeason, parseSeasonId } from "./seasons";
import type { HistoricalGame } from "./historical-games";

type RpcResult = { data: unknown; error: { code?: string; message?: string } | null };

/** A mocked Supabase client that records every call, in order. */
function makeClient(
  rpcResult: RpcResult,
  existingPlayedAt: string | null = null,
  existingChipDiscrepancyPence: number | null = null,
) {
  const calls: string[] = [];
  const rpc = vi.fn(async (name: string, args: unknown) => {
    calls.push(`rpc:${name}`);
    void args;
    return rpcResult;
  });
  const from = vi.fn((table: string) => ({
    upsert: vi.fn(async () => {
      calls.push(`${table}.upsert`);
      return { error: null };
    }),
    delete: vi.fn(() => ({
      eq: vi.fn(async () => {
        calls.push(`${table}.delete`);
        return { error: null };
      }),
    })),
    insert: vi.fn(async () => {
      calls.push(`${table}.insert`);
      return { error: null };
    }),
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        maybeSingle: vi.fn(async () => ({
          data: existingPlayedAt
            ? { played_at: existingPlayedAt, chip_discrepancy_pence: existingChipDiscrepancyPence }
            : null,
        })),
      })),
    })),
  }));
  const client = {
    rpc,
    from,
    auth: { getUser: vi.fn(async () => ({ data: { user: { id: "u1" } } })) },
  } as unknown as SupabaseClient;
  return { client, calls, rpc, from };
}

const OK: RpcResult = { data: "g1", error: null };
const MISSING: RpcResult = {
  data: null,
  error: { code: "PGRST202", message: "Could not find the function public.save_game" },
};

const input = (over: Partial<SaveFinalizedGameInput> = {}): SaveFinalizedGameInput => ({
  id: "g1",
  playedAt: new Date("2026-12-05T20:00:00Z"),
  durationMinutes: 150,
  smallBlind: 0.25,
  bigBlind: 0.5,
  location: "Toby's",
  players: [
    { name: "Toby", buyIn: 25, cashOut: 40, food: 0 },
    { name: "Sam", buyIn: 25, cashOut: 10, food: 3.5 },
  ],
  chipDiscrepancyPence: null,
  ...over,
});

beforeEach(() => vi.clearAllMocks());

describe("saveFinalizedGame: all-or-nothing RPC", () => {
  it("saves with one save_game call and nothing else", async () => {
    const { client, calls, rpc } = makeClient(OK);
    await expect(saveFinalizedGame(client, input())).resolves.toBe("g1");
    expect(calls).toEqual(["rpc:save_game"]);
    const [name, args] = rpc.mock.calls[0] as [string, { p_game: Record<string, unknown>; p_players: unknown[] }];
    expect(name).toBe("save_game");
    expect(args.p_game).toMatchObject({
      id: "g1",
      played_at: "2026-12-05T20:00:00.000Z",
      date_label: "5 Dec 2026",
      duration_label: "2h 30m",
      small_blind: 0.25,
      big_blind: 0.5,
      location: "Toby's",
      chip_discrepancy_pence: null,
    });
    expect(args.p_players).toEqual([
      { player_name: "Toby", buy_in: 25, cash_out: 40, food: 0 },
      { player_name: "Sam", buy_in: 25, cash_out: 10, food: 3.5 },
    ]);
  });

  it("threads a non-null chip discrepancy through to the RPC call", async () => {
    const { client, rpc } = makeClient(OK);
    await saveFinalizedGame(client, input({ chipDiscrepancyPence: -37 }));
    const args = rpc.mock.calls[0][1] as { p_game: { chip_discrepancy_pence: number | null } };
    expect(args.p_game.chip_discrepancy_pence).toBe(-37);
  });

  it("a database error from the function is thrown and nothing else is written", async () => {
    const { client, calls } = makeClient({
      data: null,
      error: { code: "23514", message: "buy-ins must equal cash-outs" },
    });
    await expect(saveFinalizedGame(client, input())).rejects.toMatchObject({ code: "23514" });
    // No delete, no insert: the old players are never touched.
    expect(calls).toEqual(["rpc:save_game"]);
  });

  it("a network failure is thrown, not swallowed or retried the old way", async () => {
    const { client, calls } = makeClient({ data: null, error: { code: "", message: "Failed to fetch" } });
    await expect(saveFinalizedGame(client, input())).rejects.toBeTruthy();
    expect(calls).toEqual(["rpc:save_game"]);
  });

  it("refuses unbalanced money before any network call", async () => {
    const { client, calls } = makeClient(OK);
    await expect(
      saveFinalizedGame(client, input({
        players: [
          { name: "Toby", buyIn: 25, cashOut: 40.01, food: 0 },
          { name: "Sam", buyIn: 25, cashOut: 10, food: 0 },
        ],
      })),
    ).rejects.toThrow(/must equal/);
    expect(calls).toEqual([]);
  });

  it("accepts totals that match to the penny despite float noise", async () => {
    const { client } = makeClient(OK);
    await expect(
      saveFinalizedGame(client, input({
        players: [
          { name: "A", buyIn: 0.1 + 0.2, cashOut: 0.3, food: 0 },
          { name: "B", buyIn: 0.7, cashOut: 0.7000000001, food: 0 },
        ],
      })),
    ).resolves.toBe("g1");
  });
});

describe("saveFinalizedGame: fallback before the migration is applied", () => {
  it.each(["PGRST202", "42883"])("falls back to the old writes on %s", async (code) => {
    const { client, calls } = makeClient({ data: null, error: { code, message: "missing" } });
    await expect(saveFinalizedGame(client, input())).resolves.toBe("g1");
    expect(calls).toEqual([
      "rpc:save_game",
      "games.upsert",
      "game_players.delete",
      "game_players.insert",
    ]);
  });

  it("recognises only the two 'function missing' codes", () => {
    expect(isMissingSaveGameRpc({ code: "PGRST202" })).toBe(true);
    expect(isMissingSaveGameRpc({ code: "42883" })).toBe(true);
    expect(isMissingSaveGameRpc({ code: "42501" })).toBe(false);
    expect(isMissingSaveGameRpc({ code: "23514" })).toBe(false);
    expect(isMissingSaveGameRpc(null)).toBe(false);
  });

  it("the fallback still validates (no empty game)", async () => {
    const { client, calls } = makeClient(MISSING);
    await expect(saveFinalizedGame(client, input({ players: [] }))).rejects.toThrow(/at least one/);
    expect(calls).toEqual([]);
  });
});

describe("validateGameWrite", () => {
  const p = (name: string, buyIn: number, cashOut: number, food = 0) => ({ name, buyIn, cashOut, food });
  it("rejects blank, duplicate (any case) and negative", () => {
    expect(() => validateGameWrite([p(" ", 1, 1)])).toThrow(/name/);
    expect(() => validateGameWrite([p("Sam", 1, 1), p("sam", 1, 1)])).toThrow(/twice/);
    expect(() => validateGameWrite([p("Sam", -1, -1)])).toThrow(/invalid/);
    expect(() => validateGameWrite([p("Sam", NaN, 1)])).toThrow(/invalid/);
  });
});

describe("game dates: dated by start time, in London time", () => {
  const ev = (type: string, ts: string) => ({ type, ts: new Date(ts) });

  it("a game that finishes after midnight stays on the night it started (GMT)", async () => {
    // New Year's Eve: starts 20:00, ends 01:30 on 1 Jan.
    const events = [ev("end", "2027-01-01T01:30:00Z"), ev("start", "2026-12-31T20:00:00Z")];
    const playedAt = playedAtFromEvents(events, new Date("2027-01-01T01:30:00Z"));
    expect(playedAt.toISOString()).toBe("2026-12-31T20:00:00.000Z");

    const { client, rpc } = makeClient(OK);
    await saveFinalizedGame(client, input({ playedAt }));
    const args = rpc.mock.calls[0][1] as { p_game: { date_label: string; played_at: string } };
    expect(args.p_game.date_label).toBe("31 Dec 2026");

    // And it counts for Q4 2026, not Q1 2027.
    const game: HistoricalGame = {
      id: "nye", date: args.p_game.date_label, playedAt: args.p_game.played_at,
      duration: "5h 30m", blinds: "", totalPot: 0, location: "", players: [],
    };
    expect(gamesInSeason([game], parseSeasonId("2026-Q4")!)).toHaveLength(1);
    expect(gamesInSeason([game], parseSeasonId("2027-Q1")!)).toHaveLength(0);
  });

  it("the 29 Aug case (BST): start 21:00 BST, saved at 02:22 BST next day, is 29 Aug", async () => {
    const events = [ev("start", "2026-08-29T20:00:00Z")];
    const playedAt = playedAtFromEvents(events, new Date("2026-08-30T01:22:00Z"));
    const { client, rpc } = makeClient(OK);
    await saveFinalizedGame(client, input({ playedAt }));
    const args = rpc.mock.calls[0][1] as { p_game: { date_label: string } };
    expect(args.p_game.date_label).toBe("29 Aug 2026");
  });

  it("uses London, not the device, for the label: 23:30Z in summer is already the next day", async () => {
    const { client, rpc } = makeClient(OK);
    await saveFinalizedGame(client, input({ playedAt: new Date("2026-08-29T23:30:00Z") }));
    const args = rpc.mock.calls[0][1] as { p_game: { date_label: string } };
    expect(args.p_game.date_label).toBe("30 Aug 2026");
  });

  it("a game that runs across the clocks going back (25 Oct 2026) keeps its start night", () => {
    const events = [ev("start", "2026-10-24T20:00:00Z")];
    const playedAt = playedAtFromEvents(events, new Date("2026-10-25T03:00:00Z"));
    expect(playedAt.toISOString()).toBe("2026-10-24T20:00:00.000Z");
  });

  it("a game that runs across the clocks going forward (29 Mar 2026) keeps its start night", () => {
    const events = [ev("start", "2026-03-28T20:00:00Z")];
    const playedAt = playedAtFromEvents(events, new Date("2026-03-29T02:30:00Z"));
    expect(playedAt.toISOString()).toBe("2026-03-28T20:00:00.000Z");
  });

  it("falls back to now when there is no usable start event", () => {
    const now = new Date("2026-12-11T10:00:00Z");
    expect(playedAtFromEvents([], now)).toBe(now);
    expect(playedAtFromEvents([{ type: "start", ts: "not a date" }], now)).toBe(now);
  });

  it("reads start times that came back from storage as strings", () => {
    const d = playedAtFromEvents([{ type: "start", ts: "2026-12-31T20:00:00.000Z" }]);
    expect(d.toISOString()).toBe("2026-12-31T20:00:00.000Z");
  });
});

describe("edit date picker", () => {
  it("05/12/2026 is 5 December (UK order), not 12 May", () => {
    expect(resolveEditedPlayedAt("05/12/2026").toISOString()).toBe("2026-12-05T20:00:00.000Z");
  });

  it("13/12/2026 is readable", () => {
    expect(resolveEditedPlayedAt("13/12/2026").toISOString()).toBe("2026-12-13T20:00:00.000Z");
  });

  it("a picked date in summer is 20:00 London (19:00Z); across the changeover too", () => {
    expect(resolveEditedPlayedAt("2026-07-04").toISOString()).toBe("2026-07-04T19:00:00.000Z");
    expect(resolveEditedPlayedAt("2026-03-28").toISOString()).toBe("2026-03-28T20:00:00.000Z");
    expect(resolveEditedPlayedAt("2026-03-29").toISOString()).toBe("2026-03-29T19:00:00.000Z");
  });

  it("keeps the stored time when the London day is unchanged", () => {
    // Stored 23:30Z on a BST day is 00:30 next day London: picker shows 30 Aug.
    const stored = "2026-08-29T23:30:00.000Z";
    expect(resolveEditedPlayedAt("2026-08-30", stored).toISOString()).toBe(stored);
    // Picking the 29th moves it.
    expect(resolveEditedPlayedAt("2026-08-29", stored).toISOString()).toBe("2026-08-29T19:00:00.000Z");
  });

  it("rejects text it cannot read instead of keeping the old date", () => {
    expect(() => resolveEditedPlayedAt("next friday", "2026-12-05T20:00:00Z")).toThrow(/Use a date like/);
    expect(() => resolveEditedPlayedAt("", "2026-12-05T20:00:00Z")).toThrow(/Use a date like/);
  });

  it("updateGameAndPlayers sends the corrected date through save_game", async () => {
    const { client, calls, rpc } = makeClient(OK, "2026-12-05T01:30:00.000Z");
    await updateGameAndPlayers(client, "g1", {
      date: "2026-12-04",
      duration: "5h 20m",
      blinds: "£0.25 / £0.50",
      location: "Toby's",
      players: [
        { name: "Toby", buyIn: 25, cashOut: 40, food: 0 },
        { name: "Sam", buyIn: 25, cashOut: 10, food: 0 },
      ],
    });
    expect(calls).toEqual(["rpc:save_game"]);
    const args = rpc.mock.calls[0][1] as { p_game: Record<string, unknown> };
    expect(args.p_game).toMatchObject({
      played_at: "2026-12-04T20:00:00.000Z",
      date_label: "4 Dec 2026",
      duration_label: "5h 20m",
      small_blind: 0.25,
      big_blind: 0.5,
    });
  });

  it("updateGameAndPlayers preserves an existing chip discrepancy instead of wiping it", async () => {
    const { client, rpc } = makeClient(OK, "2026-12-05T01:30:00.000Z", -150);
    await updateGameAndPlayers(client, "g1", {
      date: "2026-12-04",
      duration: "5h 20m",
      blinds: "£0.25 / £0.50",
      location: "Toby's",
      players: [
        { name: "Toby", buyIn: 25, cashOut: 40, food: 0 },
        { name: "Sam", buyIn: 25, cashOut: 10, food: 0 },
      ],
    });
    const args = rpc.mock.calls[0][1] as { p_game: { chip_discrepancy_pence: number | null } };
    expect(args.p_game.chip_discrepancy_pence).toBe(-150);
  });

  it("updateGameAndPlayers with an unreadable date writes nothing", async () => {
    const { client, calls } = makeClient(OK);
    await expect(
      updateGameAndPlayers(client, "g1", {
        date: "garbage", duration: "1h", blinds: "1/2", location: "x",
        players: [{ name: "A", buyIn: 1, cashOut: 1, food: 0 }],
      }),
    ).rejects.toThrow(/Use a date like/);
    expect(calls).toEqual([]);
  });
});

describe("one-night guests (M1)", () => {
  const withGuest = (): Partial<SaveFinalizedGameInput> => ({
    players: [
      { name: "Toby", buyIn: 25, cashOut: 40, food: 0 },
      { name: "Dan", buyIn: 25, cashOut: 10, food: 0, guest: true },
    ],
  });

  /** A client whose guest-column probe and games read are scripted. */
  function guestClient(opts: {
    probeError?: { code: string; message: string } | null;
    readRows?: unknown[];
    readErrors?: { code: string; message: string }[];
  }) {
    const rpc = vi.fn(async () => OK);
    const selects: string[] = [];
    const errors = [...(opts.readErrors ?? [])];
    const from = vi.fn((table: string) => ({
      select: vi.fn((cols: string) => {
        selects.push(`${table}:${cols}`);
        const read = async () => {
          const err = errors.shift();
          return err ? { data: null, error: err } : { data: opts.readRows ?? [], error: null };
        };
        return {
          limit: vi.fn(async () => ({ data: [], error: opts.probeError ?? null })),
          order: vi.fn(read),
        };
      }),
    }));
    const client = { rpc, from } as unknown as SupabaseClient;
    return { client, rpc, selects };
  }

  it("sends is_guest only for the guest, after checking the column exists", async () => {
    const { client, rpc } = guestClient({});
    await saveFinalizedGame(client, input(withGuest()));
    const args = rpc.mock.calls[0] as unknown as [string, { p_players: Record<string, unknown>[] }];
    expect(args[1].p_players[0]).not.toHaveProperty("is_guest");
    expect(args[1].p_players[1]).toMatchObject({ player_name: "Dan", is_guest: true });
  });

  it("refuses to save a guest while the column is missing (they'd leak into stats)", async () => {
    const { client, rpc } = guestClient({
      probeError: { code: "42703", message: 'column "is_guest" does not exist' },
    });
    await expect(saveFinalizedGame(client, input(withGuest()))).rejects.toThrow(/database update/i);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("a game with no guests never touches the guest column", async () => {
    const { client, rpc, selects } = guestClient({
      probeError: { code: "42703", message: 'column "is_guest" does not exist' },
    });
    await saveFinalizedGame(client, input());
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(selects).toEqual([]);
  });

  it("reads guests off `players` into `guests`", async () => {
    const { client } = guestClient({
      readRows: [
        {
          id: "g1", played_at: "2026-12-05T20:00:00Z", date_label: "5 Dec 2026", duration_label: "2h 30m",
          blinds_label: "£0.25 / £0.50", small_blind: 0.25, big_blind: 0.5, location: "Toby's", total_pot: "50",
          chip_discrepancy_pence: null,
          game_players: [
            { game_id: "g1", player_name: "Toby", buy_in: "25", cash_out: "40", food: "0", is_guest: false },
            { game_id: "g1", player_name: "Dan", buy_in: "25", cash_out: "10", food: "0", is_guest: true },
          ],
        },
      ],
    });
    const [g] = await fetchSavedGamesOrThrow(client);
    expect(g.players.map((p) => p.name)).toEqual(["Toby"]);
    expect(g.guests).toEqual([{ name: "Dan", buyIn: 25, cashOut: 10, food: 0, guest: true }]);
    expect(g.totalPot).toBe(50);
  });

  it("still reads games before the column exists (nobody is a guest)", async () => {
    const { client, selects } = guestClient({
      readErrors: [{ code: "42703", message: 'column game_players_1.is_guest does not exist' }],
      readRows: [],
    });
    await expect(fetchSavedGamesOrThrow(client)).resolves.toEqual([]);
    expect(selects).toHaveLength(2);
    expect(selects[0]).toContain("is_guest");
    expect(selects[1]).not.toContain("is_guest");
  });
});
