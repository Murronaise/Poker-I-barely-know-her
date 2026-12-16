// Which nights this browser session has seen locked in, so a night that *becomes*
// locked can be told apart from one that already was (AN4's lock-in flourish).
//
// Held in memory only: it survives moving between pages in the app, not a reload.
// Written from effects and event handlers, never during a server render.

let locked: Set<string> | null = null; // null until the first successful read
const unplayed = new Set<string>(); // newly locked, flourish not shown yet

/** Record a full read of the locked dates. The first read is the baseline: nothing in it is "new". */
export function noteLockedDates(dates: Iterable<string>): void {
  const next = new Set(dates);
  if (locked) {
    for (const date of next) if (!locked.has(date)) unplayed.add(date);
  }
  for (const date of unplayed) if (!next.has(date)) unplayed.delete(date);
  locked = next;
}

/** One night locked while we watched (the admin pressed "Confirm this date"). */
export function noteLocked(date: string): void {
  noteLockedDates([...(locked ?? []), date]);
}

/** A night was cancelled: locking it again later counts as a new lock-in. */
export function noteUnlocked(date: string): void {
  locked?.delete(date);
  unplayed.delete(date);
}

export function finishLockIn(date: string): void {
  unplayed.delete(date);
}

/** A copy of the dates still waiting for their flourish. */
export function pendingLockIns(): Set<string> {
  return new Set(unplayed);
}

export function resetLockInMemory(): void {
  locked = null;
  unplayed.clear();
}
