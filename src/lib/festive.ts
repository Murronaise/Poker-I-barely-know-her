// When the festive look is on, and when it snows. The look itself is in
// src/components/festive.

import { isInvitePath } from "./invite-words";

/**
 * On from 1 December to the end of 1 January. UTC is UK time here: the clocks
 * don't change between October and March.
 */
export function isFestive(now: Date): boolean {
  const month = now.getUTCMonth();
  return month === 11 || (month === 0 && now.getUTCDate() === 1);
}

/** How long one snowfall lasts. The slowest flake lands just before the end. */
export const SNOW_SECONDS = 11;

const SNOW_GAP_MS = 30 * 60 * 1000;

/** It snows when the app is opened, and again only after half an hour. */
export function shouldSnow(lastSnowAt: number | null, now: number): boolean {
  return lastSnowAt === null || now - lastSnowAt >= SNOW_GAP_MS || lastSnowAt > now;
}

/** It never snows over a live table, or behind an invite, where it would be missed. */
export function isSnowFree(pathname: string): boolean {
  return isLiveTablePath(pathname) || isInvitePath(pathname);
}

/** The live table, and its watch and TV screens. */
export function isLiveTablePath(pathname: string): boolean {
  return /^\/games\/(?!(?:poll|create|history)(?:\/|$))[^/]+/.test(pathname);
}
