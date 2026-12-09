// Remembers the setup of the last game started from the Create Game page so
// "Same as last time" can refill the form in one tap. Per-browser only.

import { parseScheduleConfig, type ScheduleConfig } from "./blind-schedule";

export type LastGameSetup = {
  players: string[];
  sb: number;
  bb: number;
  timer: number;
  buyIn: number;
  venue: string;
  /**
   * Blind schedule choice (src/lib/blind-schedule.ts). Missing on setups
   * saved by older builds, which means "off".
   */
  schedule?: ScheduleConfig;
};

const KEY = "pt:lastGameSetup";

export function getLastGameSetup(): LastGameSetup | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<LastGameSetup>;
    if (
      !Array.isArray(v.players) ||
      v.players.length === 0 ||
      !v.players.every((p) => typeof p === "string") ||
      typeof v.sb !== "number" ||
      typeof v.bb !== "number" ||
      typeof v.timer !== "number" ||
      typeof v.venue !== "string"
    ) {
      return null;
    }
    return {
      players: v.players,
      sb: v.sb,
      bb: v.bb,
      timer: v.timer,
      buyIn: typeof v.buyIn === "number" ? v.buyIn : 0,
      venue: v.venue,
      ...(v.schedule !== undefined && parseScheduleConfig(v.schedule)
        ? { schedule: parseScheduleConfig(v.schedule)! }
        : {}),
    };
  } catch {
    return null;
  }
}

export function saveLastGameSetup(setup: LastGameSetup): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(setup));
  } catch {
    // ignore quota / private mode
  }
}

/** Best-effort parse of a historical blinds string like "£0.10/£0.20". */
export function parseBlinds(s: string): { sb: number; bb: number } | null {
  const m = s.match(/(\d+(?:\.\d+)?)\s*\/\s*£?\s*(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const sb = parseFloat(m[1]);
  const bb = parseFloat(m[2]);
  return sb > 0 && bb > sb ? { sb, bb } : null;
}
