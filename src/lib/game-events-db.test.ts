import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  describeGameEventRow,
  fetchGameEventLog,
  saveGameEventLog,
  type GameEventRow,
  type GameEventWrite,
} from "./game-events-db";

const row = (over: Partial<GameEventRow> = {}): GameEventRow => ({
  id: 1,
  event_type: "buyin",
  player_name: "Kai",
  amount_pence: 2500,
  reverts_event_id: null,
  delta_pence: null,
  label: "Kai bought in for £25.00",
  occurred_at: "2026-12-13T21:04:00.000Z",
  ...over,
});

describe("describeGameEventRow", () => {
  it("a buy-in shows a plain green amount", () => {
    const d = describeGameEventRow(row(), []);
    expect(d).toMatchObject({ boldText: "Kai", suffix: " bought in", dimmed: false, amountPence: 2500, amountColor: "green", signPrefix: "" });
  });

  it("a rebuy is prefixed with a +", () => {
    const d = describeGameEventRow(row({ event_type: "rebuy", player_name: "Sam", amount_pence: 2500 }), []);
    expect(d).toMatchObject({ boldText: "Sam", suffix: " rebought", amountColor: "green", signPrefix: "+" });
  });

  it("a bust always shows a flat £0.00 regardless of stored amount", () => {
    const d = describeGameEventRow(row({ event_type: "bust", player_name: "Toby", amount_pence: null }), []);
    expect(d).toMatchObject({ boldText: "Toby", suffix: " busted", amountPence: 0, amountColor: "red" });
  });

  it("a join with no money attached isn't shown", () => {
    const d = describeGameEventRow(row({ event_type: "join", amount_pence: null }), []);
    expect(d).toBeNull();
  });

  it("a join that bought in reads the same as a buy-in", () => {
    const d = describeGameEventRow(row({ event_type: "join", amount_pence: 1000 }), []);
    expect(d).toMatchObject({ suffix: " bought in", amountPence: 1000, amountColor: "green" });
  });

  it("an undo names the original event it corrected, dimmed and with no amount", () => {
    const original = row({ id: 7, event_type: "bust", player_name: "Toby" });
    const undo = row({ id: 8, event_type: "undo", player_name: "Toby", reverts_event_id: 7, amount_pence: null });
    const d = describeGameEventRow(undo, [original, undo]);
    expect(d).toMatchObject({ boldText: "Toby's", suffix: " bust undone", dimmed: true, amountPence: null, amountColor: null });
  });

  it("an undo whose original row can't be found falls back to a generic noun", () => {
    const undo = row({ id: 9, event_type: "undo", player_name: "Sam", reverts_event_id: 999 });
    const d = describeGameEventRow(undo, [undo]);
    expect(d?.suffix).toBe(" action undone");
  });

  it("blind levels, seat draws and the session start aren't part of this log", () => {
    for (const event_type of ["level", "seats", "start"]) {
      expect(describeGameEventRow(row({ event_type }), [])).toBeNull();
    }
  });
});

describe("saveGameEventLog", () => {
  it("does nothing when there are no events", async () => {
    const from = vi.fn();
    const client = { from } as unknown as SupabaseClient;
    await saveGameEventLog(client, "g1", []);
    expect(from).not.toHaveBeenCalled();
  });

  it("inserts rows in order and links an undo to the real db id of what it reverted, not the live GameEvent.id", async () => {
    const inserted: Record<string, unknown>[] = [];
    let nextId = 100;
    const from = vi.fn((table: string) => ({
      select: vi.fn(() => ({ eq: vi.fn(async () => ({ data: [], error: null })) })),
      insert: vi.fn((payload: Record<string, unknown>) => {
        inserted.push({ table, ...payload });
        return {
          select: vi.fn(() => ({
            single: vi.fn(async () => ({ data: { id: nextId++ }, error: null })),
          })),
        };
      }),
    }));
    const client = { from } as unknown as SupabaseClient;

    const events: GameEventWrite[] = [
      { id: 1, type: "bust", player: "Toby", label: "Toby busted out", ts: new Date("2026-12-13T23:47:00Z") },
      { id: 2, type: "undo", player: "Toby", reverts: 1, label: "Toby bust undone", ts: new Date("2026-12-13T23:49:00Z") },
    ];
    await saveGameEventLog(client, "g1", events);

    expect(inserted).toHaveLength(2);
    expect(inserted[0]).toMatchObject({ game_id: "g1", event_type: "bust", player_name: "Toby" });
    // The undo's reverts_event_id is the *database* id assigned to the bust
    // row (100), not the live event's own id (1) — those two id spaces are
    // unrelated once multiple games share this table.
    expect(inserted[1]).toMatchObject({ event_type: "undo", reverts_event_id: 100 });
  });

  it("links an undo when the log comes newest first, which is how the live table keeps it", async () => {
    const inserted: Record<string, unknown>[] = [];
    let nextId = 100;
    const from = vi.fn(() => ({
      select: vi.fn(() => ({ eq: vi.fn(async () => ({ data: [], error: null })) })),
      insert: vi.fn((payload: Record<string, unknown>) => {
        inserted.push(payload);
        return { select: vi.fn(() => ({ single: vi.fn(async () => ({ data: { id: nextId++ }, error: null })) })) };
      }),
    }));
    await saveGameEventLog({ from } as unknown as SupabaseClient, "g1", [
      { id: 2, type: "undo", player: "Toby", reverts: 1, label: "Toby bust undone", ts: new Date("2026-12-13T23:49:00Z") },
      { id: 1, type: "bust", player: "Toby", label: "Toby busted out", ts: new Date("2026-12-13T23:47:00Z") },
    ]);
    expect(inserted.map((r) => r.event_type)).toEqual(["bust", "undo"]);
    expect(inserted[1]).toMatchObject({ reverts_event_id: 100 });
  });

  it("ending the same game again only adds what's new, linked to the rows already stored", async () => {
    const inserted: Record<string, unknown>[] = [];
    const from = vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(async () => ({
          // Postgres writes the time back in its own format.
          data: [{ id: 100, event_type: "bust", player_name: "Toby", label: "Toby busted out", occurred_at: "2026-12-13T23:47:00+00:00" }],
          error: null,
        })),
      })),
      insert: vi.fn((payload: Record<string, unknown>) => {
        inserted.push(payload);
        return { select: vi.fn(() => ({ single: vi.fn(async () => ({ data: { id: 101 }, error: null })) })) };
      }),
    }));
    await saveGameEventLog({ from } as unknown as SupabaseClient, "g1", [
      { id: 1, type: "bust", player: "Toby", label: "Toby busted out", ts: new Date("2026-12-13T23:47:00Z") },
      { id: 2, type: "undo", player: "Toby", reverts: 1, label: "Toby bust undone", ts: new Date("2026-12-13T23:49:00Z") },
    ]);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({ event_type: "undo", reverts_event_id: 100 });
  });

  it("never throws, even when the table doesn't exist yet", async () => {
    const from = vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(async () => ({ data: null, error: { message: 'relation "game_events" does not exist' } })),
      })),
      insert: vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn(async () => ({ data: null, error: { message: 'relation "game_events" does not exist' } })),
        })),
      })),
    }));
    const client = { from } as unknown as SupabaseClient;
    await expect(
      saveGameEventLog(client, "g1", [{ id: 1, type: "bust", label: "x", ts: new Date() }]),
    ).resolves.toBeUndefined();
  });

  it("never throws on an unexpected exception either", async () => {
    const client = { from: () => { throw new Error("boom"); } } as unknown as SupabaseClient;
    await expect(
      saveGameEventLog(client, "g1", [{ id: 1, type: "bust", label: "x", ts: new Date() }]),
    ).resolves.toBeUndefined();
  });
});

describe("fetchGameEventLog", () => {
  it("resolves to [] when the table doesn't exist yet", async () => {
    const from = vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          order: vi.fn(async () => ({ data: null, error: { message: 'relation "game_events" does not exist' } })),
        })),
      })),
    }));
    const client = { from } as unknown as SupabaseClient;
    await expect(fetchGameEventLog(client, "g1")).resolves.toEqual([]);
  });

  it("resolves to [] on an unexpected exception, never throws", async () => {
    const client = { from: () => { throw new Error("boom"); } } as unknown as SupabaseClient;
    await expect(fetchGameEventLog(client, "g1")).resolves.toEqual([]);
  });

  it("returns the rows on success", async () => {
    const rows = [row()];
    const from = vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          order: vi.fn(async () => ({ data: rows, error: null })),
        })),
      })),
    }));
    const client = { from } as unknown as SupabaseClient;
    await expect(fetchGameEventLog(client, "g1")).resolves.toEqual(rows);
  });
});
