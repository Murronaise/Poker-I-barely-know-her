"use client";

// Step 1 ("Seat Players") of the create-game setup sheet — split out of
// page.tsx as a pure display piece: given the roster data (already loaded/
// derived by the page) and the three selection handlers, it renders the
// horizontal player-picker strip. The page still owns selectedPlayers,
// availablePlayers, playerStats, avatarMap and the handlers themselves;
// this file only owns how the strip looks.

import { Users, CheckCheck, X, CalendarCheck } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatMoney } from "@/lib/money";
import SetupStep from "./SetupStep";

type PlayerStats = Record<string, { winRate: number; lastResult: number | null }>;

export default function PlayerPickerStep({
  availablePlayers,
  selectedPlayers,
  playerStats,
  avatarMap,
  rsvpNote,
  onToggle,
  onSelectAll,
  onClearAll,
}: {
  availablePlayers: string[];
  selectedPlayers: string[];
  playerStats: PlayerStats;
  avatarMap: Record<string, string>;
  rsvpNote: string | null;
  onToggle: (player: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
}) {
  return (
    <SetupStep
      step={1}
      title="Seat Players"
      icon={Users}
      accent="green"
      ready={selectedPlayers.length >= 2}
      className="mb-3 shrink-0 flex flex-col"
      bodyClassName=""
      meta={
        <span className="font-mono text-xs font-bold tabular-nums text-white/50 px-2 py-0.5 rounded-full bg-black/30 border border-white/10 shrink-0">
          {selectedPlayers.length}/{availablePlayers.length}
        </span>
      }
      actions={
        <>
          <button
            type="button"
            onClick={onSelectAll}
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest min-h-9 px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-[#39FF14]/40 text-white/70 hover:text-[#39FF14] transition-colors"
          >
            <CheckCheck size={12} /> Select All
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest min-h-9 px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 hover:border-red-400/40 text-white/70 hover:text-red-400 transition-colors"
          >
            <X size={12} /> Clear
          </button>
        </>
      }
    >
      {rsvpNote && (
        <p className="flex items-center gap-1.5 px-4 pt-3 text-xs font-bold text-[#39FF14]/80">
          <CalendarCheck size={12} className="shrink-0" /> {rsvpNote}
        </p>
      )}
      {/* Right-edge fade hints that the row scrolls when more players are
          hidden off-screen. Pointer-events-none so it doesn't intercept
          taps on the rightmost card. */}
      <div className="relative">
        <div className="overflow-x-auto overflow-y-hidden p-3">
          <div className="flex gap-2.5 min-w-min">
          {availablePlayers.map((player) => {
            const isSelected = selectedPlayers.includes(player);
            const seat = selectedPlayers.indexOf(player) + 1;
            return (
              <button
                key={player}
                type="button"
                onClick={() => onToggle(player)}
                aria-pressed={isSelected}
                aria-label={`${player}${playerStats[player] ? `, ${playerStats[player].winRate}% win rate` : ""}`}
                className={`relative shrink-0 w-[108px] pt-4 pb-2.5 px-2 rounded-xl border cursor-pointer transition-all flex flex-col items-center gap-1.5 select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60 active:scale-[0.97] ${
                  isSelected
                    ? "bg-[#39FF14]/10 border-[#39FF14] shadow-[0_0_15px_rgba(57,255,20,0.25)]"
                    : "bg-black/25 border-white/10 border-dashed hover:border-white/30 hover:bg-white/5"
                }`}
              >
                <span
                  aria-hidden
                  className={`absolute top-1.5 left-1.5 font-mono text-[10px] font-black tabular-nums tracking-wider px-1 rounded ${
                    isSelected ? "bg-[#39FF14] text-black" : "text-white/25"
                  }`}
                >
                  {isSelected ? `S${seat}` : "—"}
                </span>
                <PlayerAvatar
                  name={player}
                  avatarUrl={avatarMap[player]}
                  size={44}
                  isSelected={isSelected}
                  className="rounded-full border border-white/10"
                />
                <span
                  className={`font-bold text-xs max-w-full truncate ${isSelected ? "text-[#39FF14]" : "text-white/70"}`}
                >
                  {player}
                </span>
                {playerStats[player] && (
                  <div className="flex items-center gap-1.5">
                    <span className={`text-xs font-bold tabular-nums ${isSelected ? "text-[#39FF14]/70" : "text-white/50"}`}>
                      {playerStats[player].winRate}%
                    </span>
                    {playerStats[player].lastResult !== null && (
                      <span className={`text-xs font-bold tabular-nums ${playerStats[player].lastResult! >= 0 ? "text-[#39FF14]/60" : "text-red-400/60"}`}>
                        {formatMoney(playerStats[player].lastResult!, { signed: true })}
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })}
          </div>
        </div>
        {/* Right-edge gradient — visible only when there's overflow. */}
        <div
          aria-hidden
          className="pointer-events-none absolute top-0 right-0 h-full w-10 bg-gradient-to-l from-[#0E1117] to-transparent"
        />
      </div>
    </SetupStep>
  );
}
