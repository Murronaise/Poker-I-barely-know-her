"use client";

// Shared pieces of the "game ticket" look used for past sessions: Home's
// Recent panel and the Past Sessions list on /games. Each session reads like
// a torn-off ticket: a date stub on the left, a dashed perforation, the
// winner in the middle, and the pot drawn as a little stack of cyan chips
// whose height is that night's pot against a reference pot.

import { ChipPile, pileHeight } from "@/components/ChipStackShape";

const MIN_CHIPS = 2;
const MAX_CHIPS = 7;
const CHIP_W = 30;
const CHIP_H = 5;
const STACK_SVG_H = Math.ceil(pileHeight(MAX_CHIPS, CHIP_H)) + 1;

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

export type DateStubParts = { day: string; month: string; weekday: string; year: string };

/** Split game-store's "1 May 2026" display date into stub parts. Computed in
 * UTC from the display string so server and client agree on the weekday. */
export function dateStub(date: string): DateStubParts | null {
  const m = /^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{4})$/.exec(date.trim());
  if (!m) return null;
  const monthIdx = MONTHS.indexOf(m[2].toUpperCase());
  if (monthIdx < 0) return null;
  const weekday = new Date(Date.UTC(Number(m[3]), monthIdx, Number(m[1]))).getUTCDay();
  return { day: m[1], month: MONTHS[monthIdx], weekday: WEEKDAYS[weekday], year: m[3] };
}

/** Chips in the pot stack: MIN_CHIPS..MAX_CHIPS, scaled to `pot / referencePot`. */
export function potChipCount(pot: number, referencePot: number): number {
  if (!(referencePot > 0)) return MIN_CHIPS;
  const ratio = Math.min(1, Math.max(0, pot / referencePot));
  return Math.max(MIN_CHIPS, Math.round(MIN_CHIPS + (MAX_CHIPS - MIN_CHIPS) * ratio));
}

export type SessionStory = { label: string; className: string } | null;

type Ranked = { net: number; cashOut: number };

/** One short "how it went" tag per night, so a list isn't identical shapes.
 * Close finishes beat runaways when both apply. `share` is the winner's
 * cash-out as a fraction of the pot. */
export function sessionStory(winner: Ranked | undefined, runnerUp: Ranked | undefined, share: number): SessionStory {
  if (!winner || !runnerUp || winner.net <= 0) return null;
  const margin = winner.net - runnerUp.net;
  if (margin <= Math.max(2, winner.net * 0.1)) {
    return { label: "Photo finish", className: "text-amber-300 border-amber-300/30 bg-amber-300/10" };
  }
  if (share >= 0.5 || (runnerUp.net > 0 && winner.net >= runnerUp.net * 3)) {
    return { label: "Runaway", className: "text-fuchsia-300 border-fuchsia-300/30 bg-fuchsia-300/10" };
  }
  return null;
}

/** Winner's cash-out as a 0..1 share of the pot. */
export function winnerShare(cashOut: number | undefined, pot: number): number {
  return cashOut !== undefined && pot > 0 ? Math.min(1, Math.max(0, cashOut / pot)) : 0;
}

/**
 * The ticket's date stub. `foot` picks the small line under the day: the
 * weekday (Home, where every game is recent) or the year (the full history,
 * which spans years). `latest` swaps the foot for a neon NEW tag.
 */
export function TicketDateStub({
  date,
  latest = false,
  foot = "weekday",
  className = "",
}: {
  date: string;
  latest?: boolean;
  foot?: "weekday" | "year";
  className?: string;
}) {
  const stub = dateStub(date);
  return (
    <div
      className={`relative flex shrink-0 flex-col items-center justify-center py-2 ${
        latest ? "bg-[#7DFF62]/[0.07]" : "bg-white/[0.025]"
      } ${className}`}
    >
      {stub ? (
        <>
          <span className={`text-xs font-black tracking-wider ${latest ? "text-[#7DFF62]" : "text-white/60"}`}>
            {stub.month}
          </span>
          <span className="text-[22px] leading-none font-black tabular-nums text-white my-0.5">{stub.day}</span>
          {latest ? (
            <span className="mt-0.5 rounded-full bg-[#7DFF62] px-2 py-px text-xs leading-tight font-black tracking-wide text-black shadow-[0_0_8px_rgba(57,255,20,0.6)]">
              NEW
            </span>
          ) : (
            <span className="text-xs font-bold tracking-wide text-white/50">
              {foot === "year" ? stub.year : stub.weekday}
            </span>
          )}
        </>
      ) : (
        <span className="px-1 text-center text-xs font-bold leading-tight text-white/70">{date}</span>
      )}
    </div>
  );
}

/** Dashed perforation between the stub and the rest of the ticket. */
export function TicketPerforation() {
  return (
    <div
      aria-hidden="true"
      className="w-px shrink-0 bg-[repeating-linear-gradient(to_bottom,rgba(255,255,255,0.18)_0_3px,transparent_3px_7px)]"
    />
  );
}

/** A cyan chip stack; `chips` from potChipCount. */
export function PotStack({ id, chips }: { id: string; chips: number }) {
  return (
    <svg
      width={CHIP_W + 6}
      height={STACK_SVG_H}
      viewBox={`0 0 ${CHIP_W + 6} ${STACK_SVG_H}`}
      aria-hidden="true"
      className="overflow-visible drop-shadow-[0_0_6px_rgba(232,201,143,0.25)]"
    >
      <ChipPile x={3} y={STACK_SVG_H - 1} width={CHIP_W} thickness={CHIP_H} count={chips} colour="cyan" start={id.charCodeAt(0) || 0} />
    </svg>
  );
}

/** Stack + pot figure + "POT" caption, the ticket's right-hand gauge. Stacked
 * vertically by default; pass e.g. `md:flex-row md:items-end` to sit the
 * figure beside the stack where the ticket is short (the /games desktop rows). */
export function PotGauge({
  id,
  chips,
  potLabel,
  className = "",
}: {
  id: string;
  chips: number;
  potLabel: string;
  className?: string;
}) {
  return (
    <div className={`flex shrink-0 flex-col items-center justify-end gap-1 ${className}`}>
      <PotStack id={id} chips={chips} />
      <div className="flex flex-col items-center">
        <span className="text-xs font-black tabular-nums text-cyan-300 drop-shadow-[0_0_6px_rgba(232,201,143,0.45)]">
          {potLabel}
        </span>
        <span className="text-xs font-bold tracking-wider text-white/50">POT</span>
      </div>
    </div>
  );
}
