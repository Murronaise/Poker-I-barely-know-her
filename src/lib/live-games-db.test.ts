import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { askToConfirm } from "@/components/ConfirmDialog";
import type { LiveGameSnapshot } from "./live-game-store";
import { endAsTest } from "./test-games";
import {
  LiveGameSyncController,
  isMissingSaveLiveGameRpc,
  reconcileOnOpen,
  sendLiveGameKeepalive,
  type CloudLoadResult,
} from "./live-games-db";

vi.mock("@/components/ConfirmDialog", () => ({ askToConfirm: vi.fn(async () => true) }));

// Mirrors games-db.test.ts's own test for isMissingSaveGameRpc — same two
// "function missing" codes, same reasoning (see save_live_game_cas's own
// fallback comment in live-games-db.ts).
describe("isMissingSaveLiveGameRpc", () => {
  it("recognises only the two 'function missing' codes", () => {
    expect(isMissingSaveLiveGameRpc({ code: "PGRST202" })).toBe(true);
    expect(isMissingSaveLiveGameRpc({ code: "42883" })).toBe(true);
    expect(isMissingSaveLiveGameRpc({ code: "42501" })).toBe(false);
    expect(isMissingSaveLiveGameRpc({ code: "23514" })).toBe(false);
    expect(isMissingSaveLiveGameRpc(null)).toBe(false);
  });
});

const DEVICE = "phone-a";
const OTHER = "phone-b";

const snap = (updatedAt: number, cashOut: number | null = null): LiveGameSnapshot => ({
  v: 3,
  updatedAt,
  players: [{ name: "Kai", buyIn: 25, foodSpend: 0, cashOut }],
  events: [],
  timer: { maxTime: 900, timeLeft: 900, isRunning: false },
  blinds: { smallBlind: 0.1, bigBlind: 0.2, blindLevel: 1 },
});

const cloudRow = (updatedAtMs: number, version: number, deviceId: string): CloudLoadResult => ({
  status: "found",
  row: { id: "g1", deviceId, updatedAtMs, version, state: snap(updatedAtMs) },
});

describe("reconcileOnOpen", () => {
  const base = { version: 4, updatedAtMs: 1000 };

  it("asks when this phone has unsaved edits and another device has saved since", () => {
    // Both ways round: whichever clock is ahead, neither edit is dropped.
    for (const theirs of [1500, 3000]) {
      const plan = reconcileOnOpen({
        localUpdatedAt: 2000,
        base,
        cloud: cloudRow(theirs, 5, OTHER),
        deviceId: DEVICE,
      });
      expect(plan).toEqual({
        action: "keep",
        baseline: { known: true, remoteMs: 1000, remoteVersion: 4, diverged: true },
      });
    }
  });

  it("takes the cloud copy when nothing here is unsaved, even if that phone's clock is behind", () => {
    expect(
      reconcileOnOpen({ localUpdatedAt: 1000, base, cloud: cloudRow(900, 5, OTHER), deviceId: DEVICE }),
    ).toEqual({ action: "adopt" });
  });

  it("keeps unsaved edits without asking when nobody else has written", () => {
    expect(
      reconcileOnOpen({ localUpdatedAt: 2000, base, cloud: cloudRow(1000, 4, OTHER), deviceId: DEVICE }),
    ).toEqual({ action: "keep", baseline: { known: true, remoteMs: 1000, remoteVersion: 4 } });
  });

  it("treats this phone's own row as in step, even if the reply never arrived", () => {
    expect(
      reconcileOnOpen({ localUpdatedAt: 2000, base, cloud: cloudRow(1800, 5, DEVICE), deviceId: DEVICE }),
    ).toEqual({ action: "keep", baseline: { known: true, remoteMs: 1800, remoteVersion: 5 } });
  });

  it("remembers there was a cloud copy when it has gone or can't be reached", () => {
    for (const status of ["none", "unavailable"] as const) {
      expect(
        reconcileOnOpen({ localUpdatedAt: 2000, base, cloud: { status }, deviceId: DEVICE }),
      ).toMatchObject({ action: "keep", baseline: { known: true, remoteVersion: 4, diverged: true } });
    }
  });

  it("starts clean for a brand-new game", () => {
    expect(
      reconcileOnOpen({ localUpdatedAt: null, base: null, cloud: { status: "none" }, deviceId: DEVICE }),
    ).toEqual({ action: "keep", baseline: { known: true, remoteMs: null, remoteVersion: null } });
  });
});

/** Just enough of Supabase: one live_games row behind the version-checked save. */
function fakeCloud(row: { device_id: string; updated_at: string; version: number; state: LiveGameSnapshot } | null) {
  const cloud = {
    row,
    offline: false,
    saves: 0,
    beforeSave: null as null | (() => Promise<void> | void),
    client: null as unknown as SupabaseClient,
  };
  const query = {
    select: () => query,
    eq: () => query,
    abortSignal: () => query,
    maybeSingle: async () =>
      cloud.offline
        ? { data: null, error: { message: "network" } }
        : { data: cloud.row && { id: "g1", ...cloud.row }, error: null },
  };
  cloud.client = {
    auth: { getSession: async () => ({ data: { session: { access_token: "t" } } }) },
    from: () => query,
    rpc: async (_name: string, p: Record<string, unknown>) => {
      if (cloud.offline) return { data: null, error: { message: "network" } };
      await cloud.beforeSave?.();
      const expected = p.p_expected_version as number | null;
      if (expected !== null && cloud.row?.version !== expected) {
        return { data: { ok: false, row: cloud.row && { id: "g1", ...cloud.row } }, error: null };
      }
      cloud.saves++;
      cloud.row = {
        device_id: p.p_device_id as string,
        updated_at: p.p_updated_at as string,
        version: (cloud.row?.version ?? 0) + 1,
        state: p.p_state as LiveGameSnapshot,
      };
      return { data: { ok: true, row: { id: "g1", ...cloud.row } }, error: null };
    },
  } as unknown as SupabaseClient;
  return cloud;
}

const rowFrom = (device_id: string, ms: number, version: number, cashOut: number | null = null) => ({
  device_id,
  updated_at: new Date(ms).toISOString(),
  version,
  state: snap(ms, cashOut),
});

describe("prepareFinalize (End Game)", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const open = (cloud: ReturnType<typeof fakeCloud>, ms: number, version: number) => {
    const sync = new LiveGameSyncController({ client: cloud.client, gameId: "g1", deviceId: DEVICE });
    sync.setBaseline({ known: true, remoteMs: ms, remoteVersion: version });
    return sync;
  };

  it("sends the final numbers, then allows the save", async () => {
    const cloud = fakeCloud(rowFrom(DEVICE, 1000, 1));
    const sync = open(cloud, 1000, 1);
    sync.update(snap(2000, 40));
    expect(await sync.prepareFinalize()).toBe("ok");
    expect(cloud.row?.state.players[0].cashOut).toBe(40);
  });

  it("refuses when another device has changed the game, even with nothing unsaved here", async () => {
    const cloud = fakeCloud(rowFrom(OTHER, 3000, 2, 60));
    const sync = open(cloud, 1000, 1);
    const asked = vi.fn();
    sync.setConflictHandler(asked);
    sync.update(snap(1000));
    expect(await sync.prepareFinalize()).toBe("conflict");
    expect(asked).toHaveBeenCalledWith(expect.objectContaining({ reason: "changed-elsewhere" }));
    // And again if the prompt was swiped away and End Game tapped a second time.
    expect(await sync.prepareFinalize()).toBe("conflict");
    expect(asked).toHaveBeenCalledTimes(2);
    expect(cloud.row?.state.players[0].cashOut).toBe(60);
  });

  it("refuses when another device has already ended the game", async () => {
    const cloud = fakeCloud(null);
    const sync = open(cloud, 1000, 1);
    sync.update(snap(2000, 40));
    expect(await sync.prepareFinalize()).toBe("conflict");
    expect(cloud.row).toBeNull();
  });

  it("doesn't leave out a cash-out typed while an earlier save was in flight", async () => {
    const cloud = fakeCloud(rowFrom(DEVICE, 1000, 1));
    const sync = open(cloud, 1000, 1);
    sync.update(snap(2000));
    cloud.beforeSave = () => {
      cloud.beforeSave = null;
      sync.update(snap(3000, 55));
    };
    expect(await sync.prepareFinalize()).toBe("ok");
    expect(cloud.saves).toBe(2);
    expect(cloud.row?.state.players[0].cashOut).toBe(55);
  });

  it("won't finish blind when the cloud can't be reached, and works once it can", async () => {
    const cloud = fakeCloud(rowFrom(DEVICE, 1000, 1));
    const sync = open(cloud, 1000, 1);
    sync.update(snap(2000, 40));
    cloud.offline = true;
    expect(await sync.prepareFinalize()).toBe("unreachable");
    cloud.offline = false;
    sync.resume();
    expect(await sync.prepareFinalize()).toBe("ok");
  });

  it("isn't fooled by its own save whose reply was lost", async () => {
    const cloud = fakeCloud(rowFrom(DEVICE, 1500, 2));
    const sync = open(cloud, 1000, 1);
    sync.update(snap(2000, 40));
    expect(await sync.prepareFinalize()).toBe("ok");
    expect(cloud.row?.version).toBe(3);
  });
});

describe("endAsTest (It was a test)", () => {
  const start = (row = rowFrom(DEVICE, 1000, 1)) => {
    const cloud = fakeCloud(row);
    const sync = new LiveGameSyncController({ client: cloud.client, gameId: "g1", deviceId: DEVICE });
    sync.setBaseline({ known: true, remoteMs: 1000, remoteVersion: 1 });
    const now = Date.now();
    const game = snap(now, null);
    game.timer = { ...game.timer, isRunning: true, endsAt: now + 60_000 };
    sync.update(game);
    return { cloud, sync, game };
  };
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("marks the cloud copy as an ended test, with its clock stopped", async () => {
    const { cloud, sync, game } = start();
    vi.mocked(askToConfirm).mockResolvedValueOnce(true);
    expect(await endAsTest(sync, "g1", game)).toBe(true);
    expect(cloud.row?.state.meta).toMatchObject({ test: true, testEndedAt: expect.any(Number) });
    expect(cloud.row?.state.timer).toMatchObject({ isRunning: false, endsAt: null });
    // Nothing from the table can turn it back into a real game.
    sync.update(snap(Date.now() + 5000, 10));
    await sync.pauseAndFlush();
    expect(cloud.row?.state.meta?.test).toBe(true);
  });

  it("does nothing if they think better of it", async () => {
    const { cloud, sync, game } = start();
    vi.mocked(askToConfirm).mockResolvedValueOnce(false);
    expect(await endAsTest(sync, "g1", game)).toBe(false);
    expect(cloud.saves).toBe(0);
  });

  it("stays a real game when there's no signal, and is saved as one afterwards", async () => {
    const { cloud, sync, game } = start();
    vi.mocked(askToConfirm).mockResolvedValueOnce(true);
    cloud.offline = true;
    expect(await endAsTest(sync, "g1", game)).toBe(false);
    cloud.offline = false;
    expect(await sync.prepareFinalize()).toBe("ok");
    expect(cloud.row?.state.meta?.test).toBeUndefined();
  });

  it("stays a real game when another phone has changed it", async () => {
    const { cloud, sync, game } = start(rowFrom(OTHER, 3000, 2, 60));
    vi.mocked(askToConfirm).mockResolvedValueOnce(true);
    expect(await endAsTest(sync, "g1", game)).toBe(false);
    expect(cloud.row?.state.meta?.test).toBeUndefined();
    expect(sync.getLocalSnapshot()?.meta?.test).toBeUndefined();
  });
});

describe("sendLiveGameKeepalive (screen lock)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("goes through the version-checked save and reports a refusal as not written", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.test");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    const fetchMock = vi.fn(async () => ({ ok: true, json: async () => ({ ok: false, row: null }) }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sendLiveGameKeepalive("g1", snap(2000), DEVICE, "t", 7)).toBeNull();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://example.test/rest/v1/rpc/save_live_game_cas");
    expect(init.keepalive).toBe(true);
    expect(JSON.parse(init.body as string)).toMatchObject({ p_id: "g1", p_expected_version: 7 });
  });
});
