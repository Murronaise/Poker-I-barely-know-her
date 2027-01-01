"use client";

// The table from your own chair: everybody else round it in the order they sit, the clock in the middle and your own
// night at the near end. The cloth follows the table look (data-table-look).

import type { ReactNode } from "react";
import PlayerAvatar from "@/components/PlayerAvatar";
import type { ClockTone } from "./LiveTable";
import { SCENE, seatsFromChair } from "./seats";
import css from "./seat-table.module.css";

const LINE =
  "M195 229.5L210.3 230L220.5 231.6L229.3 234.2L237.2 237.9L244.4 242.6L251 248.5L257.1 255.4L262.6 263.6L267.6 273L272.2 283.7L276.2 295.8L279.7 309.8L282.7 325.9L285.4 345.3L288.2 375.9L290.3 408.1L290.9 430.5L290.5 450.4L289 468.5L286.6 485.3L283.1 500.7L278.6 514.7L273.1 527.4L266.6 538.6L258.9 548.3L250.2 556.3L240.2 562.6L228.8 567.2L215.4 570L195 570.9L174.6 570L161.2 567.2L149.8 562.6L139.8 556.3L131.1 548.3L123.4 538.6L116.9 527.4L111.4 514.7L106.9 500.7L103.4 485.3L101 468.5L99.5 450.4L99.1 430.5L99.7 408.1L101.8 375.9L104.6 345.3L107.3 325.9L110.3 309.8L113.8 295.8L117.8 283.7L122.4 273L127.4 263.6L132.9 255.4L139 248.5L145.6 242.6L152.8 237.9L160.7 234.2L169.5 231.6L179.7 230L195 229.5Z";

export type SeatedPlayer = { name: string; avatarUrl?: string; /** Under the name: "Bust", "Out £40". */ tag?: string; out?: boolean; dealer?: boolean };

/** The white button that says who deals. */
export function DealerButton({ size = 22 }: { size?: number }) {
  return (
    <span className={css.button} style={{ width: size, height: size, fontSize: size * 0.62 }} role="img" aria-label="Dealer">
      D
    </span>
  );
}

export default function SeatTable({
  others,
  seated,
  leftPct,
  tone,
  children,
  mine,
}: {
  /** Clockwise from your left. */
  others: SeatedPlayer[];
  /** You're at the near end, so nobody else sits there. */
  seated: boolean;
  /** How much of the level is left, drawn as the line round the felt. */
  leftPct: number;
  tone: ClockTone;
  /** The clock and the blinds. */
  children: ReactNode;
  /** What goes in front of you. */
  mine: ReactNode;
}) {
  const places = seatsFromChair(others.length, seated);
  const many = others.length > 8;
  return (
    <div className={css.wrap}>
      <div className={css.scene} data-tone={tone}>
        <div className={css.cloth} aria-hidden />
        <svg className={css.line} viewBox={`0 ${SCENE.top} ${SCENE.width} ${SCENE.height}`} aria-hidden>
          <path pathLength={100} strokeDasharray={`${Math.max(0, Math.min(100, tone === "out" ? 100 : leftPct))} 101`} d={LINE} />
        </svg>
        <ul>
          {others.map((p, i) => (
            <li
              key={p.name}
              className={css.seat}
              data-out={p.out || undefined}
              style={{ left: `${places[i].left}%`, top: `${places[i].top}%` }}
            >
              <PlayerAvatar name={p.name} avatarUrl={p.avatarUrl} size={many ? 50 : 58} className={css.face} festiveHat="none" />
              {p.dealer && (
                <span className={css.deals}>
                  <DealerButton />
                </span>
              )}
              <b>{p.name}</b>
              {p.tag && <small>{p.tag}</small>}
            </li>
          ))}
        </ul>
        <div className={css.middle}>{children}</div>
        <div className={css.mine}>{mine}</div>
      </div>
    </div>
  );
}

/** The pieces that go in the middle and in front of you. */
export const seatWords = css;
