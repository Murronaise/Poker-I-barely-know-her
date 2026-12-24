// A second, durable pointer to the active live game, separate from
// live-game-store.ts's sessionStorage-backed `liveGameId`.
//
// Why a separate copy: the offline page's "Resume live game" button has to
// work after the app was fully closed and relaunched on bad signal (the
// backlog's iPhone-PWA scenario) — a full relaunch of a standalone PWA
// typically gets a fresh WKWebView session, which plausibly loses
// sessionStorage. localStorage survives that. This module intentionally
// does NOT touch live-game-store.ts's key, staleness window, or behavior —
// it's just mirrored alongside it at the two places that know the game's
// lifecycle (NavBar on landing on a live game URL, LiveGameBoard when a
// game actually ends).

import { inGroup, isGroupCode } from "@/lib/groups/address";
import { codeHere } from "@/lib/groups/here";

// One for the whole phone, whichever group it was in: `id|started|group`.
const KEY = "offlineResumeLiveGameId";
// Same reasoning as live-game-store.ts's STALE_AFTER_MS: long enough to
// cover a realistic single session (including a midnight rollover), short
// enough that an abandoned game eventually stops being offered.
const STALE_AFTER_MS = 18 * 60 * 60 * 1000;

function parse(stored: string | null): { id: string; startedAt: number; code: string | null } | null {
  if (!stored) return null;
  const [id, raw, code] = stored.split("|");
  if (!id) return null;
  const startedAt = Number(raw);
  if (!Number.isFinite(startedAt) || startedAt <= 0) return null;
  return { id, startedAt, code: isGroupCode(code) ? code : null };
}

function isStale(startedAt: number): boolean {
  return Date.now() - startedAt > STALE_AFTER_MS;
}

/**
 * Stash the game id with a start timestamp, mirroring setLiveGameId's own
 * "keep the original start time on repeat calls" behavior so the staleness
 * window doesn't reset just because the user navigated away and back.
 */
export function setOfflineResumeGameId(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const existing = parse(localStorage.getItem(KEY));
    const startedAt = existing?.id === id ? existing.startedAt : Date.now();
    localStorage.setItem(KEY, [id, startedAt, codeHere()].filter((x) => x !== null).join("|"));
  } catch {
    // Quota / private mode — nothing to fall back to here, just drop it.
  }
}

/** Wipe the stored pointer — call when a game actually ends. */
export function clearOfflineResumeGameId(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

/** The table that was open, if it's still inside the window. */
function fresh(): { id: string; code: string | null } | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = parse(localStorage.getItem(KEY));
    if (!parsed) return null;
    if (isStale(parsed.startedAt)) {
      localStorage.removeItem(KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const getOfflineResumeGameIdIfFresh = (): string | null => fresh()?.id ?? null;

/** Where that table is, in its own group. */
export function getOfflineResumePath(): string | null {
  const table = fresh();
  return table && inGroup(table.code, `/games/${encodeURIComponent(table.id)}`);
}
