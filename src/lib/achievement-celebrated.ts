// Remembers which achievement unlocks this device has already celebrated, so
// the confetti-and-chips burst plays once per unlock and not on every visit.
// Just a small list in localStorage: nothing server-side.

const KEY = "poker-tracker:celebratedUnlocks";
const MAX_KEPT = 200;

/** One key per unlock: the game, the player and the achievement. */
export function unlockKey(gameId: string, player: string, achievementId: string): string {
  return `${gameId}:${player.toLowerCase()}:${achievementId}`;
}

export function loadCelebrated(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return []; // private mode / garbled value: treat as nothing celebrated yet
  }
}

/** Keys from `keys` not yet celebrated on this device. */
export function uncelebrated(keys: string[], seen: string[] = loadCelebrated()): string[] {
  const set = new Set(seen);
  return keys.filter((k) => !set.has(k));
}

export function markCelebrated(keys: string[]): void {
  try {
    const next = [...loadCelebrated(), ...keys].slice(-MAX_KEPT);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage unavailable: worst case the burst replays next visit
  }
}
