// "Remind me tomorrow" for the Home "You owe X" chip. The snooze is just a
// timestamp kept in this device's localStorage: nothing server-side.

import { keyHere } from "@/lib/groups/kept";

const KEY_PREFIX = "poker-tracker:oweChipSnoozedUntil:";

/** Start of the next day (00:00 local time) after `now`. */
export function tomorrowStart(now: Date = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
}

/** True while the snooze is still running. A missing/garbled value is "not snoozed". */
export function isSnoozed(until: number | null, now: number = Date.now()): boolean {
  return until !== null && Number.isFinite(until) && now < until;
}

export function loadSnoozedUntil(userId: string): number | null {
  try {
    const raw = localStorage.getItem(keyHere(KEY_PREFIX + userId));
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null; // private mode etc.: behave as not snoozed
  }
}

export function saveSnoozedUntil(userId: string, until: number): void {
  try {
    localStorage.setItem(keyHere(KEY_PREFIX + userId), String(until));
  } catch {
    // Storage unavailable: the in-memory snooze still lasts until page reload.
  }
}
