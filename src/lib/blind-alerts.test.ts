import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";

vi.mock("./push", () => ({ sendPushToUsers: vi.fn(async (people: string[]) => ({ sent: people.length, errors: [] })) }));

import { blindsNow, checkBlindAlerts, followBlinds } from "./blind-alerts";
import type { LiveGameSnapshot } from "./live-game-store";
import { sendPushToUsers } from "./push";

const MIN = 60_000;
const START = Date.parse("2026-12-24T20:00:00Z");
const levels = [
  { sb: 0.1, bb: 0.2, minutes: 20 },
  { sb: 0.2, bb: 0.4, minutes: 20 },
  { sb: 0.2, bb: 0.4, minutes: 10, isBreak: true },
  { sb: 0.5, bb: 1, minutes: 20 },
];
const table = (patch: Record<string, unknown> = {}) =>
  ({ timer: { maxTime: 1200, endsAt: START + 20 * MIN }, blinds: { smallBlind: 0.1, bigBlind: 0.2, blindLevel: 1 }, schedule: { levels, index: 0 }, ...patch }) as unknown as LiveGameSnapshot;

describe("where the clock's got to while the host's phone is asleep", () => {
  const at = (mins: number, s = table()) => blindsNow(s, START + mins * MIN);
  it("knows the level it's on", () => expect(at(5)).toMatchObject({ key: "1:0.1:0.2", dueAt: START + 20 * MIN }));
  it("moves on by itself", () => expect(at(21)).toEqual({ key: "2:0.2:0.4", title: "Blinds are up: £0.20 / £0.40", body: "Level 2 until 8:40pm, then a break", dueAt: START + 40 * MIN }));
  it("says when a break ends", () => expect(at(41)).toMatchObject({ key: "2:break", title: "Break time", body: "Back at 8:50pm, at £0.50 / £1" }));
  it("skips to where it really is", () => expect(at(55)).toMatchObject({ title: "Blinds are up: £0.50 / £1", body: "Level 3 until 9:10pm" }));
  it("agrees with the host's phone once that catches up", () =>
    expect(at(21, table({ timer: { maxTime: 1200, endsAt: START + 40 * MIN }, blinds: { smallBlind: 0.2, bigBlind: 0.4, blindLevel: 2 }, schedule: { levels, index: 1 } })).key).toBe(at(21).key));
  it("keeps the same level through a pause", () => expect(at(90, table({ timer: { maxTime: 1200, endsAt: null } }))).toMatchObject({ key: "1:0.1:0.2", dueAt: null }));
  it("says what's next", () => expect(at(5).body).toBe("Level 1 until 8:20pm, then £0.20 / £0.40"));
  it("asks for the blinds to go up when there's no plan", () => expect(at(21, table({ schedule: undefined }))).toMatchObject({ title: "That's the level done", dueAt: null }));
  it("writes chips, not pounds, in a tournament", () =>
    expect(at(21, table({ tournament: {}, schedule: { levels: [{ sb: 25, bb: 50, minutes: 20 }, { sb: 500, bb: 1000, minutes: 20 }], index: 0 } })).title).toBe("Blinds are up: 500 / 1,000"));
});

describe("telling people", () => {
  type Row = Record<string, unknown>;
  let db: Record<string, Row[]>;
  const from = (name: string) => {
    const tests: ((r: Row) => boolean)[] = [];
    const hits = () => db[name].filter((r) => tests.every((t) => t(r)));
    let act: () => Row[] = hits;
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => (tests.push((r) => r[k] === v), q),
      neq: (k: string, v: unknown) => (tests.push((r) => r[k] !== v), q),
      gt: (k: string, v: string) => (tests.push((r) => String(r[k]) > v), q),
      in: (k: string, v: unknown[]) => (tests.push((r) => v.includes(r[k])), q),
      update: (change: Row) => ((act = () => hits().map((r) => Object.assign(r, change))), q),
      delete: () => ((act = () => { const gone = hits(); db[name] = db[name].filter((r) => !gone.includes(r)); return []; }), q),
      upsert: (row: Row) => ((act = () => { db[name] = [...db[name].filter((r) => r.game_id !== row.game_id || r.user_id !== row.user_id), row]; return []; }), q),
      maybeSingle: async () => ({ data: hits()[0] ?? null, error: null }),
      then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: act().map((r) => ({ ...r })), error: null }).then(ok),
    };
    return q;
  };
  const sb = { from } as unknown as SupabaseClient;
  const sent = vi.mocked(sendPushToUsers);
  beforeEach(() => {
    sent.mockClear();
    db = { blind_alerts: [], live_games: [{ id: "g", state: table(), updated_at: "a" }] };
  });

  it("buzzes once a level, only the people who asked, and not for the one they're on", async () => {
    await followBlinds(sb, "g", "kai", true, START);
    expect((await checkBlindAlerts(sb, START + 5 * MIN)).told).toBe(0);
    expect((await checkBlindAlerts(sb, START + 20 * MIN)).told).toBe(1);
    expect((await checkBlindAlerts(sb, START + 21 * MIN)).told).toBe(0);
    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent.mock.calls[0].slice(0, 2)).toMatchObject([["kai"], { title: "Blinds are up: £0.20 / £0.40", webUrl: "/games/g/watch", keepForSeconds: 120 }]);
    expect(db.blind_alerts[0].due_at).toBe(new Date(START + 40 * MIN).toISOString());
  });
  it("sends one, not two, when two checks run together", async () => {
    await followBlinds(sb, "g", "kai", true, START);
    await Promise.all([checkBlindAlerts(sb, START + 21 * MIN), checkBlindAlerts(sb, START + 21 * MIN)]);
    expect(sent).toHaveBeenCalledTimes(1);
  });
  it("stops when they switch it off, and says no to a game that isn't on", async () => {
    await followBlinds(sb, "g", "kai", true, START);
    await followBlinds(sb, "g", "kai", false, START);
    expect((await checkBlindAlerts(sb, START + 21 * MIN)).told).toBe(0);
    expect(await followBlinds(sb, "gone", "kai", true, START)).toBeNull();
  });
});
