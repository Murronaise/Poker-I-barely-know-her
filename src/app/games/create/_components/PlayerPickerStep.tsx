"use client";

// Who's playing: everybody in the group, with a seat number on whoever's in. The page owns who's picked.

import { CalendarCheck, CheckCheck, X } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatMoney } from "@/lib/money";
import Link from "@/lib/groups/nav";
import { choice } from "./parts";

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
    <>
      <p className="text-[17px] text-[#C9C4B8]" role="status">
        <b className="text-white">{selectedPlayers.length}</b> of {availablePlayers.length} playing. The number is their seat.
      </p>
      {rsvpNote && (
        <p className="mt-1 flex items-center gap-1.5 text-[15px] font-semibold text-[#7DFF62]">
          <CalendarCheck size={15} className="shrink-0" /> {rsvpNote}
        </p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={onSelectAll} className={`${choice(false)} gap-2`}>
          <CheckCheck size={16} /> Select all
        </button>
        <button type="button" onClick={onClearAll} className={`${choice(false)} gap-2`}>
          <X size={16} /> Clear
        </button>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-x-2 gap-y-4 min-[420px]:grid-cols-4">
        {availablePlayers.map((player) => {
          const seat = selectedPlayers.indexOf(player) + 1;
          const stats = playerStats[player];
          return (
            <button
              key={player}
              type="button"
              onClick={() => onToggle(player)}
              aria-pressed={seat > 0}
              aria-label={`${player}${stats ? `, ${stats.winRate}% win rate` : ""}${seat ? `, seat ${seat}` : ""}`}
              className={`flex min-w-0 flex-col items-center gap-1 transition-opacity active:scale-[0.97] ${seat ? "" : "opacity-55"}`}
            >
              <span className="relative">
                <PlayerAvatar name={player} avatarUrl={avatarMap[player]} size={64} festiveHat="none" className={`rounded-full ${seat ? "shadow-[0_0_0_2.5px_#7DFF62]" : "shadow-[0_0_0_1.5px_#59636b]"}`} />
                {seat > 0 && (
                  <span aria-hidden className="absolute -bottom-0.5 -right-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-[#7DFF62] px-1 text-sm font-bold text-[#070909] shadow-[0_0_0_2.5px_#0c0e10]">
                    {seat}
                  </span>
                )}
              </span>
              <span className="mt-0.5 max-w-full truncate text-[15px] font-bold leading-tight">{player}</span>
              {stats && (
                <span className="text-center text-[13px] font-semibold leading-tight tabular-nums text-[#C9C4B8]">
                  {stats.winRate}% won
                  {stats.lastResult !== null && (
                    <span className={`block ${stats.lastResult >= 0 ? "text-[#7DFF62]" : "text-[#FF6F61]"}`}>{formatMoney(stats.lastResult, { signed: true })} last</span>
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-6 text-[15px] text-[#C9C4B8]">
        Somebody missing?{" "}
        <Link href="/admin/invites" className="inline-flex min-h-11 items-center font-bold text-[#7DFF62] underline underline-offset-4">
          Invite them
        </Link>
      </p>
    </>
  );
}
