"use client";

// The table on a game night, seen from above: everybody in their seat down the two sides, the clock in the top half of
// the felt, and whoever you tapped in the bottom half. The cloth follows the table look (data-table-look).

import type { ReactNode } from "react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { DEAL_TARGET_ATTR } from "@/lib/deal-animation";
import css from "./live-table.module.css";

export type Seat = {
  name: string;
  avatarUrl?: string;
  /** A few words under the name: "Bust", "Wants £25". */
  tag?: string;
  /** Out of it, so they're dimmed. */
  out?: boolean;
  /** Waiting for the host. */
  asks?: boolean;
  /** What a screen reader says after the name. */
  words: string;
};

export type ClockTone = "ok" | "low" | "out" | "break";

/** Down the left from the top, and down the right. Seat one is at the bottom left and they go round clockwise. */
const placeOf = (seat: number, seats: number) => {
  const left = Math.floor(seats / 2);
  const onLeft = seat < left;
  const inColumn = onLeft ? left : seats - left;
  const row = onLeft ? left - 1 - seat : seat - left;
  return { side: onLeft ? "left" : "right", top: inColumn === 1 ? 47 : 10.7 + (73.2 * row) / (inColumn - 1) } as const;
};

export default function LiveTable({
  seats,
  selected,
  onSelect,
  leftPct,
  tone,
  clock,
  children,
}: {
  seats: Seat[];
  selected: string | null;
  onSelect: (name: string | null) => void;
  /** How much of the level is left, drawn as the line round the felt. */
  leftPct: number;
  tone: ClockTone;
  /** The top half. */
  clock: ReactNode;
  /** The bottom half: the money, or whoever's been tapped. */
  children: ReactNode;
}) {
  return (
    <div className={css.table} data-many={seats.length > 8 || undefined} data-tone={tone}>
      <div className={css.cloth} aria-hidden />
      <svg className={css.line} viewBox="0 0 390 676" preserveAspectRatio="none" aria-hidden>
        <path pathLength={100} strokeDasharray={`${Math.max(0, Math.min(100, tone === "out" ? 100 : leftPct))} 101`} d="M195 77H257Q297 77 297 128V521Q297 572 257 572H133Q93 572 93 521V128Q93 77 133 77Z" />
      </svg>
      {/* A tap on the felt goes back to the money. Everybody who can't tap it has the Back button. */}
      {selected && <div className={css.felt} onClick={() => onSelect(null)} aria-hidden />}
      {seats.map((s, i) => {
        const place = placeOf(i, seats.length);
        return (
          <button
            key={s.name}
            type="button"
            className={css.seat}
            data-side={place.side}
            data-out={s.out || undefined}
            data-asks={s.asks || undefined}
            aria-pressed={selected === s.name}
            aria-label={s.words ? `${s.name}, ${s.words}` : s.name}
            onClick={() => onSelect(selected === s.name ? null : s.name)}
            style={{ top: `${place.top}%` }}
            {...{ [DEAL_TARGET_ATTR]: s.name }}
          >
            {/* The avatar MUST stay this button's first child (DealAnimation targets it). */}
            <PlayerAvatar name={s.name} avatarUrl={s.avatarUrl} size={seats.length > 8 ? 52 : 62} className={css.face} festiveHat={seats.length > 8 ? "none" : undefined} />
            <span className={css.name}>
              <b data-long={s.name.length > 9 || undefined}>{s.name}</b>
              {s.tag && <small>{s.tag}</small>}
            </span>
          </button>
        );
      })}
      <div className={css.middle}>
        <div className={css.clock}>{clock}</div>
        <div className={css.low} key={selected ?? ""}>
          {children}
        </div>
      </div>
    </div>
  );
}

/** The pieces that go in the middle. */
export const middle = css;
