"use client";

// Tracks the currently-active live game session in sessionStorage so:
//   - the navbar's LIVE badge and "Resume Live Session" CTA find their way
//     back to the in-progress game after a navigation;
//   - a hard refresh mid-game restores the spreadsheet (buy-ins, busts,
//     rebuys, events, timer) instead of resetting to URL params.
//
// The pointer is `<gameId>|<startTimestampMs>`. We treat anything older
// than `STALE_AFTER_MS` as a forgotten session so the CTA doesn't haunt
// future loads — but the window is wide enough to survive a midnight
// rollover, which the old date-string check tripped on for marathon games.

import { useSyncExternalStore } from "react";
import { setSessionItem } from "./use-hydration";
import { parseSeatDraw, type SeatDraw } from "./seat-draw";
import { parseChipCountState, type ChipCountState } from "./chip-count";
import { parseScheduleState, type BlindScheduleState } from "./blind-schedule";
import { parseTableLook, type TableLook } from "./table-looks";
import { parseTournament, type TournamentState } from "./tournament";
import { parsePoints, type PointsState } from "./points-night";
import { keyHere } from "@/lib/groups/kept";

const KEY = "liveGameId";
const STATE_KEY_PREFIX = "liveGameState:";
const SESSION_EVENT = "poker-tracker:sessionstorage";
// 18 hours covers any realistic single session and survives a midnight
// rollover that the old todayIso() check killed. Long enough to be useful,
// short enough that an abandoned game eventually clears itself.
const STALE_AFTER_MS = 18 * 60 * 60 * 1000;

// Reserved /games/<seg> children that aren't real live-game ids. If one of
// these slipped through the navbar's URL-watcher in an older build it still
// lives in sessionStorage today; we drop it on read so the dashboard doesn't
// keep showing "Join Live Game" linking to /games/poll.
const RESERVED_IDS = new Set(["create", "poll", "history", "points"]);

function parse(stored: string | null): { id: string; startedAt: number } | null {
  if (!stored) return null;
  const [id, raw] = stored.split("|");
  if (!id) return null;
  if (RESERVED_IDS.has(id)) return null;
  const startedAt = Number(raw);
  // Older builds stored a YYYY-MM-DD date string here. We can't recover the
  // exact start time so treat them as stale — a one-time blip rather than
  // silently keeping a possibly-day-old session alive.
  if (!Number.isFinite(startedAt) || startedAt <= 0) return null;
  return { id, startedAt };
}

function isStale(startedAt: number): boolean {
  return Date.now() - startedAt > STALE_AFTER_MS;
}

/**
 * Stash the game id with a start timestamp. Calling repeatedly for the same
 * id keeps the original start time so the staleness window doesn't reset
 * just because the user navigated away and back.
 */
export function setLiveGameId(id: string): void {
  if (typeof window === "undefined") return;
  const existing = parse(sessionStorage.getItem(keyHere(KEY)));
  const startedAt = existing?.id === id ? existing.startedAt : Date.now();
  setSessionItem(keyHere(KEY), `${id}|${startedAt}`);
}

/** Wipe the stored live game id AND its saved snapshot. */
export function clearLiveGameId(): void {
  if (typeof window !== "undefined") {
    const parsed = parse(sessionStorage.getItem(keyHere(KEY)));
    if (parsed) clearLiveGameState(parsed.id);
  }
  setSessionItem(keyHere(KEY), null);
}

/** Imperative read — returns the id only if it's still inside the window. */
export function getLiveGameIdIfFresh(): string | null {
  if (typeof window === "undefined") return null;
  const parsed = parse(sessionStorage.getItem(keyHere(KEY)));
  if (!parsed) return null;
  if (isStale(parsed.startedAt)) {
    setSessionItem(keyHere(KEY), null);
    clearLiveGameState(parsed.id);
    return null;
  }
  return parsed.id;
}

const subscribeStorage = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(SESSION_EVENT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(SESSION_EVENT, cb);
  };
};

const ssrNullSnapshot = () => null;

/**
 * Reactive hook returning the live game id only when it's still fresh.
 * Stale entries are cleared as a side-effect on read.
 */
export function useLiveGameId(): string | null {
  const raw = useSyncExternalStore(
    subscribeStorage,
    () => sessionStorage.getItem(keyHere(KEY)),
    ssrNullSnapshot,
  );
  const parsed = parse(raw);
  if (!parsed) return null;
  if (isStale(parsed.startedAt)) {
    if (typeof window !== "undefined") {
      const staleId = parsed.id;
      queueMicrotask(() => {
        setSessionItem(keyHere(KEY), null);
        clearLiveGameState(staleId);
      });
    }
    return null;
  }
  return parsed.id;
}

// =========================================================================
// Live game state snapshot — restores the spreadsheet after a refresh.
// =========================================================================

/**
 * Shape persisted for an in-progress game: to sessionStorage on every change
 * and to Supabase `live_games.state` by the cloud autosave (live-games-db.ts).
 */
export type LiveGameSnapshot = {
  /**
   * Snapshot format version. v2 added `updatedAt` and `meta`; v3 added
   * `seating`, `chips` and the "seats" event. Every addition is optional, so
   * v1 / v2 snapshots written by older builds still load: readers pass them
   * through `migrateLiveGameSnapshot`, which brings them up to v3.
   */
  v: 1 | 2 | 3;
  /**
   * Epoch ms of the last change to the game. Used to pick the newer of the
   * local and cloud copies on restore, and to tell whether there are changes
   * the cloud hasn't seen yet. Missing on v1 snapshots.
   */
  updatedAt?: number;
  /**
   * Set-up details that otherwise only live in the URL query string, so a
   * game restored on another device (opened as a bare `/games/<id>`) still
   * finalizes with the right venue.
   */
  meta?: {
    venue?: string;
    /**
     * The night's starting buy-in (from the create form's `?buyin=` query),
     * carried the same way `venue` is so a game resumed on another device
     * (opened as a bare `/games/<id>`, no query string) still derives its
     * rebuy chip amounts from the right buy-in instead of falling back to
     * the generic presets. Absent/0 when the night has no configured buy-in.
     */
    defaultBuyIn?: number;
    /**
     * Admin "test game": runs the full live flow but is never written to
     * `games` / `game_players`, so it can't reach stats, leaderboards,
     * history, recaps or settlements. See src/lib/test-games.ts.
     */
    test?: boolean;
    /** Epoch ms the test game was ended (results screen reached). */
    testEndedAt?: number;
    /**
     * Set when the host went Back to Table AFTER the game was saved. Without
     * it, a live copy of a game that's already in `games` is treated as a
     * leftover and never opened as a table again.
     */
    reopened?: boolean;
    /**
     * Set while the host has the End Game list open. Chips are saved as
     * they're typed, so without it a TV would announce everyone leaving one
     * by one. Never read back into the table.
     */
    counting?: boolean;
  };
  players: {
    name: string;
    avatar_url?: string;
    buyIn: number;
    foodSpend: number;
    cashOut: number | null;
    /** One-night guest (M1): saved to `game_players.is_guest` on End Game. Optional, so older snapshots load. */
    guest?: boolean;
  }[];
  events: {
    id: number;
    /** "join": a player added part way through, `amount` = their buy-in. */
    /** "seats": the host drew seats (v3+). */
    /** "exchange": a confirmed chip-count exchange request (v3+, see chip-requests.ts). */
    /** "hand": the host picked tonight's Hand of the Night (v3+, see hand-of-the-night.ts). */
    type: "rebuy" | "bust" | "level" | "undo" | "start" | "buyin" | "join" | "seats" | "exchange" | "hand";
    player?: string;
    amount?: number;
    /**
     * Set on an "undo" event that corrects an earlier event: the id of the
     * event it reverses or adjusts (v3, optional). Without `delta` it
     * reverses that event completely; with `delta` it changes the original
     * amount by that (signed) much. Older readers just see a plain undo.
     */
    reverts?: number;
    delta?: number;
    label: string;
    /** ISO string — Date objects don't round-trip through JSON cleanly. */
    ts: string;
  }[];
  /**
   * The blind timer runs off the wall clock, not counted ticks, so it stays
   * right while the phone screen is off or the tab is in the background.
   *
   *  - Running: `endsAt` is the epoch ms the level ends; the time left is
   *    always `endsAt - now`. `isRunning` is true.
   *  - Paused: `endsAt` is null and `remainingMs` holds what was left.
   *
   * `timeLeft` (whole seconds, as of `updatedAt`) is kept for older builds
   * and readers that only show a static value. Snapshots written before
   * `endsAt` existed were always saved paused and restore from `timeLeft`.
   */
  timer: {
    maxTime: number;
    timeLeft: number;
    isRunning: boolean;
    /**
     * Epoch ms (host clock) when the current level ends, set only while the
     * clock is running; null or missing when paused. The host restores a
     * running level from it, and the spectator view (live-spectator.ts) runs
     * its clock from it between saves.
     */
    endsAt?: number | null;
    remainingMs?: number;
  };
  blinds: {
    smallBlind: number;
    bigBlind: number;
    blindLevel: number;
  };
  /** Latest seat draw (src/lib/seat-draw.ts). v3+, absent until drawn. */
  seating?: SeatDraw;
  /**
   * Chip-counter state: this game's chip values and each player's counted
   * chips (src/lib/chip-count.ts). v3+, absent until the counter is used.
   */
  chips?: ChipCountState;
  /**
   * Blind schedule (src/lib/blind-schedule.ts): the planned levels and which
   * one is on the clock. Optional and additive within v3 — absent for games
   * without a schedule and for snapshots from older builds, which keep the
   * manual "advance level" flow. When present, `blinds` and `timer` still
   * describe the current level, so readers that ignore it stay correct.
   */
  schedule?: BlindScheduleState;
  /**
   * The felt, card backs and special night the host picked
   * (src/lib/table-looks.ts). Optional and additive within v3: absent for
   * games from older builds, which get the look a new game would start with.
   */
  look?: TableLook;
  /**
   * Set when the night is a tournament (src/lib/tournament.ts). Blinds are
   * then in chips, and the players' buy-ins and cash-outs are kept in step
   * with it. Optional and additive within v3.
   */
  tournament?: TournamentState;
  /**
   * Set when the night is for points, not money (src/lib/points-night.ts).
   * Blinds are then in chips, and every buy-in is 0. Optional and additive
   * within v3.
   */
  points?: PointsState;
};

/** The version this build writes. */
export const LIVE_GAME_SNAPSHOT_VERSION = 3 as const;

/**
 * Bring a snapshot from any supported version up to the current one. v1 and
 * v2 just gain the version number (the v3 fields are optional); malformed
 * v3 extras are dropped rather than crashing the board.
 */
export function migrateLiveGameSnapshot(s: LiveGameSnapshot): LiveGameSnapshot {
  const { seating, chips, schedule, look, points, tournament, ...rest } = s;
  const out: LiveGameSnapshot = { ...rest, v: LIVE_GAME_SNAPSHOT_VERSION };
  const seat = seating === undefined ? null : parseSeatDraw(seating);
  if (seat) out.seating = seat;
  const chipState = chips === undefined ? null : parseChipCountState(chips);
  if (chipState) out.chips = chipState;
  const sched = schedule === undefined ? null : parseScheduleState(schedule);
  if (sched) out.schedule = sched;
  const tableLook = parseTableLook(look);
  if (tableLook) out.look = tableLook;
  const cup = parseTournament(tournament);
  if (cup) out.tournament = cup;
  const forPoints = parsePoints(points);
  if (forPoints) out.points = forPoints;
  return out;
}

/**
 * The log with the latest first, for the watch page and the TV. The table keeps
 * it that way round, so turning it over again shows the start of the night
 * forever: sort by id instead of trusting the order.
 */
export function newestFirst<E extends { id: number }>(events: readonly E[]): E[] {
  return [...events].sort((a, b) => b.id - a.id);
}

/** True for an admin test game (see `meta.test`). */
export function isTestSnapshot(s: LiveGameSnapshot | null | undefined): boolean {
  return s?.meta?.test === true;
}

function stateKey(id: string): string {
  return keyHere(`${STATE_KEY_PREFIX}${id}`);
}

/**
 * Structural check for a snapshot read back from storage or the cloud. Not
 * exhaustive: it guards against a corrupt or foreign blob crashing the live
 * page, not against a hand-crafted one.
 */
export function isLiveGameSnapshot(value: unknown): value is LiveGameSnapshot {
  if (!value || typeof value !== "object") return false;
  const s = value as Partial<LiveGameSnapshot>;
  return (
    (s.v === 1 || s.v === 2 || s.v === 3) &&
    Array.isArray(s.players) &&
    Array.isArray(s.events) &&
    !!s.timer &&
    typeof s.timer === "object" &&
    !!s.blinds &&
    typeof s.blinds === "object"
  );
}

export function saveLiveGameState(id: string, snapshot: LiveGameSnapshot): void {
  if (typeof window === "undefined") return;
  // Two copies: this tab's own, and one that's still there if the phone closes
  // the app, which matters when there's no signal to get it back from.
  const raw = JSON.stringify(snapshot);
  for (const store of [sessionStorage, localStorage]) {
    try {
      store.setItem(stateKey(id), raw);
    } catch {
      // Quota / private mode — silently drop the snapshot rather than break
      // the game.
    }
  }
}

export function loadLiveGameState(id: string): LiveGameSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const mine = sessionStorage.getItem(stateKey(id));
    const raw = mine ?? localStorage.getItem(stateKey(id));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isLiveGameSnapshot(parsed)) return null;
    // A night left behind days ago isn't brought back.
    if (mine === null && isStale(parsed.updatedAt ?? 0)) {
      clearLiveGameState(id);
      return null;
    }
    return migrateLiveGameSnapshot(parsed);
  } catch {
    return null;
  }
}

/**
 * The cloud copy this tab last matched: the row's `version` and `updated_at`.
 * Kept beside the snapshot so a reload can still tell "I have edits the cloud
 * hasn't seen" and "another device has saved since" apart.
 */
export type LiveGameSyncBase = { version: number | null; updatedAtMs: number };

const SYNC_KEY_PREFIX = "liveGameSync:";

export function saveLiveGameSyncBase(id: string, base: LiveGameSyncBase | null): void {
  if (typeof window === "undefined") return;
  try {
    for (const store of [sessionStorage, localStorage]) {
      if (base) store.setItem(keyHere(`${SYNC_KEY_PREFIX}${id}`), JSON.stringify(base));
      else store.removeItem(keyHere(`${SYNC_KEY_PREFIX}${id}`));
    }
  } catch {
    // Same as saveLiveGameState: never break the game over storage.
  }
}

export function loadLiveGameSyncBase(id: string): LiveGameSyncBase | null {
  if (typeof window === "undefined") return null;
  try {
    // It goes with whichever copy of the table is used (see loadLiveGameState).
    const store = sessionStorage.getItem(stateKey(id)) === null ? localStorage : sessionStorage;
    const raw = store.getItem(keyHere(`${SYNC_KEY_PREFIX}${id}`));
    if (!raw) return null;
    const b = JSON.parse(raw) as Partial<LiveGameSyncBase> | null;
    if (!b || typeof b.updatedAtMs !== "number") return null;
    return { version: typeof b.version === "number" ? b.version : null, updatedAtMs: b.updatedAtMs };
  } catch {
    return null;
  }
}

export function clearLiveGameState(id: string): void {
  if (typeof window === "undefined") return;
  saveLiveGameSyncBase(id, null);
  try {
    sessionStorage.removeItem(stateKey(id));
    localStorage.removeItem(stateKey(id));
    // And any other night left behind, so they don't pile up.
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(STATE_KEY_PREFIX)) continue;
      const at = (JSON.parse(localStorage.getItem(key) ?? "null") as { updatedAt?: number } | null)?.updatedAt ?? 0;
      if (!isStale(at)) continue;
      localStorage.removeItem(key);
      localStorage.removeItem(SYNC_KEY_PREFIX + key.slice(STATE_KEY_PREFIX.length));
    }
  } catch {
    // ignore
  }
}
