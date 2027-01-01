"use client";

// Every night as a stack of chips on one long shelf, oldest on the left. Tap one, or use the arrow keys,
// and the line underneath says which night it is and opens it.

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "@/lib/groups/nav";
import { ChevronRight } from "@/components/icons";
import { ChipPile, fitPile } from "@/components/ChipStackShape";
import PlayerAvatar from "@/components/PlayerAvatar";
import Seg from "@/components/vault/Seg";
import { amountsUpTo } from "@/lib/chart-scale";
import { formatGameDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import css from "./stacks.module.css";

export type ShelfNight = {
  id: string;
  date: string;
  pot: number;
  played: number;
  /** Null when nobody wrote down how long it went on. */
  minutes: number | null;
  winner: string;
  won: number;
};

/** There's only room for a few figures under a stack. The exact amount is in the line below. */
const money = (n: number) => {
  if (n < 1000) return formatMoney(n < 100 ? n : Math.round(n), { short: true });
  return `${formatMoney(Math.round(n / 100) / 10, { short: true }).replace(/(\.\d)0$/, "$1")}k`;
};
const LOOKS = [
  { key: "pot", label: "Pot", title: "The pot each night", of: (n: ShelfNight) => n.pot, say: money },
  { key: "winner", label: "Winner", title: "What the winner took", of: (n: ShelfNight) => n.won, say: money },
  { key: "players", label: "Players", title: "How many played", of: (n: ShelfNight) => n.played, say: (v: number) => String(v) },
  { key: "hours", label: "Hours", title: "How long it lasted", of: (n: ShelfNight) => (n.minutes === null ? null : Math.round(n.minutes / 6) / 10), say: (v: number) => `${v}h` },
];
/** Where the stacks stand and how high the scale goes, in the picture's own units. */
const FEET = 295;
const TALL = 245;
/** How many stacks fit at once. Only those on screen, and a couple beside them, are drawn. */
const ACROSS = 6;

export default function NightStacks({ nights, photoOf }: { /** Oldest first. */ nights: ShelfNight[]; photoOf: (name: string) => string | undefined }) {
  const N = nights.length;
  const [look, setLook] = useState("pot");
  const [at, setAt] = useState(N - 1);
  const [first, setFirst] = useState(Math.max(0, N - ACROSS));
  const row = useRef<HTMLDivElement>(null);
  const looks = nights.some((n) => n.minutes !== null) ? LOOKS : LOOKS.slice(0, 3);
  const { title, of, say } = looks.find((l) => l.key === look)!;

  // It opens on the latest nights.
  useLayoutEffect(() => {
    row.current!.scrollLeft = row.current!.scrollWidth;
  }, []);

  const most = Math.max(1, ...nights.map((n) => of(n) ?? 0));
  const rough = amountsUpTo(most / 4);
  const step = look === "players" ? Math.ceil(rough) : rough;
  const top = Math.ceil(most / step - 1e-9) * step;
  const marks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => Math.round(i * step * 100) / 100);

  const night = nights[at];
  const biggest = Math.max(...nights.map((n) => n.pot));
  const latestYear = formatGameDate(nights[N - 1].date).split(" ")[2];

  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: N - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const i = Math.max(0, Math.min(N - 1, to));
    setAt(i);
    const stack = row.current!.querySelectorAll<HTMLElement>("[role=option]")[i];
    stack.focus({ preventScroll: true });
    stack.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  return (
    <section aria-label="Every night so far">
      <div className="px-5">
        <Seg label="What to show" options={looks} value={look} onChange={setLook} />
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 pt-3">
          <h2 className="text-[19px] font-bold">{title}</h2>
          <p className="text-[14.5px] text-[#C9C4B8]">{N > ACROSS ? "Slide across for older nights" : "Tap a stack"}</p>
        </div>
      </div>

      <div className={css.box}>
        <div className={css.stage}>
          <div className={css.scale} aria-hidden="true">
            {marks.map((v) => (
              <p key={v} style={{ top: `${((FEET - (v / top) * TALL) / 360) * 100}%` }}>
                <span>{say(v)}</span>
              </p>
            ))}
          </div>
          <div
            ref={row}
            className={css.row}
            onScroll={(e) => {
              const el = e.currentTarget;
              setFirst(Math.floor((el.scrollLeft / el.scrollWidth) * N));
            }}
          >
            <div role="listbox" aria-label={`${title}, oldest first`} aria-orientation="horizontal" onKeyDown={keys}>
              {nights.map((n, i) => {
                const v = of(n);
                const [day, month, year] = formatGameDate(n.date).split(" ");
                const drawn = i >= first - 2 && i <= first + ACROSS + 2;
                const pile = v ? fitPile((v / top) * TALL, 7) : null;
                return (
                  <button key={n.id} type="button" role="option" aria-selected={i === at} tabIndex={i === at ? 0 : -1} onClick={() => setAt(i)} className={css.night}>
                    {drawn && pile && (
                      <svg viewBox="0 0 54 300" aria-hidden="true">
                        <ChipPile x={7} y={FEET} width={40} {...pile} colour="green" start={i} />
                      </svg>
                    )}
                    <span>
                      <b>{v === null ? "?" : say(v)}</b>
                      {year === latestYear ? `${day} ${month}` : year}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <Link href={`/games/history/${night.id}`} className="flex min-h-[76px] items-center gap-3.5 px-5 pt-2 transition-colors hover:bg-white/[0.03]">
        <PlayerAvatar name={night.winner} avatarUrl={photoOf(night.winner)} size={54} className="rounded-full" />
        <span className="min-w-0 flex-1" aria-live="polite">
          <span className="block text-[19px] font-bold leading-tight">{formatGameDate(night.date, { weekday: true })}</span>
          <span className="block text-[15px] leading-snug text-[#C9C4B8]">
            {formatMoney(night.pot, { short: true })} pot, {night.played} played{N > 1 && night.pot === biggest ? ". The biggest here." : ""}
          </span>
          <span className="block text-[15px] leading-snug text-[#C9C4B8]">{night.won > 0 ? `${night.winner} won ${formatMoney(night.won, { short: true })}` : "Everybody finished level"}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[15px] font-semibold text-[#7DFF62]">
          See it
          <ChevronRight size={16} aria-hidden="true" />
        </span>
      </Link>
    </section>
  );
}
