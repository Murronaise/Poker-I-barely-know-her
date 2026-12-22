import { ScrollText } from "lucide-react";
import type { GameEvent } from "./types";
import { eventState } from "./corrections";

const COLOR: Partial<Record<GameEvent["type"], string>> = {
  rebuy: "text-[#39FF14]",
  buyin: "text-[#39FF14]",
  join: "text-cyan-300",
  bust: "text-red-400",
  level: "text-cyan-400",
  undo: "text-yellow-400",
  exchange: "text-cyan-300",
  hand: "text-amber-300",
};

// The coloured seat stripe down each row's left edge, same palette as the
// icon (full class strings so Tailwind can see them).
const STRIPE: Partial<Record<GameEvent["type"], string>> = {
  rebuy: "before:bg-[#39FF14]/70",
  buyin: "before:bg-[#39FF14]/70",
  join: "before:bg-cyan-300/60",
  bust: "before:bg-red-400/70",
  level: "before:bg-cyan-400/70",
  undo: "before:bg-yellow-400/70",
  exchange: "before:bg-cyan-300/60",
  hand: "before:bg-amber-300/80",
};

const ICON: Partial<Record<GameEvent["type"], string>> = {
  rebuy: "+",
  buyin: "£",
  join: "→",
  bust: "✕",
  level: "▲",
  undo: "↩",
  seats: "◎",
  exchange: "⇄",
  hand: "★",
};

const hhmm = (d: Date) =>
  `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`;

/**
 * Newest-first log of what happened at the table. Tap a row to correct it
 * (see EventCorrectionSheet).
 */
export default function EventLog({
  events,
  onSelect,
}: {
  events: GameEvent[];
  onSelect?: (ev: GameEvent) => void;
}) {
  // Look: the dealer's tally at the end of the rail — the same dark padded
  // rail, felt face and stitched seam as Table Audit above it, with each
  // event a slim slip in a sunk tray, its type marked by a coloured stripe
  // and its icon sat in a little chip slot.
  return (
    <div className="relative isolate overflow-hidden rounded-[1.5rem] border-[5px] border-[#14100c] bg-[#0a0d0b] bg-[radial-gradient(ellipse_at_50%_0%,rgba(22,101,52,0.3),rgba(8,30,17,0.45)_55%,rgba(0,0,0,0.65))] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_0_1px_rgba(255,255,255,0.06),0_18px_50px_rgba(0,0,0,0.55)] md:flex-1 md:min-h-0 flex flex-col max-h-[280px] md:max-h-none">
      {/* Stitched seam just inside the rail */}
      <div
        aria-hidden
        className="absolute inset-1.5 rounded-[1.05rem] border border-dashed border-white/[0.07] pointer-events-none -z-10"
      />
      <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2 shrink-0">
        <h3 className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-2.5 py-0.5 text-white/60 font-bold tracking-widest uppercase text-xs shadow-[inset_0_1px_3px_rgba(0,0,0,0.6)]">
          <ScrollText size={11} className="text-cyan-400/80" />
          Events
        </h3>
        <span className="text-xs font-bold uppercase tracking-wider text-white/60">
          {onSelect ? "tap to fix · " : ""}
          <span className="font-mono text-white/70 tabular-nums">{events.length}</span>
        </span>
      </div>
      <div
        role="log"
        aria-live="polite"
        aria-label="Game events"
        className="mx-3 mb-3 md:flex-1 md:min-h-0 overflow-auto rounded-xl border border-white/[0.07] bg-black/45 shadow-[inset_0_2px_6px_rgba(0,0,0,0.6)] p-1.5 flex flex-col gap-1"
      >
        {events.map((ev) => {
          const state = eventState(ev, events);
          const body = (
            <>
              <span
                className={`text-xs font-black ${COLOR[ev.type] ?? "text-white/55"} shrink-0 w-5 h-5 rounded-full border border-dashed border-white/15 bg-black/40 flex items-center justify-center ${state === "removed" ? "opacity-40" : ""}`}
              >
                {ICON[ev.type] ?? "·"}
              </span>
              <div className="flex-1 min-w-0">
                <p
                  className={`text-sm leading-snug ${
                    state === "removed"
                      ? "line-clamp-2 text-white/50 line-through decoration-white/40"
                      : state === "adjusted"
                        ? "text-white/80 italic"
                        : "text-white/80"
                  }`}
                >
                  {ev.label}
                </p>
              </div>
              {state !== "active" && (
                <span
                  className={`text-xs font-black uppercase tracking-wide shrink-0 rounded-full px-1.5 py-px border ${
                    state === "removed"
                      ? "border-dashed border-white/20 text-white/60"
                      : "border-yellow-400/40 bg-yellow-400/10 text-yellow-400/90"
                  }`}
                >
                  {state === "removed" ? "undone" : "edited"}
                </span>
              )}
              <span className="text-xs font-mono text-white/60 shrink-0 tabular-nums">{hhmm(ev.ts)}</span>
            </>
          );
          const stripe =
            state === "removed" ? "before:bg-white/15" : (STRIPE[ev.type] ?? "before:bg-white/20");
          // shrink-0: a full log would otherwise squash its rows to fit.
          const row = `relative shrink-0 flex items-center gap-2 pl-3 pr-2 py-2 min-h-11 md:min-h-0 md:py-1.5 rounded-lg border border-white/[0.04] bg-white/[0.025] transition-colors before:absolute before:left-0 before:inset-y-1.5 before:w-[3px] before:rounded-r-full ${stripe}`;
          return onSelect ? (
            <button
              key={ev.id}
              type="button"
              onClick={() => onSelect(ev)}
              aria-label={`${ev.label}. Tap to correct`}
              className={`${row} w-full text-left hover:bg-white/[0.06] hover:border-white/10 active:bg-white/10 active:translate-y-px`}
            >
              {body}
            </button>
          ) : (
            <div key={ev.id} className={`${row} hover:bg-white/[0.04]`}>
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}
