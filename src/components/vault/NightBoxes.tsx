"use client";

// Nights as bank boxes, two to a row: the date on the brass plate, who won on the left, how much on the right.

import { useEffect, useRef } from "react";
import Link from "@/lib/groups/nav";
import { nightPart } from "@/components/home/night-bits";
import { gameDateKey } from "@/lib/format";
import { rankTable } from "@/lib/guests";
import type { HistoricalGame } from "@/lib/historical-games";
import { formatMoney } from "@/lib/money";
import { placings, pointsNightDate, type PointsNight } from "@/lib/points-night";
import { nameList } from "@/lib/winner-words";
import { openBox, readyBox } from "./box-door";
import css from "./boxes.module.css";

export type Night = { game: HistoricalGame } | { night: PointsNight };
export const nightId = (n: Night) => ("game" in n ? n.game.id : n.night.id);

/** About how wide the writing comes out, in the box's own units: past this the amount drops to a second line. */
const ONE_LINE = 138;

type Marks = {
  /** Nights with money still to pay. */
  unsettled?: ReadonlySet<string>;
  /** Says "New" on its plate. */
  newest?: string;
  /** The night a link pointed at. */
  picked?: string | null;
  /** Off when something above already says which year it is. */
  years?: boolean;
};

export default function NightBoxes({ nights, ...marks }: { nights: readonly Night[] } & Marks) {
  const pairs = Array.from({ length: Math.ceil(nights.length / 2) }, (_, i) => nights.slice(i * 2, i * 2 + 2));
  const wall = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const seen = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && readyBox(), { rootMargin: "300px" });
    seen.observe(wall.current!);
    return () => seen.disconnect();
  }, []);
  return (
    <div ref={wall} className={css.boxes}>
      {pairs.map((two) => (
        <div key={nightId(two[0])} className={css.pair}>
          {two.map((n, i) => (
            <Box key={nightId(n)} night={n} right={i === 1} {...marks} />
          ))}
        </div>
      ))}
    </div>
  );
}

function Box({ night, right, unsettled, newest, picked, years = true }: { night: Night; right: boolean } & Marks) {
  const id = nightId(night);
  const points = "night" in night;
  const key = points ? pointsNightDate(night.night) : gameDateKey(night.game.date) || night.game.date;
  const owing = !!unsettled?.has(id);
  const table = points ? [] : rankTable(night.game);
  const best = table[0];
  // Level to the penny shares it.
  const names = points
    ? placings(night.night.players, night.night.startingChips).filter((p) => p.place === 1).map((p) => p.name)
    : table.filter((p) => Math.round(p.net * 100) === Math.round(best.net * 100)).map((p) => p.name);
  const level = !points && !!best && Math.round(best.net * 100) <= 0;
  const who = level ? "All level" : names.length ? nameList(names) : points ? "Points night" : "No players";
  const amount = points ? "Points" : best ? formatMoney(best.net, { short: true }) : "";
  const two = owing || who.length * 9 + amount.length * 11 > ONE_LINE;
  return (
    <Link
      id={`game-${id}`}
      href={points ? `/games/points/${encodeURIComponent(id)}` : `/games/history/${id}`}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        openBox(e.currentTarget, { on: boxDate(key, years), who, amount });
      }}
      className={css.box}
      data-right={right || undefined}
      data-two={two || undefined}
      data-picked={picked === id || undefined}
      aria-label={
        points
          ? `${boxDate(key)}: points night, won by ${who}`
          : `${night.game.date}: ${level || !best ? who : `${who} won ${formatMoney(best.net)}${names.length > 1 ? " each" : ""}`}, from a ${formatMoney(night.game.totalPot)} pot${owing ? ", not settled yet" : ""}`
      }
    >
      <small>
        {boxDate(key, years)}
        {id === newest && <i>New</i>}
      </small>
      <span>{who}</span>
      {owing && <em>{amount.length > 7 ? "Unpaid" : "Not settled"}</em>}
      <b data-long={amount.length > 7 || undefined}>{amount}</b>
    </Link>
  );
}

/** "Fri 4 Dec", with the year once it isn't this one's. */
function boxDate(key: string, years = true): string {
  const year = key.slice(0, 4);
  return `${nightPart(key, { weekday: "short", day: "numeric", month: "short" })}${!years || year === String(new Date().getFullYear()) ? "" : ` ${year.slice(2)}`}`;
}
