import type { LiveGameSnapshot } from "@/lib/live-game-store";

// Shared shapes for the live game screen. The `_live` folder is private to
// this route (Next.js doesn't turn underscore folders into URLs).

export type PlayerState = {
  name: string;
  avatar_url?: string;
  buyIn: number;
  foodSpend: number;
  cashOut: number | null;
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

// £25 is the group's usual buy-in and rebuy.
export const REBUY_PRESETS = [10, 25, 50];

export function calculateSessionDuration(events: { type: string; ts: Date | string }[]): number {
  const startEvent = events.find((e) => e.type === "start");
  const startedAt = startEvent ? new Date(startEvent.ts).getTime() : Date.now();
  return Math.max(1, Math.round((Date.now() - startedAt) / 60_000));
}

export function formatSessionTime(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}
