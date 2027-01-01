"use client";

// Everybody's photo on a turning wheel: swipe it, tap a face, or use the arrows. Under it, how the one in
// front is doing. Coming back to the page finds it where it was left.

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import Link, { useRouter } from "@/lib/groups/nav";
import { ChevronDown, ChevronLeft, ChevronRight } from "@/components/icons";
import TallPhoto from "@/components/vault/TallPhoto";
import { GO, PLAIN } from "@/components/vault/kit";
import { formatCurrency, ordinal } from "@/lib/format";
import { profileSlug } from "@/lib/registered-players";
import { rivalsHref } from "@/lib/rivalries";
import { placeOnWheel, turnsTo, wrap } from "./wheel";
import { SORTS, type PlayerRow, type SortKey } from "./player-rows";
import css from "./players.module.css";

const STUDS = 20;
/** Past this many players, the little photos go round for ever like the wheel. */
const ENOUGH_TO_LOOP = 9;
const MINI = 48;

let lastSeen: string | null = null;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const tone = (n: number) => (n > 0 ? "text-[#7DFF62]" : n < 0 ? "text-[#FF6F61]" : "");

export default function PhotoWheel({
  players,
  photos,
  me,
  nights,
  sort,
  onSort,
}: {
  /** In the order they're sorted. Never empty. */
  players: PlayerRow[];
  photos: Record<string, string>;
  /** Whoever's logged in, or null. */
  me: string | null;
  /** How many nights there have been. */
  nights: number;
  sort: SortKey;
  onSort: (key: SortKey) => void;
}) {
  const router = useRouter();
  const N = players.length;
  const [at, setAt] = useState(() => Math.max(0, players.findIndex((p) => p.name === lastSeen)));
  const [pos, setPos] = useState(at);
  const now = useRef(at);
  const frame = useRef(0);
  const touched = useRef(false);
  const drag = useRef<{ x: number; from: number; per: number; moved: boolean; last: number; t: number; speed: number } | null>(null);
  const skipClick = useRef(false);

  const put = (v: number) => {
    now.current = v;
    setPos(v);
  };
  const settle = (i: number) => {
    setAt(i);
    lastSeen = players[i]?.name ?? null;
  };
  /** `quietly`: the words wait until the one it's stopping at is in front. */
  const spin = (to: number, ms = 420, quietly = false) => {
    cancelAnimationFrame(frame.current);
    const from = now.current;
    const end = () => {
      put(wrap(Math.round(to), N));
      settle(wrap(Math.round(to), N));
    };
    if (calm()) return end();
    let start = 0;
    const step = (t: number) => {
      start ||= t;
      const q = Math.min(1, (t - start) / ms);
      const v = from + (to - from) * (1 - (1 - q) ** 3);
      put(v);
      if (!quietly || Math.round(v) === Math.round(to)) settle(wrap(Math.round(v), N));
      if (q < 1) frame.current = requestAnimationFrame(step);
      else end();
    };
    frame.current = requestAnimationFrame(step);
  };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // Another order, or somebody new: stay on whoever was in front.
  const order = players.map((p) => p.name).join("\n");
  const [seenOrder, setSeenOrder] = useState(order);
  if (order !== seenOrder) {
    const i = Math.max(0, players.findIndex((p) => p.name === seenOrder.split("\n")[at]));
    setSeenOrder(order);
    setAt(i);
    setPos(i);
  }
  useEffect(() => cancelAnimationFrame(frame.current), [order]);
  useEffect(() => {
    now.current = pos;
  }, [pos]);

  // The first time, it turns once to bring you to the front.
  const mine = me ? players.findIndex((p) => p.name.toLowerCase() === me.toLowerCase()) : -1;
  useEffect(() => {
    if (touched.current || mine < 0 || lastSeen) return;
    touched.current = true;
    spin(mine + (N > 1 ? N : 0), 1900, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when we know who you are
  }, [mine]);

  const choose = (i: number) => {
    touched.current = true;
    const by = turnsTo(i, Math.round(now.current), N);
    if (by) spin(Math.round(now.current) + by, 420 + Math.abs(by) * 90);
    else router.push(`/profile/${profileSlug(players[wrap(i, N)].name)}`);
  };
  const turn = (d: number) => {
    touched.current = true;
    spin(Math.round(now.current) + d);
  };

  const down = (e: PointerEvent<HTMLElement>) => {
    if (N < 2 || e.button) return;
    cancelAnimationFrame(frame.current);
    skipClick.current = false;
    touched.current = true;
    // data-per is how far a finger goes to bring the next face round, out of 390.
    drag.current = { x: e.clientX, from: now.current, per: Number(e.currentTarget.dataset.per) * (e.currentTarget.clientWidth / 390), moved: false, last: e.clientX, t: e.timeStamp, speed: 0 };
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || (!d.moved && Math.abs(e.clientX - d.x) < 7)) return;
    if (!d.moved) {
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    d.speed = (e.clientX - d.last) / Math.max(1, e.timeStamp - d.t);
    d.last = e.clientX;
    d.t = e.timeStamp;
    put(d.from - (e.clientX - d.x) / d.per);
    settle(wrap(Math.round(now.current), N));
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    skipClick.current = d.moved;
    if (d.moved || now.current % 1) spin(Math.round(now.current - (d.speed * 230) / d.per), 380 + Math.min(900, Math.abs(d.speed) * 420));
  };
  // The tap that ends a swipe isn't a tap on a face.
  const click = (e: MouseEvent) => {
    if (!skipClick.current) return;
    skipClick.current = false;
    e.stopPropagation();
    e.preventDefault();
  };
  const hands = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, onClickCapture: click };

  const who = players[at] ?? players[0];
  const fresh = who.sessions === 0;
  const played = players.filter((p) => p.sessions > 0);
  const place = played.indexOf(who) + 1;
  const sorted = SORTS.find((s) => s.key === sort)!;
  const most = Math.max(1, ...played.map((p) => Math.abs(p.profit)));
  const bestOfAll = Math.max(1, ...played.map((p) => p.best));
  const bars: { name: string; part: number; text: string; net?: number; mid?: boolean }[] = [
    { name: "Profit", part: Math.abs(who.profit) / most, text: formatCurrency(who.profit, true), net: who.profit, mid: true },
    { name: "Win rate", part: who.winRate / 100, text: `${who.winRate}%` },
    { name: "Nights", part: who.sessions / Math.max(1, nights), text: `${who.sessions} of ${nights}` },
    { name: "Best night", part: Math.max(0, who.best) / bestOfAll, text: formatCurrency(who.best, true), net: who.best },
  ];
  const near = wrap(Math.round(pos), N);
  const laps = N >= ENOUGH_TO_LOOP ? [-1, 0, 1] : [0];
  const along = wrap(pos, N);

  return (
    <div className={css.box}>
      <div className={css.all}>
        <div className={css.stage} data-per={128} {...hands}>
          <div className={css.wheel} style={{ "--turn": wrap(Math.round(((-pos * 360) / Math.max(N, 7) / STUDS) * 12), 12) } as React.CSSProperties} />
          <div className={css.ring}>
            {players.map((p, i) => {
              const spot = placeOnWheel(i, pos, N);
              return (
                <div key={p.name} className={css.card} style={{ transform: spot.transform, opacity: spot.opacity, zIndex: spot.z, pointerEvents: spot.near ? undefined : "none", visibility: spot.opacity ? undefined : "hidden" }}>
                  <button type="button" className={css.front} style={{ filter: `brightness(${spot.light})` }} tabIndex={i === near ? 0 : -1} aria-label={i === near ? `${p.name}. See their profile` : `Choose ${p.name}`} onClick={() => choose(i)}>
                    <TallPhoto name={p.name} avatarUrl={photos[p.name] ?? p.avatarUrl} eager={i < 3} />
                    <b>{p.name}</b>
                  </button>
                  <i className={css.back} />
                </div>
              );
            })}
          </div>
          {N > 1 && (
            <>
              <button type="button" className={`${css.arrow} left-0`} aria-label="The player before" onClick={() => turn(-1)}>
                <ChevronLeft size={32} aria-hidden="true" />
              </button>
              <button type="button" className={`${css.arrow} right-0`} aria-label="The next player" onClick={() => turn(1)}>
                <ChevronRight size={32} aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        <div className="px-5">
          <div className="flex min-h-12 items-center justify-between gap-3">
            <h2 className="min-w-0 break-words pb-1 text-[32px] font-bold leading-none" aria-live="polite">
              {who.name}
            </h2>
            <label className="relative flex min-h-11 shrink-0 items-center gap-1.5 text-right text-[14.5px] leading-tight text-[#C9C4B8] focus-within:text-[#7DFF62]">
              <span>
                {fresh ? "Not played yet" : sort === "name" ? `${place} of ${played.length}, A to Z` : `${ordinal(place)} of ${played.length} by ${sorted.by}`}
                <span className="block text-[13px]">All time</span>
              </span>
              <ChevronDown size={16} aria-hidden="true" />
              <select aria-label="Put them in order of" value={sort} onChange={(e) => onSort(e.target.value as SortKey)} className="absolute inset-0 w-full cursor-pointer text-base opacity-0">
                {SORTS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <dl className={css.bars}>
            {bars.map((b) => {
              const wide = fresh ? 0 : Math.min(1, b.part) * (b.mid ? 50 : 100);
              const lost = b.mid && (b.net ?? 0) < 0;
              return (
                <div key={b.name}>
                  <dt className="text-[14.5px] text-[#FBF2E0]">{b.name}</dt>
                  <dd className={css.bar} data-mid={b.mid || undefined} aria-hidden="true">
                    <i data-down={lost || undefined} style={{ width: `${wide}%`, left: b.mid ? `${lost ? 50 - wide : 50}%` : 0 }} />
                  </dd>
                  <dd>
                    <b className={`block ${fresh ? "!text-[14.5px] text-[#C9C4B8]" : tone(b.net ?? 0)}`}>{fresh ? "None yet" : b.text}</b>
                  </dd>
                </div>
              );
            })}
          </dl>
          <div className="mt-4 flex justify-center gap-3">
            <Link href={`/profile/${profileSlug(who.name)}`} className={GO}>
              See profile
            </Link>
            {!fresh && played.length > 1 && (
              <Link href={rivalsHref(who.name)} className={PLAIN}>
                Versus
              </Link>
            )}
          </div>
        </div>

        {N > 1 && (
          <div className={`mt-2 ${css.minis}`} data-per={MINI} {...hands} aria-hidden="true">
            <div>
              {laps.flatMap((lap) =>
                players.map((p, i) => {
                  const off = i + lap * N - along;
                  const far = Math.abs(off);
                  if (far > 6) return null;
                  return (
                    <button
                      key={`${lap}-${p.name}`}
                      type="button"
                      tabIndex={-1}
                      data-on={far < 0.5 || undefined}
                      className={css.mini}
                      onClick={() => choose(i)}
                      style={{ transform: `translateX(${off * MINI + Math.max(-1, Math.min(1, off)) * 11}px) scale(${1 + 0.24 * Math.max(0, 1 - far)})`, opacity: Math.max(0.25, Math.min(1, 1.15 - far * 0.17)) }}
                    >
                      <span>
                        <TallPhoto name={p.name} avatarUrl={photos[p.name] ?? p.avatarUrl} size={52} />
                      </span>
                    </button>
                  );
                }),
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
