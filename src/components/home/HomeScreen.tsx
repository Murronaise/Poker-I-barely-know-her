"use client";

// The screen on Home's wall. Swipe it, tap a dot, or leave it and it turns by itself until you touch it.

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "@/lib/groups/nav";
import { formatMoneyPence } from "@/lib/money";
import type { HistoricalGame } from "@/lib/historical-games";
import { formatStartTime, ordinal } from "@/lib/format";
import { nameNights } from "@/lib/playable-weekends";
import { biggestPot, hoursOf, potsOf, runningTotal, type YearOnHome } from "./home-year";
import { nightPart } from "./night-bits";
import type { NextGame } from "./use-next-game";
import css from "./home.module.css";

const TURN_MS = 6500;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** `beside`: something sits to the right of it, so it has less room. */
const Total = ({ pence, beside = false }: { pence: number; beside?: boolean }) => {
  const text = formatMoneyPence(pence, { signed: true });
  return (
    <p className={`${css.big} ${pence < 0 ? css.down : css.up}`} data-size={text.length + (beside ? 3 : 0) > 10 ? "small" : text.length + (beside ? 3 : 0) > 7 ? "middle" : undefined}>
      {text}
    </p>
  );
};

/** Your money, night by night. It draws itself in the first time it's seen. */
function ProfitLine({ line, seen }: { line: number[]; seen: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = line.join();
  useEffect(() => {
    const c = ref.current;
    const q = c?.getContext("2d");
    if (!c || !q || !seen) return;
    const v = key.split(",").map(Number);
    c.width = 1020;
    c.height = 312;
    const low = Math.min(...v);
    const high = Math.max(...v);
    const x = (i: number) => 16 + (i / Math.max(1, v.length - 1)) * 300;
    // An early peak would run into the figure above it, so that one's drawn lower.
    const y = (n: number) => 94 - ((n - low) / (high - low || 1)) * (v.indexOf(high) < v.length * 0.6 ? 58 : 80);
    const down = v[v.length - 1] < 0;
    const [ink, glow, dot] = down ? ["#ff6f61", "#ff6f61", "#ffd9d4"] : ["#7dff62", "#39ff14", "#d9ffd0"];
    const still = calm();
    let from = 0;
    let frame = 0;
    const draw = (t: number) => {
      from ||= t;
      const u = still ? 1 : Math.min(1, (t - from) / 1100);
      const at = (v.length - 1) * (1 - (1 - u) ** 3);
      const whole = Math.floor(at);
      const ex = x(at);
      const ey = y(v[whole] + ((v[whole + 1] ?? v[whole]) - v[whole]) * (at - whole));
      const path = () => {
        q.beginPath();
        for (let i = 0; i <= whole; i++) q.lineTo(x(i), y(v[i]));
        q.lineTo(ex, ey);
      };
      q.setTransform(3, 0, 0, 3, 0, 0);
      q.clearRect(0, 0, 340, 104);
      q.strokeStyle = "#ffffff30";
      q.setLineDash([3, 4]);
      q.lineWidth = 1;
      q.beginPath();
      q.moveTo(16, y(0));
      q.lineTo(316, y(0));
      q.stroke();
      q.setLineDash([]);
      path();
      q.lineTo(ex, 104);
      q.lineTo(16, 104);
      q.closePath();
      const fade = q.createLinearGradient(0, 10, 0, 104);
      fade.addColorStop(0, `${glow}33`);
      fade.addColorStop(1, `${glow}00`);
      q.fillStyle = fade;
      q.fill();
      path();
      q.strokeStyle = ink;
      q.lineWidth = 2.2;
      q.lineJoin = "round";
      q.shadowColor = glow;
      q.shadowBlur = 14;
      q.stroke();
      q.fillStyle = dot;
      q.beginPath();
      q.arc(ex, ey, 3.6, 0, 7);
      q.fill();
      q.shadowBlur = 0;
      if (u < 1) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [key, seen]);
  return <canvas ref={ref} className={css.line} aria-hidden="true" />;
}

const Facts = ({ facts }: { facts: [string, string][] }) => (
  <div className={css.facts}>
    {facts.map(([figure, what]) => (
      <div key={what}>
        <b>{figure}</b>
        <span>{what}</span>
      </div>
    ))}
  </div>
);

/** What the last page says about the next game. */
function nextWords(next: NextGame): { right: string; title: string; detail: string; go: string; href: string } {
  if (next?.kind === "confirmed") {
    const time = formatStartTime(next.startTime);
    return {
      right: next.countdown,
      title: nightPart(next.dateIso, { weekday: "short", day: "numeric", month: "short" }),
      detail: `${time ? `${time}, ` : ""}${next.yes ? `${next.yes} in so far` : "nobody's in yet"}`,
      go: next.myVote === "yes" ? "You're in" : next.myVote === "maybe" ? "Still a maybe?" : next.myVote === "no" ? "Changed your mind?" : "Are you in?",
      href: `/games/poll?date=${next.dateIso}`,
    };
  }
  if (next?.kind === "open") {
    const nights = next.leader?.nights ?? [];
    return {
      right: "Not set yet",
      title: !next.leader ? "When can you play?" : nights.length > 1 ? `${nameNights(nights, { weekday: "short", joiner: "or" })}?` : `${nameNights(nights)}'s in front`,
      detail: !next.leader ? "Nobody's in yet. Be the first." : `${next.leader.yes} in ${nights.length > 1 ? "for each" : "so far"}`,
      go: next.voted ? "See the votes" : "Pick your nights",
      href: "/games/poll",
    };
  }
  return { right: "", title: "No game planned", detail: "Dates show up here once there's a calendar to vote on.", go: "Open polls", href: "/games/poll" };
}

export default function HomeScreen({
  me,
  games,
  onHome,
  standing,
  playerCount,
  nightCount,
  next,
  nextLoading,
}: {
  /** Whose screen it is, or null when nobody's signed in. */
  me: string | null;
  /** Newest first. */
  games: HistoricalGame[];
  onHome: YearOnHome;
  /** "2nd of 9, £15.61 behind Kai" over all time. */
  standing: string | null;
  playerCount: number;
  /** Every night, points nights too. */
  nightCount: number;
  next: NextGame;
  nextLoading: boolean;
}) {
  const reel = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const [at, setAt] = useState(0);

  const { year, nights, table } = onHome;
  const mine = me ? runningTotal([...games].reverse(), me) : [0];
  const year_ = me ? runningTotal(nights, me) : [0];
  const place = table.findIndex((p) => p.name === me);
  const form = me
    ? games
        .flatMap((g) => {
          const p = g.players.find((x) => x.name === me);
          return p ? [Math.round((p.cashOut - p.buyIn) * 100)] : [];
        })
        .slice(0, 5)
    : [];
  const words = nextWords(next);

  const pages: { name: string; body: ReactNode }[] = [];
  if (me && place >= 0)
    pages.push({
      name: `You in ${year}`,
      body: (
        <section>
          <h2 className={css.head}>
            <span>You in {year}</span>
            <span>
              {ordinal(place + 1)} of {table.length}
            </span>
          </h2>
          <Total pence={year_[year_.length - 1]} />
          <ProfitLine line={year_} seen={at === pages.length} />
        </section>
      ),
    });
  if (me && mine.length > 1) {
    const page = pages.length;
    pages.push({
      name: "You, all time",
      body: (
        <section>
          <h2 className={css.head}>
            <span>All time</span>
            <span className="truncate">{standing}</span>
          </h2>
          <Total pence={mine[mine.length - 1]} beside />
          <div className={css.form} role="img" aria-label={`Your last ${form.length} nights, newest first: ${form.map((n) => (n > 0 ? "won" : n < 0 ? "lost" : "level")).join(", ")}`}>
            {form.map((n, i) => (
              <i key={i} className={n > 0 ? "text-[#7DFF62]" : n < 0 ? "text-[#FF6F61]" : "text-[#C9C4B8]"}>
                {n > 0 ? "W" : n < 0 ? "L" : "–"}
              </i>
            ))}
          </div>
          <ProfitLine line={mine} seen={at === page} />
        </section>
      ),
    });
  }
  if (year)
    pages.push({
      name: `The group in ${year}`,
      body: (
        <section>
          <h2 className={css.head}>The group in {year}</h2>
          <Facts
            facts={[
              [String(nights.length), nights.length === 1 ? "night played" : "nights played"],
              [formatMoneyPence(potsOf(nights), { short: true }), "in the pots"],
              [formatMoneyPence(biggestPot(nights), { short: true }), "biggest pot"],
              [`${hoursOf(nights)}h`, "at the table"],
            ]}
          />
        </section>
      ),
    });
  pages.push({
    name: "The group, all time",
    body: (
      <section>
        <h2 className={css.head}>The group, all time</h2>
        <Facts
          facts={[
            [String(nightCount), nightCount === 1 ? "night played" : "nights played"],
            [formatMoneyPence(potsOf(games), { short: true }), "in the pots"],
            [formatMoneyPence(biggestPot(games), { short: true }), "biggest pot"],
            [String(playerCount), playerCount === 1 ? "player" : "players"],
          ]}
        />
      </section>
    ),
  });
  pages.push({
    name: "Next game",
    body: (
      <Link href={words.href} className={css.night}>
        <span className={css.head}>
          <span>Next game</span>
          <span>{nextLoading ? "" : words.right}</span>
        </span>
        {!nextLoading && (
          <>
            <b>{words.title}</b>
            <p>{words.detail}</p>
            <p>{words.go}</p>
          </>
        )}
      </Link>
    ),
  });
  const count = pages.length;

  const show = (i: number) => {
    const e = reel.current;
    e?.scrollTo({ left: i * e.clientWidth, behavior: calm() ? "auto" : "smooth" });
  };

  // Who you are arrives a moment after the page does, and your pages go in front.
  useEffect(() => {
    if (!touched.current) reel.current?.scrollTo({ left: 0 });
  }, [count]);

  useEffect(() => {
    if (calm()) return;
    const timer = setInterval(() => {
      if (!touched.current && !document.hidden) show((at + 1) % count);
    }, TURN_MS);
    return () => clearInterval(timer);
  }, [at, count]);

  return (
    <div className={css.screen} role="group" aria-label="Screen. Swipe for more.">
      <div
        ref={reel}
        className={css.reel}
        onPointerDown={() => (touched.current = true)}
        onKeyDown={() => (touched.current = true)}
        onScroll={(e) => setAt(Math.min(count - 1, Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth)))}
      >
        {pages.map((p) => (
          <div key={p.name} className="contents">
            {p.body}
          </div>
        ))}
      </div>
      <div className={css.pips}>
        {pages.map((p, i) => (
          <button
            key={p.name}
            type="button"
            aria-label={p.name}
            aria-current={i === at ? "true" : undefined}
            onClick={() => {
              touched.current = true;
              show(i);
            }}
          />
        ))}
      </div>
    </div>
  );
}
