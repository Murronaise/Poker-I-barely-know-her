"use client";

// The table on the new-game page, with everybody who's playing sat round it.

import PlayerAvatar from "@/components/PlayerAvatar";
import { seatsRound } from "@/components/vault/seats";
import css from "./setup-table.module.css";

export default function SetupTable({ players, avatarMap, onTakeOut }: { players: string[]; avatarMap: Record<string, string>; onTakeOut: (player: string) => void }) {
  const seats = seatsRound(players.length);
  const size = players.length > 9 ? 46 : 54;
  return (
    <div className={css.wrap}>
      <div className={css.scene}>
        {/* eslint-disable-next-line @next/next/no-img-element -- the table itself, at its own size */}
        <img src="/vault/seats.webp" alt="" className={css.table} fetchPriority="high" />
        {players.map((player, i) => (
          <button
            key={player}
            type="button"
            onClick={() => onTakeOut(player)}
            aria-label={`${player}, seat ${i + 1}. Tap to take them out`}
            className={css.seat}
            style={{ left: `calc(${seats[i].x} * var(--u))`, top: `calc(${seats[i].y} * var(--u) - ${size / 2}px)` }}
          >
            <PlayerAvatar name={player} avatarUrl={avatarMap[player]} size={size} className={css.face} />
            <span data-long={player.length > 9 || undefined}>{player}</span>
          </button>
        ))}
        <div className={css.middle}>
          <b>{players.length}</b>
          <span>playing</span>
          <small>{players.length ? "Tap a face to take them out" : "Tap Players to pick who's in"}</small>
        </div>
      </div>
    </div>
  );
}
