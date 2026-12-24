"use client";

// Cloud autosave for in-progress live games (Supabase `live_games`, see
// supabase/migrations/create_live_games.sql).
//
// The live page keeps its working copy in sessionStorage (live-game-store.ts)
// and mirrors it here so a closed tab, a crashed browser, or iOS killing the
// home-screen web app in the background no longer loses the game. The row is
// deleted once End Game has saved the finalized game to `games`.
//
// Three layers:
//   1. Data access: fetch / upsert / delete a row, plus a keepalive upsert
//      for page-unload flushes.
//   2. LiveGameSyncController: a plain class (no React) that owns debouncing,
//      retries, offline handling, conflict detection and the save status
//      shown by the tiny indicator on the live screen.
//   3. useResumableLiveGameId(): the hook the navbar / dashboard use to find
//      a game to resume when this tab's sessionStorage has nothing.

import { makeSureLoggedIn } from "./really-gone";
import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "./supabase/client";
import { isAdminDb } from "./auth";
import {
  isLiveGameSnapshot,
  migrateLiveGameSnapshot,
  saveLiveGameSyncBase,
  useLiveGameId,
  type LiveGameSnapshot,
  type LiveGameSyncBase,
} from "./live-game-store";

const TABLE = "live_games";

/** Window event fired when this tab creates or deletes a live_games row. */
export const LIVE_GAMES_EVENT = "poker-tracker:live-games";


// =========================================================================
// 1. Data access
// =========================================================================

export type LiveGameRemoteMeta = {
  id: string;
  deviceId: string | null;
  /** Epoch ms of the change the row holds (client clock of the writer). */
  updatedAtMs: number;
  /**
   * Row's `version` column (supabase/migrations/20261213_live_games_cas.sql),
   * used for the atomic check-and-write save. Defaults to 1 when the column
   * hasn't been added yet (migration not applied) — harmless, since the CAS
   * RPC that would use it doesn't exist in that case either, so nothing ever
   * reads this value for real.
   */
  version: number;
};

export type LiveGameRemoteRow = LiveGameRemoteMeta & {
  state: LiveGameSnapshot;
};

// `version` is optional on the wire type: selected normally once the
// migration is applied, absent from the fallback query (see
// isMissingVersionColumn below) while it isn't.
type MetaRow = { id: string; device_id: string | null; updated_at: string; version?: number };
type FullRow = MetaRow & { state: unknown };

const META_COLUMNS = "id, device_id, updated_at, version";
const META_COLUMNS_BASE = "id, device_id, updated_at";
const FULL_COLUMNS = `${META_COLUMNS}, state`;
const FULL_COLUMNS_BASE = `${META_COLUMNS_BASE}, state`;

/**
 * True when the error means the `version` column hasn't been added yet
 * (migration not applied): Postgres reports 42703 (undefined column) naming
 * it. Anything else is a real failure and must not fall back. Mirrors
 * games-db.ts's isMissingChipDiscrepancyColumn.
 */
function isMissingVersionColumn(
  error: { code?: string | null; message?: string | null } | null | undefined,
): boolean {
  return error?.code === "42703" && !!error.message?.includes("version");
}

const stampOf = (s: LiveGameSnapshot | null | undefined): number =>
  s?.updatedAt ?? 0;

function toRow(gameId: string, snapshot: LiveGameSnapshot, deviceId: string) {
  return {
    id: gameId,
    state: snapshot,
    device_id: deviceId,
    updated_at: new Date(stampOf(snapshot) || Date.now()).toISOString(),
  };
}

function metaFromRow(r: MetaRow): LiveGameRemoteMeta {
  const ms = Date.parse(r.updated_at);
  return {
    id: r.id,
    deviceId: r.device_id,
    updatedAtMs: Number.isFinite(ms) ? ms : 0,
    version: r.version ?? 1,
  };
}

function fullRowToRemoteRow(r: FullRow): LiveGameRemoteRow | null {
  if (!isLiveGameSnapshot(r.state)) return null;
  const meta = metaFromRow(r);
  // The column is authoritative for "when"; keep the embedded stamp in step
  // so the restored board doesn't look newer or older than the row it came
  // from.
  return { ...meta, state: { ...migrateLiveGameSnapshot(r.state), updatedAt: meta.updatedAtMs } };
}

/** Full row for restore. Resolves null when there is no row; throws on error. */
export async function fetchLiveGame(
  client: SupabaseClient,
  gameId: string,
  signal?: AbortSignal,
): Promise<LiveGameRemoteRow | null> {
  let query = client
    .from(TABLE)
    .select(FULL_COLUMNS)
    .eq("id", gameId);
  if (signal) query = query.abortSignal(signal);
  let { data, error } = await query.maybeSingle<FullRow>();
  if (error && isMissingVersionColumn(error)) {
    // Migration not applied yet — read without the new column.
    let fallback = client.from(TABLE).select(FULL_COLUMNS_BASE).eq("id", gameId);
    if (signal) fallback = fallback.abortSignal(signal);
    ({ data, error } = await fallback.maybeSingle<FullRow>());
  }
  if (error) throw error;
  if (!data) return null;
  return fullRowToRemoteRow(data);
}

/** Lightweight "who wrote last, and when" probe used before each save. */
export async function fetchLiveGameMeta(
  client: SupabaseClient,
  gameId: string,
): Promise<LiveGameRemoteMeta | null> {
  let { data, error } = await client
    .from(TABLE)
    .select(META_COLUMNS)
    .eq("id", gameId)
    .maybeSingle<MetaRow>();
  if (error && isMissingVersionColumn(error)) {
    ({ data, error } = await client
      .from(TABLE)
      .select(META_COLUMNS_BASE)
      .eq("id", gameId)
      .maybeSingle<MetaRow>());
  }
  if (error) throw error;
  return data ? metaFromRow(data) : null;
}

export async function upsertLiveGame(
  client: SupabaseClient,
  gameId: string,
  snapshot: LiveGameSnapshot,
  deviceId: string,
): Promise<void> {
  const { error } = await client
    .from(TABLE)
    .upsert(toRow(gameId, snapshot, deviceId), { onConflict: "id" });
  if (error) throw error;
}

/**
 * Atomic check-and-write save: the companion `save_live_game_cas` Postgres
 * function (supabase/migrations/20261213_live_games_cas.sql) checks the
 * row's current `version` against `expectedVersion` and only writes if they
 * match (or the row doesn't exist yet and `expectedVersion` is null), in the
 * same transaction — closing the race between this file's own
 * probe-then-upsert (fetchLiveGameMeta + detectConflict, then a separate
 * write) where another device's write can land in between.
 *
 * `expectedVersion: null` means "force": overwrite unconditionally (the
 * "Keep mine" conflict choice, or creating a brand-new row).
 *
 * Returns the sentinel `"missing-rpc"` when the migration hasn't been
 * applied yet (PGRST202 / 42883, same pattern as games-db.ts's
 * isMissingSaveGameRpc) so the caller can fall back to `upsertLiveGame`.
 * Any other error is thrown.
 */
export async function saveLiveGameCas(
  client: SupabaseClient,
  gameId: string,
  snapshot: LiveGameSnapshot,
  deviceId: string,
  expectedVersion: number | null,
): Promise<{ ok: boolean; row: LiveGameRemoteRow | null } | "missing-rpc"> {
  const payload = toRow(gameId, snapshot, deviceId);
  const { data, error } = await client.rpc("save_live_game_cas", {
    p_id: payload.id,
    p_state: payload.state,
    p_device_id: payload.device_id,
    p_updated_at: payload.updated_at,
    p_expected_version: expectedVersion,
  });
  if (error) {
    if (isMissingSaveLiveGameRpc(error)) return "missing-rpc";
    throw error;
  }
  const result = data as { ok: boolean; row: FullRow | null };
  return { ok: !!result.ok, row: result.row ? fullRowToRemoteRow(result.row) : null };
}

export async function deleteLiveGame(
  client: SupabaseClient,
  gameId: string,
): Promise<void> {
  const { error } = await client.from(TABLE).delete().eq("id", gameId);
  if (error) throw error;
}

/** The host throwing a leftover game away. Throws if the login's run out, which the database wouldn't mention. */
export async function discardLiveGame(client: SupabaseClient, gameId: string): Promise<void> {
  const { data: removed, error } = await client.from(TABLE).delete().eq("id", gameId).select("id");
  if (error) throw error;
  await makeSureLoggedIn(client, removed);
}

/**
 * `save_live_game_cas` sent with `fetch(..., { keepalive: true })` so the
 * request survives the tab closing. supabase-js has no keepalive option, so
 * this talks to PostgREST directly with the caller's cached access token.
 * Version-checked like every other save: a phone being locked must never
 * replace what another device has written since. Resolves the written row, or
 * null when nothing was written. Returns null (not a promise) when a
 * keepalive request isn't possible (no env, body over the 64 KiB keepalive
 * budget, browser refused), so the caller can fall back to a normal save.
 */
export function sendLiveGameKeepalive(
  gameId: string,
  snapshot: LiveGameSnapshot,
  deviceId: string,
  accessToken: string,
  expectedVersion: number | null,
): Promise<LiveGameRemoteMeta | null> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey || typeof fetch === "undefined") return null;
  const row = toRow(gameId, snapshot, deviceId);
  const body = JSON.stringify({
    p_id: row.id,
    p_state: row.state,
    p_device_id: row.device_id,
    p_updated_at: row.updated_at,
    p_expected_version: expectedVersion,
  });
  if (new TextEncoder().encode(body).length > 60_000) return null;
  try {
    return fetch(`${url}/rest/v1/rpc/save_live_game_cas`, {
      method: "POST",
      keepalive: true,
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body,
    })
      .then(async (r) => {
        if (!r.ok) return null;
        const res = (await r.json()) as { ok?: boolean; row?: MetaRow | null } | null;
        return res?.ok && res.row ? metaFromRow(res.row) : null;
      })
      .catch(() => null);
  } catch {
    return null;
  }
}

export type CloudLoadResult =
  | { status: "found"; row: LiveGameRemoteRow }
  | { status: "none" }
  | { status: "unavailable" };

/**
 * Restore-time lookup with a hard timeout so a dead connection never leaves
 * the live screen stuck on its loader. "unavailable" covers offline, signed
 * out, timeouts and errors alike: the caller just can't trust the cloud yet.
 */
export async function loadLiveGameFromCloud(
  client: SupabaseClient,
  gameId: string,
  timeoutMs: number,
): Promise<CloudLoadResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { status: "unavailable" };
  }
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<CloudLoadResult>((resolve) => {
    timer = setTimeout(() => {
      abort.abort();
      resolve({ status: "unavailable" });
    }, timeoutMs);
  });
  const work = (async (): Promise<CloudLoadResult> => {
    try {
      const { data } = await client.auth.getSession();
      if (!data.session) return { status: "unavailable" };
      const row = await fetchLiveGame(client, gameId, abort.signal);
      return row ? { status: "found", row } : { status: "none" };
    } catch {
      return { status: "unavailable" };
    }
  })();
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// fetchActiveLiveGame lives in live-games-active.ts (no "use client") so
// server components such as the admin home can call it too.
import { fetchActiveLiveGame } from "./live-games-active";
export { fetchActiveLiveGame };

/** What LiveGameSyncController.setBaseline() needs to know about the cloud. */
export type LiveGameBaseline = {
  known: boolean;
  remoteMs: number | null;
  remoteVersion: number | null;
  /** The cloud has moved on since this tab last matched it: ask before writing. */
  diverged?: boolean;
};

/**
 * Decide what a reopened game starts from, given the copy kept in this tab,
 * the cloud version that copy was last in step with (`base`), and what the
 * cloud holds now. Pure, so the "never lose an edit silently" rules are
 * testable:
 *
 *  - nothing unsaved here → take the cloud copy if it has moved on;
 *  - unsaved edits here and nobody else has written → keep ours and save it;
 *  - unsaved edits here AND someone else has written → keep ours on screen
 *    but mark it diverged, so the next save asks instead of overwriting;
 *  - the row this tab had synced is gone → same, as "ended elsewhere".
 */
export function reconcileOnOpen(input: {
  localUpdatedAt: number | null;
  base: LiveGameSyncBase | null;
  cloud: CloudLoadResult;
  deviceId: string;
}): { action: "adopt" } | { action: "keep"; baseline: LiveGameBaseline } {
  const { localUpdatedAt, base, cloud, deviceId } = input;
  const fromBase: LiveGameBaseline = {
    known: true,
    remoteMs: base?.updatedAtMs ?? null,
    remoteVersion: base?.version ?? null,
    diverged: true,
  };

  if (cloud.status === "unavailable") {
    if (localUpdatedAt !== null && base) return { action: "keep", baseline: fromBase };
    return { action: "keep", baseline: { known: false, remoteMs: null, remoteVersion: null } };
  }
  if (cloud.status === "none") {
    if (localUpdatedAt !== null && base) return { action: "keep", baseline: fromBase };
    return { action: "keep", baseline: { known: true, remoteMs: null, remoteVersion: null } };
  }

  const { row } = cloud;
  if (localUpdatedAt === null) return { action: "adopt" };
  const inStep: LiveGameBaseline = {
    known: true,
    remoteMs: row.updatedAtMs,
    remoteVersion: row.version,
  };
  // This tab wrote the row itself (possibly without hearing back).
  if (row.deviceId === deviceId) {
    return row.updatedAtMs > localUpdatedAt ? { action: "adopt" } : { action: "keep", baseline: inStep };
  }
  if (base) {
    if (row.version === base.version && row.updatedAtMs === base.updatedAtMs) {
      return { action: "keep", baseline: inStep };
    }
    const unsavedHere = localUpdatedAt > base.updatedAtMs;
    return unsavedHere ? { action: "keep", baseline: fromBase } : { action: "adopt" };
  }
  // Never synced from here (or a copy from before `base` was kept).
  if (row.updatedAtMs > localUpdatedAt) return { action: "adopt" };
  if (row.updatedAtMs === localUpdatedAt) return { action: "keep", baseline: inStep };
  return { action: "keep", baseline: fromBase };
}

/** Tell same-tab listeners (navbar badge) that a live row came or went. */
export function notifyLiveGamesChanged(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(LIVE_GAMES_EVENT));
}

const DEVICE_KEY = "liveGameDeviceId";

/**
 * Random id for this tab, kept in sessionStorage so a refresh is still "the
 * same device" while a second tab or a phone is a different one. Used to tell
 * this tab's own cloud writes apart from another device's.
 */
export function getLiveGameDeviceId(): string {
  const fresh = () =>
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  if (typeof window === "undefined") return fresh();
  try {
    const existing = sessionStorage.getItem(DEVICE_KEY);
    if (existing) return existing;
    const id = fresh();
    sessionStorage.setItem(DEVICE_KEY, id);
    return id;
  } catch {
    return fresh();
  }
}

type MaybePgError = { code?: string; message?: string; status?: number };

/** RLS / grant refusal: the signed-in user isn't an admin. Not retryable. */
function isPermissionError(err: unknown): boolean {
  const e = err as MaybePgError | null;
  if (!e) return false;
  return (
    e.code === "42501" ||
    e.status === 403 ||
    /row-level security|permission denied/i.test(e.message ?? "")
  );
}

/** The migration hasn't been applied yet. Not retryable until a reload. */
function isMissingTableError(err: unknown): boolean {
  const e = err as MaybePgError | null;
  if (!e) return false;
  return (
    e.code === "42P01" ||
    e.code === "PGRST205" ||
    /could not find the table/i.test(e.message ?? "")
  );
}

/**
 * True when the error means the `save_live_game_cas` database function has
 * not been created yet (migration not applied): PostgREST says PGRST202
 * when the function is not in its schema cache, Postgres says 42883 for an
 * undefined function. Anything else is a real failure and must not fall
 * back. Mirrors games-db.ts's isMissingSaveGameRpc.
 */
export function isMissingSaveLiveGameRpc(
  error: { code?: string | null } | null | undefined,
): boolean {
  return error?.code === "PGRST202" || error?.code === "42883";
}

// =========================================================================
// 2. Sync controller
// =========================================================================

export type LiveSyncConflictReason = "changed-elsewhere" | "ended-elsewhere";

export type LiveSyncStatus =
  /** Still comparing with the cloud copy after opening the game. */
  | { kind: "checking" }
  /** Everything on screen is in the cloud. `at` = wall-clock ms of last write. */
  | { kind: "saved"; at: number | null }
  /** Unsaved changes: debounce running or a write in flight. */
  | { kind: "saving" }
  /** Browser is offline; changes are kept on this device. */
  | { kind: "offline" }
  /** Last write failed; a retry is scheduled. */
  | { kind: "retrying" }
  /** Cloud save isn't possible here; the game is only on this device. */
  | { kind: "device-only"; reason: "signed-out" | "forbidden" | "unavailable" }
  /** Another device changed or ended the game; saving waits for a decision. */
  | { kind: "conflict"; reason: LiveSyncConflictReason };

export type LiveSyncConflict = {
  /** This screen had nothing unsaved, so it can simply catch up. */
  idle?: boolean;
  reason: LiveSyncConflictReason;
  /**
   * The other device's current state, when it could be fetched (best
   * effort — a failed fetch just means no diff, the conflict still
   * surfaces). Lets the prompt list per-player differences (backlog B5
   * part 2) instead of a bare "something changed".
   */
  remoteState?: LiveGameSnapshot | null;
};

type Blocked = "signed-out" | "forbidden" | "unavailable" | "conflict";

const DEFAULT_DEBOUNCE_MS = 2500;
const MAX_RETRY_MS = 60_000;

function sameStatus(a: LiveSyncStatus, b: LiveSyncStatus): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "saved" && b.kind === "saved") return a.at === b.at;
  if (a.kind === "device-only" && b.kind === "device-only") return a.reason === b.reason;
  if (a.kind === "conflict" && b.kind === "conflict") return a.reason === b.reason;
  return true;
}

const isOffline = () =>
  typeof navigator !== "undefined" && navigator.onLine === false;

/**
 * Debounced, offline-tolerant cloud autosave for one live game.
 *
 * Lifecycle: construct (pure), `start()` in an effect, `stop()` in its
 * cleanup (flushes pending changes). The page pushes every new snapshot with
 * `update()`; nothing is written until `setBaseline()` reports what the cloud
 * held when the game was opened.
 *
 * Writes never block the UI and failures never touch local state: the
 * sessionStorage copy is always written first by the page, and the
 * controller just keeps trying (backoff, plus `online` / visibility / sign-in
 * triggers) until the cloud catches up.
 *
 * Conflicts: before each write it reads the row's (device_id, updated_at).
 * If another device has written since this tab last synced, or deleted a row
 * this tab had synced, it stops and asks via `onConflict` instead of
 * silently overwriting.
 */
export class LiveGameSyncController {
  private readonly client: SupabaseClient;
  private readonly gameId: string;
  private readonly deviceId: string;
  private readonly debounceMs: number;

  /** Newest snapshot pushed by the page. */
  private latest: LiveGameSnapshot | null = null;
  /** The last table this screen and the cloud had in common, for joining two phones' changes. */
  private shared: LiveGameSnapshot | null = null;
  /** Stamp of the newest content known to be in the cloud. */
  private lastWrittenAt = -Infinity;
  /** Row's updated_at as this tab last saw or wrote it; null = no row. */
  private remoteMs: number | null = null;
  /**
   * Row's `version` as this tab last saw or wrote it; null = no row (exact
   * same lifecycle as `remoteMs`). Passed as `expectedVersion` to
   * `saveLiveGameCas` so the atomic write only lands when nobody else has
   * saved since.
   */
  private remoteVersion: number | null = null;
  /** Whether the cloud was reached when the game opened (or since). */
  private baselineKnown = false;
  /** Cloud known to differ from what this tab last matched: always probe. */
  private diverged = false;
  private ready = false;
  private paused = false;
  /** Bumped by resume(), so an abandoned prepareFinalize() can't pause later. */
  private finalizeRun = 0;
  private force = false;
  private blocked: Blocked | null = null;
  private conflict: LiveSyncConflict | null = null;
  private saving = false;
  private rerun = false;
  private inFlight: Promise<void> | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryCount = 0;
  private lastSavedAt: number | null = null;
  private token: string | null = null;
  private pendingDelete = false;
  private started = false;
  private authUnsub: (() => void) | null = null;
  private conflictHandler: ((c: LiveSyncConflict) => void) | null = null;

  private status: LiveSyncStatus = { kind: "checking" };
  private listeners = new Set<() => void>();

  constructor(opts: {
    client: SupabaseClient;
    gameId: string;
    deviceId: string;
    debounceMs?: number;
  }) {
    this.client = opts.client;
    this.gameId = opts.gameId;
    this.deviceId = opts.deviceId;
    this.debounceMs = opts.debounceMs ?? DEFAULT_DEBOUNCE_MS;
  }

  // ---- status (useSyncExternalStore-friendly) ---------------------------

  subscribe = (cb: () => void): (() => void) => {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  };

  getStatus = (): LiveSyncStatus => this.status;

  private computeStatus(): LiveSyncStatus {
    if (this.blocked === "conflict") {
      return { kind: "conflict", reason: this.conflict?.reason ?? "changed-elsewhere" };
    }
    if (this.blocked) return { kind: "device-only", reason: this.blocked };
    if (!this.ready) return { kind: "checking" };
    if (isOffline()) return { kind: "offline" };
    if (this.saving) return { kind: "saving" };
    if (this.retryTimer) return { kind: "retrying" };
    if (this.isDirty() && !this.paused) return { kind: "saving" };
    return { kind: "saved", at: this.lastSavedAt };
  }

  private emit(): void {
    const next = this.computeStatus();
    if (sameStatus(next, this.status)) return;
    this.status = next;
    this.listeners.forEach((l) => l());
  }

  // ---- lifecycle --------------------------------------------------------

  start(): void {
    if (this.started || typeof window === "undefined") return;
    this.started = true;
    window.addEventListener("online", this.handleOnline);
    window.addEventListener("offline", this.handleOffline);
    document.addEventListener("visibilitychange", this.handleVisibility);
    const { data } = this.client.auth.onAuthStateChange((event, session) => {
      this.token = session?.access_token ?? null;
      if (session && this.blocked === "signed-out") {
        this.blocked = null;
        this.schedule(0);
      } else if (!session && event === "SIGNED_OUT") {
        this.blocked = "signed-out";
        this.emit();
      }
    });
    this.authUnsub = () => data.subscription.unsubscribe();
    void this.client.auth
      .getSession()
      .then(({ data: s }) => {
        this.token = s.session?.access_token ?? null;
      })
      .catch(() => {});
    if (this.isDirty()) this.schedule(this.debounceMs);
    this.emit();
  }

  /** Detach listeners. Pending changes are flushed, not dropped. */
  stop(): void {
    if (!this.started) return;
    this.started = false;
    window.removeEventListener("online", this.handleOnline);
    window.removeEventListener("offline", this.handleOffline);
    document.removeEventListener("visibilitychange", this.handleVisibility);
    this.authUnsub?.();
    this.authUnsub = null;
    this.clearTimers();
    if (this.canWrite() && this.isDirty()) void this.run();
  }

  setConflictHandler(fn: ((c: LiveSyncConflict) => void) | null): void {
    this.conflictHandler = fn;
  }

  /** Still waiting on a clash with nothing unsaved on this screen. */
  isIdleClash(): boolean {
    return this.blocked === "conflict" && !!this.conflict?.idle && !this.isDirty();
  }

  /** The last table this screen and the cloud had in common, if it's known. */
  getSharedSnapshot(): LiveGameSnapshot | null {
    return this.shared;
  }

  /** This screen's own current snapshot, for diffing against a conflict's `remoteState`. */
  getLocalSnapshot(): LiveGameSnapshot | null {
    return this.latest;
  }

  /** Re-show the conflict prompt (indicator click). */
  reprompt(): void {
    if (this.blocked === "conflict" && this.conflict) this.conflictHandler?.(this.conflict);
  }

  // ---- inputs from the page ---------------------------------------------

  /**
   * Report what the cloud held when the game opened. `known: false` means it
   * couldn't be reached; the first save then compares timestamps instead.
   * `adopted: true` means the page is about to remount with the cloud copy,
   * so anything pushed from the old screen is dropped.
   */
  setBaseline(opts: {
    known: boolean;
    remoteMs: number | null;
    remoteVersion: number | null;
    diverged?: boolean;
    adopted?: boolean;
    /** The table the cloud held, when this screen is in step with it. */
    shared?: LiveGameSnapshot | null;
  }): void {
    this.baselineKnown = opts.known;
    this.diverged = opts.diverged === true;
    this.shared = this.diverged ? null : (opts.shared ?? null);
    this.remoteMs = opts.remoteMs;
    this.remoteVersion = opts.remoteVersion;
    this.lastWrittenAt = opts.remoteMs ?? -Infinity;
    if (opts.adopted) {
      this.latest = null;
      this.force = false;
      this.conflict = null;
      if (this.blocked === "conflict") this.blocked = null;
      this.clearTimers();
    }
    this.ready = true;
    if (!this.diverged) this.rememberBase();
    if (this.isDirty()) this.schedule(this.debounceMs);
    else if (this.diverged) void this.checkRemote();
    this.emit();
  }

  /** Keep the "last in step with" marker beside the local copy (see reconcileOnOpen). */
  private rememberBase(): void {
    if (!this.baselineKnown) return;
    saveLiveGameSyncBase(
      this.gameId,
      this.remoteMs === null ? null : { version: this.remoteVersion, updatedAtMs: this.remoteMs },
    );
  }

  /** Latest state from the page. Saves `debounceMs` after the last change. */
  update(snapshot: LiveGameSnapshot): void {
    this.latest = snapshot;
    if (this.isDirty()) this.schedule(this.debounceMs);
    else this.emit();
  }

  /**
   * Page is being hidden or unloaded: write now, with a keepalive request so
   * it survives the tab closing. There's no time for the conflict probe, so
   * the database's own version check guards it: if another device has written
   * since, nothing is saved and the normal path asks what to do on return.
   */
  flushOnExit(snapshot: LiveGameSnapshot): void {
    this.latest = snapshot;
    if (!this.canWrite() || !this.isDirty() || isOffline()) return;
    const token = this.token;
    const req =
      this.baselineKnown &&
      !this.diverged &&
      !this.force &&
      token &&
      // A null version means "overwrite whatever is there", so only use it
      // when there is known to be nothing there.
      (this.remoteVersion !== null || this.remoteMs === null)
        ? sendLiveGameKeepalive(this.gameId, snapshot, this.deviceId, token, this.remoteVersion)
        : null;
    if (!req) {
      void this.run();
      return;
    }
    this.clearDebounce();
    const stamp = stampOf(snapshot);
    void req.then((written) => {
      if (written) {
        const created = this.remoteMs === null;
        this.lastWrittenAt = Math.max(this.lastWrittenAt, stamp);
        // A later save may have landed while this one was in flight.
        if (this.remoteVersion === null || written.version > this.remoteVersion) {
          this.remoteMs = written.updatedAtMs;
          this.remoteVersion = written.version;
          this.shared = snapshot;
          this.rememberBase();
        }
        this.lastSavedAt = Date.now();
        this.pendingDelete = false;
        if (created) notifyLiveGamesChanged();
      } else if (this.started && this.isDirty()) {
        this.schedule(0);
      }
      this.emit();
    });
  }

  /** "Keep mine": overwrite the cloud copy with this screen's state. */
  resolveKeepLocal(): void {
    if (this.blocked !== "conflict") return;
    this.blocked = null;
    this.conflict = null;
    this.force = true;
    // Make sure something is written even if this screen had no changes.
    this.lastWrittenAt = -Infinity;
    this.schedule(0);
  }

  // ---- End Game ---------------------------------------------------------

  /** Write any pending change now, then stop autosaving (results screen). */
  async pauseAndFlush(): Promise<void> {
    this.clearDebounce();
    if (this.canWrite() && this.isDirty() && !isOffline()) await this.run();
    else if (this.inFlight) await this.inFlight;
    this.paused = true;
    this.clearTimers();
    this.emit();
  }

  /**
   * End Game: get the final numbers into the cloud copy and make sure no
   * other device has changed or ended the game, then stop autosaving.
   *
   *  - "ok": safe to save the finished game.
   *  - "conflict": another device got there first; the prompt is showing.
   *  - "unreachable": couldn't check. Nothing should be finalized blind.
   */
  async prepareFinalize(): Promise<"ok" | "conflict" | "unreachable"> {
    if (this.blocked === "conflict") {
      this.reprompt();
      return "conflict";
    }
    const run = ++this.finalizeRun;
    // A write already in flight may predate the last cash-out, so keep going
    // until nothing is left to send (bounded: a dead connection gives up).
    for (let i = 0; i < 3 && this.canWrite() && !isOffline(); i++) {
      if (!this.isDirty() && !this.inFlight) break;
      this.clearDebounce();
      await (this.isDirty() ? this.run() : this.inFlight);
    }
    // save() may have changed this while we waited (TS can't see that).
    const blocked = this.blocked as Blocked | null;
    if (blocked === "conflict") return "conflict";
    if (!blocked) {
      if (isOffline() || this.isDirty()) return "unreachable";
      let remote: LiveGameRemoteMeta | null;
      try {
        remote = await fetchLiveGameMeta(this.client, this.gameId);
      } catch {
        return "unreachable";
      }
      const reason = this.latest ? this.detectConflict(remote, this.latest) : null;
      if (reason) {
        await this.raiseConflict(reason);
        return "conflict";
      }
    }
    if (run !== this.finalizeRun) return "unreachable";
    this.paused = true;
    this.clearTimers();
    this.emit();
    return "ok";
  }

  /** Back to the table (or the finalize failed): autosave again. */
  resume(): void {
    this.finalizeRun++;
    this.paused = false;
    this.pendingDelete = false;
    if (this.isDirty()) this.schedule(this.debounceMs);
    this.emit();
  }

  /**
   * The finalized game is safely in `games`: drop the live row. If the user
   * already went back to the table the game is live again, so keep it. A
   * failed delete is retried when the connection comes back.
   */
  async discardRemote(): Promise<void> {
    if (!this.paused) return;
    if (this.inFlight) await this.inFlight.catch(() => {});
    // Whatever is on screen now counts as handled; only a new change after
    // "Back to Table" should recreate the row.
    this.lastWrittenAt = Math.max(this.lastWrittenAt, stampOf(this.latest));
    try {
      await deleteLiveGame(this.client, this.gameId);
      this.remoteMs = null;
      this.remoteVersion = null;
      this.rememberBase();
      this.pendingDelete = false;
      notifyLiveGamesChanged();
    } catch {
      this.pendingDelete = true;
    }
    this.emit();
  }

  // ---- internals --------------------------------------------------------

  private isDirty(): boolean {
    return !!this.latest && stampOf(this.latest) > this.lastWrittenAt;
  }

  private canWrite(): boolean {
    return this.ready && !this.paused && !this.blocked;
  }

  private clearDebounce(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = null;
  }

  private clearTimers(): void {
    this.clearDebounce();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private schedule(delay: number): void {
    if (!this.started || !this.canWrite()) {
      this.emit();
      return;
    }
    this.clearDebounce();
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.run();
    }, delay);
    this.emit();
  }

  private run(): Promise<void> {
    if (this.inFlight) {
      this.rerun = true;
      return this.inFlight;
    }
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    this.inFlight = this.save().finally(() => {
      this.inFlight = null;
      if (this.rerun) {
        this.rerun = false;
        if (this.isDirty()) this.schedule(0);
      }
    });
    return this.inFlight;
  }

  private detectConflict(
    remote: LiveGameRemoteMeta | null,
    snap: LiveGameSnapshot,
  ): LiveSyncConflictReason | null {
    if (!remote) {
      // A row this tab had synced is gone: ended or discarded elsewhere.
      return this.baselineKnown && this.remoteMs !== null ? "ended-elsewhere" : null;
    }
    if (remote.deviceId === this.deviceId) return null;
    if (this.remoteMs !== null && remote.updatedAtMs === this.remoteMs) return null;
    if (!this.baselineKnown) {
      // First contact (cloud was unreachable when the game opened): the
      // newer copy wins; only ask if the cloud's is newer.
      return remote.updatedAtMs > stampOf(snap) ? "changed-elsewhere" : null;
    }
    return "changed-elsewhere";
  }

  private async save(): Promise<void> {
    const snap = this.latest;
    if (!snap || !this.isDirty() || !this.canWrite()) {
      this.emit();
      return;
    }
    if (isOffline()) {
      this.emit();
      return;
    }
    this.saving = true;
    this.emit();
    try {
      const { data } = await this.client.auth.getSession();
      const session = data.session;
      this.token = session?.access_token ?? null;
      if (!session) {
        this.blocked = "signed-out";
        return;
      }

      const remote = await fetchLiveGameMeta(this.client, this.gameId);
      if (!this.force) {
        const reason = this.detectConflict(remote, snap);
        if (reason) {
          await this.raiseConflict(reason);
          return;
        }
        if (remote?.deviceId === this.deviceId) {
          // Our own write, possibly one whose reply never arrived (screen
          // locked mid-request): it's not a conflict, just catch up with it.
          this.remoteMs = remote.updatedAtMs;
          this.remoteVersion = remote.version;
        }
      }
      // The game may have been paused (End Game) or adopted while we waited.
      if (!this.canWrite() || (this.latest !== snap && !this.isDirty())) return;

      // The probe above catches most conflicts, but it and this write are
      // still two separate round trips — another device can land a write in
      // between. saveLiveGameCas closes that gap with an atomic
      // check-and-write; expectedVersion mirrors `force`'s existing meaning
      // ("Keep mine" / a brand-new row = unconditional overwrite).
      const expectedVersion = this.force ? null : this.remoteVersion;
      const cas = await saveLiveGameCas(this.client, this.gameId, snap, this.deviceId, expectedVersion);
      const stamp = stampOf(snap);

      if (cas === "missing-rpc") {
        // Migration not applied yet: behave exactly as before.
        await upsertLiveGame(this.client, this.gameId, snap, this.deviceId);
        this.lastWrittenAt = Math.max(this.lastWrittenAt, stamp);
        this.remoteMs = stamp;
        this.baselineKnown = true;
        this.force = false;
        this.retryCount = 0;
        this.pendingDelete = false;
        this.lastSavedAt = Date.now();
        if (!remote) notifyLiveGamesChanged();
      } else if (cas.ok) {
        this.lastWrittenAt = Math.max(this.lastWrittenAt, stamp);
        this.remoteMs = cas.row?.updatedAtMs ?? stamp;
        this.remoteVersion = cas.row?.version ?? null;
        this.baselineKnown = true;
        this.diverged = false;
        this.shared = snap;
        this.rememberBase();
        this.force = false;
        this.retryCount = 0;
        this.pendingDelete = false;
        this.lastSavedAt = Date.now();
        if (!remote) notifyLiveGamesChanged();
      } else {
        // The race this task exists to close: another device's write landed
        // between the probe above and this write, so the database rejected
        // ours. Treat it exactly like detectConflict's result, but first
        // adopt the row's current (updated_at, version) as the new baseline
        // so the next attempt ("Keep mine" or a resync) isn't working off a
        // stale one.
        if (cas.row) {
          this.remoteMs = cas.row.updatedAtMs;
          this.remoteVersion = cas.row.version;
        }
        // Lost the race to this tab's own exit save: still dirty, so the
        // `finally` below simply tries again with the new version.
        if (cas.row?.deviceId === this.deviceId) return;
        this.blocked = "conflict";
        // The CAS RPC already returns the full current row — no extra
        // fetch needed here, unlike the probe path above.
        this.conflict = {
          reason: cas.row ? "changed-elsewhere" : "ended-elsewhere",
          remoteState: cas.row?.state ?? null,
        };
        this.saving = false;
        this.emit();
        this.conflictHandler?.(this.conflict);
        return;
      }
    } catch (err) {
      this.handleError(err);
    } finally {
      this.saving = false;
      if (this.isDirty() && this.canWrite() && !this.retryTimer) {
        this.schedule(this.debounceMs);
      }
      this.emit();
    }
  }

  private handleError(err: unknown): void {
    if (isPermissionError(err)) {
      this.blocked = "forbidden";
      return;
    }
    if (isMissingTableError(err)) {
      this.blocked = "unavailable";
      return;
    }
    if (isOffline()) return; // the `online` listener picks it up
    console.warn("[live-sync] cloud save failed, will retry:", err);
    this.retryCount += 1;
    const delay = Math.min(MAX_RETRY_MS, 4000 * 2 ** (this.retryCount - 1));
    if (!this.started) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.run();
    }, delay);
  }

  private handleOnline = (): void => {
    if (this.pendingDelete && this.paused) void this.discardRemote();
    if (this.isDirty() && this.canWrite()) {
      this.retryCount = 0;
      if (this.retryTimer) clearTimeout(this.retryTimer);
      this.retryTimer = null;
      this.schedule(0);
    } else {
      void this.checkRemote();
    }
    this.emit();
  };

  private handleOffline = (): void => {
    this.emit();
  };

  private handleVisibility = (): void => {
    if (document.visibilityState !== "visible") return;
    if (this.isDirty() && this.canWrite()) this.schedule(0);
    else void this.checkRemote();
  };

  /**
   * Coming back to the tab with nothing unsaved: has another device changed
   * the game meanwhile? If so, ask (never silently swap the screen mid-game).
   */
  private async checkRemote(): Promise<void> {
    if (!this.canWrite() || !this.baselineKnown || this.isDirty() || this.inFlight) return;
    if (isOffline() || !this.latest) return;
    let remote: LiveGameRemoteMeta | null;
    try {
      remote = await fetchLiveGameMeta(this.client, this.gameId);
    } catch {
      return;
    }
    if (!this.canWrite() || this.isDirty() || !this.latest) return;
    const reason = this.detectConflict(remote, this.latest);
    if (!reason) {
      this.diverged = false;
      return;
    }
    await this.raiseConflict(reason, true);
  }

  /** Stop saving and ask the host which copy to keep. */
  private async raiseConflict(reason: LiveSyncConflictReason, idle = false): Promise<void> {
    this.blocked = "conflict";
    // Meta has no `state`; fetch the full row so the prompt can list
    // per-player differences. Best effort — a failed fetch still surfaces the
    // conflict, just without a diff.
    let remoteState: LiveGameSnapshot | null = null;
    try {
      remoteState = (await fetchLiveGame(this.client, this.gameId))?.state ?? null;
    } catch {
      // Ignored — see comment above.
    }
    // Something may have been tapped while that was fetched.
    this.conflict = { reason, remoteState, idle: idle && !this.isDirty() };
    this.saving = false;
    this.emit();
    this.conflictHandler?.(this.conflict);
  }
}

// =========================================================================
// 3. Resume from anywhere
// =========================================================================

const adminCache = new Map<string, Promise<boolean>>();

async function lookupResumableCloudGame(client: SupabaseClient): Promise<string | null> {
  try {
    const { data } = await client.auth.getSession();
    const user = data.session?.user;
    if (!user) return null;
    let admin = adminCache.get(user.id);
    if (!admin) {
      admin = isAdminDb(client, user.email).catch(() => false);
      adminCache.set(user.id, admin);
    }
    if (!(await admin)) return null;
    const game = await fetchActiveLiveGame(client);
    return game?.id ?? null;
  } catch {
    return null;
  }
}

const REFRESH_THROTTLE_MS = 15_000;

/**
 * Live game to offer "Resume Live Session" / the LIVE badge for: this tab's
 * sessionStorage pointer when it has one, otherwise (admins only) the newest
 * running game in the cloud, so a new tab, a phone, or an iOS relaunch can
 * find its way back. Re-checks on focus, reconnect, sign-in/out and when this
 * tab creates or deletes a live row. SSR-safe: null until mounted.
 */
export function useResumableLiveGameId(): string | null {
  const sessionId = useLiveGameId();
  const [cloudId, setCloudId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let lastRun = 0;
    const client = createSupabaseBrowserClient();

    const refresh = async (force: boolean) => {
      const now = Date.now();
      if (!force && now - lastRun < REFRESH_THROTTLE_MS) return;
      lastRun = now;
      const id = await lookupResumableCloudGame(client);
      if (!cancelled) setCloudId(id);
    };

    void refresh(true);
    const onFocus = () => void refresh(false);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh(false);
    };
    const onChanged = () => void refresh(true);

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onChanged);
    window.addEventListener(LIVE_GAMES_EVENT, onChanged);
    const { data } = client.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        if (!cancelled) setCloudId(null);
      } else if (event === "SIGNED_IN") {
        void refresh(false);
      }
    });

    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onChanged);
      window.removeEventListener(LIVE_GAMES_EVENT, onChanged);
      data.subscription.unsubscribe();
    };
  }, []);

  return sessionId ?? cloudId;
}
