"use client";

// Shared pieces of the "game ticket" look used for past sessions: Home's
// Recent panel and the Past Sessions list on /games. Each session reads like
// a torn-off ticket: a date stub on the left, a dashed perforation, the
// winner in the middle, and the pot drawn as a little stack of cyan chips
// whose height is that night's pot against a reference pot.

import {
  ChipContactShadow,
  ChipGradientDefs,
  ChipShade,
  SideChip,
  chipGradientIds,
  type ChipPalette,
} from "@/components/ChipStackShape";
import { useIsMounted } from "@/lib/use-hydration";

const POT_CHIPS: ChipPalette = { base: "#22d3ee", dark: "#155e75" };
const MIN_CHIPS = 2;
const MAX_CHIPS = 7;
const CHIP_W = 30;
const CHIP_H = 5;
const STACK_SVG_H = MAX_CHIPS * CHIP_H + 6;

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
 * which spans years). `latest` swaps the foot for a neon LATEST tag.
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
        latest ? "bg-[#39FF14]/[0.07]" : "bg-white/[0.025]"
      } ${className}`}
    >
      {stub ? (
        <>
          <span className={`text-[10px] font-black tracking-[0.18em] ${latest ? "text-[#39FF14]" : "text-white/60"}`}>
            {stub.month}
          </span>
          <span className="text-[22px] leading-none font-black tabular-nums text-white my-0.5">{stub.day}</span>
          {latest ? (
            <span className="mt-0.5 rounded-full bg-[#39FF14] px-1 py-px text-[7px] font-black tracking-widest text-black shadow-[0_0_8px_rgba(57,255,20,0.6)]">
              LATEST
            </span>
          ) : (
            <span className="text-[10px] font-bold tracking-[0.14em] text-white/50">
              {foot === "year" ? stub.year : stub.weekday}
            </span>
          )}
        </>
      ) : (
        <span className="px-1 text-center text-[11px] font-bold leading-tight text-white/70">{date}</span>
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

/** Isometric cyan chip stack; `chips` from potChipCount. `id` must be unique
 * on the page (it namespaces the SVG gradients). */
export function PotStack({ id, chips }: { id: string; chips: number }) {
  // SideChip places its edge marks with trig, and the server and browser can
  // disagree on the last digit of those floats — a hydration mismatch. The
  // stack is decoration, so draw it on the client only (same-size box on the
  // server so nothing shifts).
  const mounted = useIsMounted();
  if (!mounted) return <div aria-hidden="true" style={{ width: CHIP_W + 6, height: STACK_SVG_H }} />;
  const ids = chipGradientIds(`pot-${id}`);
  const x = 3;
  const base = STACK_SVG_H - 3;
  return (
    <svg
      width={CHIP_W + 6}
      height={STACK_SVG_H}
      viewBox={`0 0 ${CHIP_W + 6} ${STACK_SVG_H}`}
      aria-hidden="true"
      className="overflow-visible drop-shadow-[0_0_6px_rgba(34,211,238,0.25)]"
    >
      <ChipGradientDefs ids={ids} palette={POT_CHIPS} />
      {Array.from({ length: chips }, (_, i) => (
        <SideChip
          key={i}
          x={x}
          y={base - CHIP_H * (i + 1)}
          width={CHIP_W}
          height={CHIP_H}
          index={i}
          topExposed={i === chips - 1}
          ids={ids}
        />
      ))}
      <ChipShade x={x} y={base - CHIP_H * chips} width={CHIP_W} height={CHIP_H * chips} ids={ids} />
      <ChipContactShadow cx={x + CHIP_W / 2} y={base} width={CHIP_W} ids={ids} />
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
        <span className="text-[11px] font-black tabular-nums text-cyan-300 drop-shadow-[0_0_6px_rgba(34,211,238,0.45)]">
          {potLabel}
        </span>
        <span className="text-[10px] font-bold tracking-[0.2em] text-white/50">POT</span>
      </div>
    </div>
  );
}
