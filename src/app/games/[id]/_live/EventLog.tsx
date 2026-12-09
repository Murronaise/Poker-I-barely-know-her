import type { GameEvent } from "./types";

const COLOR: Partial<Record<GameEvent["type"], string>> = {
  rebuy: "text-[#39FF14]",
  buyin: "text-[#39FF14]",
  join: "text-cyan-300",
  bust: "text-red-400",
  level: "text-cyan-400",
  undo: "text-yellow-400",
};

const ICON: Partial<Record<GameEvent["type"], string>> = {
  rebuy: "+",
  buyin: "£",
  join: "→",
  bust: "✕",
  level: "▲",
  undo: "↩",
  seats: "◎",
};

const hhmm = (d: Date) =>
  `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`;

/** Newest-first log of what happened at the table. */
export default function EventLog({ events }: { events: GameEvent[] }) {
  return (
    <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden md:flex-1 md:min-h-0 flex flex-col max-h-[280px] md:max-h-none">
      <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between shrink-0">
        <h3 className="text-base md:text-lg font-black tracking-widest uppercase text-white/70">Events</h3>
        <span className="text-xs font-mono text-white/30">{events.length}</span>
      </div>
      <div role="log" aria-live="polite" aria-label="Game events" className="md:flex-1 md:min-h-0 overflow-auto p-2 flex flex-col gap-1">
        {events.map((ev) => (
          <div key={ev.id} className="flex items-start gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.03] transition-colors">
            <span className={`text-sm font-black ${COLOR[ev.type] ?? "text-white/40"} shrink-0 w-4 text-center`}>
              {ICON[ev.type] ?? "·"}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-sm text-white/70 truncate">{ev.label}</p>
            </div>
            <span className="text-xs font-mono text-white/20 shrink-0">{hhmm(ev.ts)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
