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
  return (
    <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden md:flex-1 md:min-h-0 flex flex-col max-h-[280px] md:max-h-none">
      <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between shrink-0">
        <h3 className="text-base md:text-lg font-black tracking-widest uppercase text-white/70">Events</h3>
        <span className="text-xs font-mono text-white/50">
          {onSelect ? "tap to fix · " : ""}
          {events.length}
        </span>
      </div>
      <div role="log" aria-live="polite" aria-label="Game events" className="md:flex-1 md:min-h-0 overflow-auto p-2 flex flex-col gap-1">
        {events.map((ev) => {
          const state = eventState(ev, events);
          const body = (
            <>
              <span className={`text-sm font-black ${COLOR[ev.type] ?? "text-white/40"} shrink-0 w-4 text-center`}>
                {ICON[ev.type] ?? "·"}
              </span>
              <div className="flex-1 min-w-0">
                <p className={`text-sm truncate ${state === "removed" ? "text-white/35 line-through" : "text-white/70"}`}>
                  {ev.label}
                </p>
              </div>
              {state !== "active" && (
                <span className="text-xs font-bold uppercase tracking-widest text-yellow-400/80 shrink-0">
                  {state === "removed" ? "undone" : "edited"}
                </span>
              )}
              <span className="text-xs font-mono text-white/50 shrink-0">{hhmm(ev.ts)}</span>
            </>
          );
          const row = "flex items-center gap-2 px-2 py-2 min-h-11 md:min-h-0 md:py-1.5 rounded-lg transition-colors";
          return onSelect ? (
            <button
              key={ev.id}
              type="button"
              onClick={() => onSelect(ev)}
              aria-label={`${ev.label}. Tap to correct`}
              className={`${row} w-full text-left hover:bg-white/[0.06] active:bg-white/10`}
            >
              {body}
            </button>
          ) : (
            <div key={ev.id} className={`${row} hover:bg-white/[0.03]`}>
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}
