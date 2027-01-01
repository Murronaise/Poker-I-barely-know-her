import { symbolHere } from "@/lib/groups/settings";
import type { GameEvent } from "./types";
import { eventState } from "./corrections";
import { clockTime } from "@/lib/format";

const COLOR: Partial<Record<GameEvent["type"], string>> = {
  rebuy: "text-[#7DFF62]",
  buyin: "text-[#7DFF62]",
  join: "text-cyan-300",
  bust: "text-red-400",
  level: "text-cyan-400",
  undo: "text-yellow-400",
  exchange: "text-cyan-300",
  hand: "text-amber-300",
};

/** A buy-in shows the money's own sign. */
const ICON: Partial<Record<GameEvent["type"], string>> = {
  rebuy: "+",
  join: "→",
  bust: "✕",
  level: "▲",
  undo: "↩",
  seats: "◎",
  exchange: "⇄",
  hand: "★",
};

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
    <div className="flex max-h-[340px] flex-col rounded-2xl bg-[#15171A] md:max-h-none md:min-h-0 md:flex-1">
      <div className="flex shrink-0 items-baseline justify-between gap-2 px-4 pb-2 pt-3">
        <h3 className="text-[17px] font-bold">Everything so far</h3>
        <span className="text-[15px] font-medium text-[#C9C4B8]">{onSelect ? "Tap one to fix it" : events.length}</span>
      </div>
      <div role="log" aria-live="polite" aria-label="Game events" className="overflow-auto px-4 pb-2 md:min-h-0 md:flex-1">
        {events.map((ev) => {
          const state = eventState(ev, events);
          const body = (
            <>
              <span
                className={`text-sm font-bold ${COLOR[ev.type] ?? "text-white/55"} shrink-0 w-5 h-5 flex items-center justify-center ${state === "removed" ? "opacity-60" : ""}`}
              >
                {ev.type === "buyin" ? symbolHere() : (ICON[ev.type] ?? "·")}
              </span>
              <div className="flex-1 min-w-0">
                <p
                  className={`text-[15px] leading-snug ${
                    state === "removed"
                      ? "line-clamp-2 text-white/60 line-through decoration-white/40"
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
                  className={`text-[13px] font-semibold shrink-0 ${
                    state === "removed"
                      ? "text-[#C9C4B8]"
                      : "text-[#E8C98F]"
                  }`}
                >
                  {state === "removed" ? "undone" : "edited"}
                </span>
              )}
              <span className="text-[13px] text-[#C9C4B8] shrink-0 tabular-nums">{clockTime(ev.ts)}</span>
            </>
          );
          // shrink-0: a full log would otherwise squash its rows to fit.
          const row = "flex min-h-11 shrink-0 items-center gap-2.5 border-b border-white/[0.07] py-2";
          return onSelect ? (
            <button
              key={ev.id}
              type="button"
              onClick={() => onSelect(ev)}
              aria-label={`${ev.label}. Tap to correct`}
              className={`${row} w-full text-left hover:bg-white/[0.04] active:bg-white/[0.08]`}
            >
              {body}
            </button>
          ) : (
            <div key={ev.id} className={row}>
              {body}
            </div>
          );
        })}
      </div>
    </div>
  );
}
