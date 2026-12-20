// Shared "dashboard console" pieces for the Home widgets stacked at the top
// of the page (HomeHero, GameAlertsCard, BalanceChip, HeadlineStats,
// LifetimeProfitPanel). Each widget is a glass panel with a glowing accent
// rail down its left edge and a small monospaced channel tag ("● NOW",
// "● LEDGER"), so the strip reads as one console with a readout on top and
// status widgets underneath. Purely presentational — no state.

import type { ReactNode } from "react";

export type ConsoleTone = "red" | "green" | "cyan" | "grey";

// Literal class strings so Tailwind picks them up.
const TONES: Record<ConsoleTone, { rail: string; text: string; led: string; tile: string }> = {
  red: {
    rail: "bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.8)]",
    text: "text-red-400",
    led: "bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.9)]",
    tile: "border-red-500/40 bg-red-500/10 shadow-[inset_0_0_12px_rgba(239,68,68,0.2)]",
  },
  green: {
    rail: "bg-[#39FF14] shadow-[0_0_12px_rgba(57,255,20,0.7)]",
    text: "text-[#39FF14]",
    led: "bg-[#39FF14] shadow-[0_0_6px_rgba(57,255,20,0.9)]",
    tile: "border-[#39FF14]/40 bg-[#39FF14]/10 shadow-[inset_0_0_12px_rgba(57,255,20,0.15)]",
  },
  cyan: {
    rail: "bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.7)]",
    text: "text-cyan-400",
    led: "bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.9)]",
    tile: "border-cyan-400/40 bg-cyan-400/10 shadow-[inset_0_0_12px_rgba(34,211,238,0.15)]",
  },
  grey: {
    rail: "bg-white/20",
    text: "text-white/40",
    led: "bg-white/30",
    tile: "border-white/10 bg-white/5",
  },
};

/**
 * Shared panel shell: glass, hairline border, room for the rail. No
 * overflow-hidden on purpose: the lifetime-profit chart's chip-drop
 * animation relies on overflowing its plot area.
 */
export const CONSOLE_PANEL = "relative rounded-2xl border backdrop-blur-xl";

/** Glowing accent rail down a panel's left edge (parent must be `relative`). */
export function ConsoleRail({ tone }: { tone: ConsoleTone }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full ${TONES[tone].rail}`}
    />
  );
}

/** Tiny monospaced channel label with a status LED, e.g. "● LEDGER". */
export function ConsoleTag({
  tone,
  children,
  className = "",
}: {
  tone: ConsoleTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase leading-none tracking-[0.22em] ${TONES[tone].text} ${className}`}
    >
      <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${TONES[tone].led}`} />
      {children}
    </span>
  );
}

/** Square "readout" tile on a panel's left, holding an icon, LED or date. */
export function ConsoleTile({ tone, children }: { tone: ConsoleTone; children: ReactNode }) {
  return (
    <span
      className={`flex size-11 md:size-12 shrink-0 flex-col items-center justify-center rounded-xl border ${TONES[tone].tile}`}
    >
      {children}
    </span>
  );
}

/** Section header for widgets that aren't a single panel (e.g. tile grids). */
export function ConsoleHeader({ tone, label, right }: { tone: ConsoleTone; label: string; right?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 mb-2">
      <ConsoleTag tone={tone}>{label}</ConsoleTag>
      <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-white/15 to-transparent" />
      {right}
    </div>
  );
}
