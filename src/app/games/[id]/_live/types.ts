import type { LiveGameSnapshot } from "@/lib/live-game-store";

// Shared shapes for the live game screen. The `_live` folder is private to
// this route (Next.js doesn't turn underscore folders into URLs).

export type PlayerState = {
  name: string;
  avatar_url?: string;
  buyIn: number;
  foodSpend: number;
  cashOut: number | null;
  /** One-night guest (no account, no lifetime stats): see src/lib/guests.ts. */
  guest?: boolean;
};

export type GameEvent = {
  id: number;
  type: LiveGameSnapshot["events"][number]["type"];
  player?: string;
  amount?: number;
  /** On an "undo" event that corrects another: that event's id (see corrections.ts). */
  reverts?: number;
  /** With `reverts`: the signed change to the original amount. Absent means a full reversal. */
  delta?: number;
  label: string;
  ts: Date;
};

export type KnownPlayer = { name: string; avatar_url?: string };

// £25 is the group's usual buy-in and rebuy. Fallback when the night has no
// configured buy-in (see `rebuyPresetsFor`).
export const REBUY_PRESETS = [10, 25, 50];

/**
 * Rebuy chip amounts for the night: half / full / double the buy-in,
 * rounded to the nearest 50p (or nearest £1 from £20 up), so a £25 buy-in
 * offers 12.50 / 25 / 50 rather than oddly precise pence.
 * Falls back to `REBUY_PRESETS` when the game has no buy-in configured
 * (`buyIn` is 0 or missing) so a game created without one still gets
 * sensible rebuy chips instead of £0/£0/£0.
 */
export function rebuyPresetsFor(buyIn: number): number[] {
  if (!Number.isFinite(buyIn) || buyIn <= 0) return REBUY_PRESETS;
  const round = (n: number) => {
    const step = n < 20 ? 0.5 : 1;
    return Math.max(step, Math.round(n / step) * step);
  };
  return [round(buyIn / 2), round(buyIn), round(buyIn * 2)];
}

/** Minutes from the first deal to `end`. */
export function calculateSessionDuration(events: { type: string; ts: Date | string }[], end = Date.now()): number {
  const startEvent = events.find((e) => e.type === "start");
  const startedAt = startEvent ? new Date(startEvent.ts).getTime() : end;
  return Math.max(1, Math.round((end - startedAt) / 60_000));
}

export function formatSessionTime(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}
