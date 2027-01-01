"use client";

// Rivals: a clean half of the page each, and a chip on your stack for every
// night you finished ahead of the other one. All the sums arrive done, from
// src/lib/rivalries.ts on the server.

import Link, { useRouter } from "@/lib/groups/nav";
import { useEffect, useState, useTransition } from "react";
import { Brass, ChevronDown, ChevronRight, Pause, Play } from "@/components/icons";
import BackLink from "@/components/BackLink";
import { ChipPile } from "@/components/ChipStackShape";
import PlayerAvatar from "@/components/PlayerAvatar";
import RivalryChart from "@/components/LazyRivalryChart";
import ShareRivalryButton from "@/components/ShareRivalryButton";
import { ROW, RowWords } from "@/components/vault/Row";
import Seg from "@/components/vault/Seg";
import TallPhoto from "@/components/vault/TallPhoto";
import { WORDS } from "@/components/vault/kit";
import { formatCurrency } from "@/lib/format";
import { posterVersion } from "@/lib/poster-version";
import { profileSlug } from "@/lib/registered-players";
import { rivalsHref, MIN_SHARED_GAMES_FOR_RIVAL, type HeadToHead, type RivalryPair, type SharedGame } from "@/lib/rivalries";
import type { Span } from "@/lib/spans";
import { isWin } from "@/lib/win-rule";
import css from "./rivals.module.css";

/** How many rounds show before "Show all". */
const RECENT = 6;
/** The tallest a stack gets. After that a chip stands for more than one round. */
const MOST_CHIPS = 26;

const tone = (n: number) => (n > 0.005 ? "text-[#7DFF62]" : n < -0.005 ? "text-[#FF6F61]" : "");
const signed = (n: number) => formatCurrency(n, true);
const rounds = (n: number) => `${n} ${n === 1 ? "round" : "rounds"}`;

export default function RivalsView({
  players,
  h2h,
  pairs,
  avatarMap,
  spans,
  span,
}: {
  avatarMap: Record<string, string | null | undefined>;
  players: string[];
  h2h: HeadToHead | null;
  pairs: RivalryPair[];
  /** Which nights to count, when there's a choice worth giving. */
  spans: { key: Span; label: string }[];
  span: Span;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const a = h2h?.a ?? "";
  const b = h2h?.b ?? "";
  const open = (na: string, nb: string, when: Span = span) =>
    startTransition(() => router.push(`${rivalsHref(na, nb)}${when === "all" ? "" : `&when=${when}`}`, { scroll: false }));
  const shared = h2h?.games.length ?? 0;

  return (
    <div className={`relative mx-auto w-full max-w-[520px] pb-8 transition-opacity ${pending ? "opacity-60" : ""}`}>
      <div className="px-5 pt-1">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <BackLink fallbackHref="/leaderboards" fallbackLabel="Leaderboards" short className="min-w-0" />
          <button type="button" onClick={() => open(b, a)} disabled={!a || !b} className={`shrink-0 ${WORDS}`}>
            <Brass name="swap" size={20} />
            Swap players
          </button>
        </div>
        <h1 className="text-[26px] font-bold leading-tight">Rivals</h1>
        <p className="mb-3 mt-0.5 text-[15px] text-[#C9C4B8] text-balance">Who comes out ahead when they&apos;re both at the table?</p>
      </div>

      <div className={css.box}>
        <div className={css.halves}>
          <Half label="Player" name={a} other={b} players={players} photo={avatarMap[a]} onPick={(v) => open(v, b)} />
          <Half label="Opponent" name={b} other={a} players={players} photo={avatarMap[b]} onPick={(v) => open(a, v)} />
          <i aria-hidden="true" className={css.seam} />
        </div>
        {/* A new pair starts from their latest round. */}
        {h2h && shared > 0 && <Rounds key={`${a} ${b} ${span}`} h2h={h2h} />}
      </div>

      {shared === 0 && (
        <p className="px-8 pt-8 text-center text-[17px] leading-snug text-[#C9C4B8]">
          {!h2h ? "Pick two players to compare." : span === "all" ? `${a} and ${b} haven't shared a table yet.` : `${a} and ${b} didn't share a table in this time.`}
        </p>
      )}

      <div className="px-5">
        {spans.length > 0 && <Seg label="Which nights" options={spans} value={span} onChange={(when) => open(a, b, when)} className="mt-5" />}
        {h2h && shared > 0 && <Comparison h2h={h2h} avatarMap={avatarMap} />}

        {h2h && span === "all" && shared >= MIN_SHARED_GAMES_FOR_RIVAL && (
          <div className="mt-4">
            <ShareRivalryButton a={a} b={b} version={posterVersion(JSON.stringify(h2h))} className={WORDS} />
          </div>
        )}

        {pairs.length > 0 && (
          <section aria-label="Most played pairs" className="mt-7">
            <h2 className="mb-2 text-[19px] font-bold">Most played pairs</h2>
            {pairs.map((p) => {
              const showing = (p.a === a && p.b === b) || (p.a === b && p.b === a);
              return (
                <Link key={`${p.a}-${p.b}`} href={rivalsHref(p.a, p.b)} aria-current={showing ? "page" : undefined} className={ROW}>
                  <span className="flex shrink-0">
                    <PlayerAvatar name={p.a} avatarUrl={avatarMap[p.a]} size={40} className="rounded-full" />
                    <PlayerAvatar name={p.b} avatarUrl={avatarMap[p.b]} size={40} className="-ml-3 rounded-full" />
                  </span>
                  <RowWords title={`${p.a} and ${p.b}`} detail={showing ? "Showing now" : undefined} />
                  <span className="shrink-0 text-[15px] font-semibold text-[#C9C4B8]">
                    {p.sharedGames} {p.sharedGames === 1 ? "night" : "nights"}
                  </span>
                </Link>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}

/** One player's side: their photo opens their page, and their name changes who it is. */
function Half({ label, name, other, players, photo, onPick }: { label: string; name: string; other: string; players: string[]; photo?: string | null; onPick: (name: string) => void }) {
  return (
    <div className={css.half}>
      {name ? (
        <Link href={`/profile/${profileSlug(name)}`} aria-label={`See ${name}'s page`} className="absolute inset-0">
          <TallPhoto name={name} avatarUrl={photo} size={300} eager />
        </Link>
      ) : (
        <TallPhoto name="?" />
      )}
      <label className={css.name}>
        <span className="sr-only">{label}</span>
        <select value={name} onChange={(e) => onPick(e.target.value)}>
          {!name && <option value="">Pick a player</option>}
          {players.map((p) => (
            <option key={p} value={p} disabled={p.toLowerCase() === other.toLowerCase()}>
              {p}
            </option>
          ))}
        </select>
        <ChevronDown size={18} aria-hidden="true" className="pointer-events-none shrink-0" />
      </label>
    </div>
  );
}

/** The score as it stood after any round, with a slider through all of them. */
function Rounds({ h2h: { a, b, games } }: { h2h: HeadToHead }) {
  const [at, setAt] = useState(games.length);
  const [playing, setPlaying] = useState(false);
  const running = playing && at < games.length;
  useEffect(() => {
    if (!running) return;
    // Unhurried for a handful, and about ten seconds in all for a long history.
    const t = setTimeout(() => setAt((n) => n + 1), Math.max(90, Math.min(900, 10_000 / games.length)));
    return () => clearTimeout(t);
  }, [running, at, games.length]);

  const wins = (upTo: number, of: (g: SharedGame) => boolean) => games.slice(0, upTo).filter(of).length;
  const aWon = (g: SharedGame) => g.diff > 0.005;
  const bWon = (g: SharedGame) => g.diff < -0.005;
  const score = { a: wins(at, aWon), b: wins(at, bWon) };
  const level = at - score.a - score.b;
  const most = Math.max(wins(games.length, aWon), wins(games.length, bWon), 1);
  const per = Math.ceil(most / MOST_CHIPS);
  const thick = Math.min(9, 118 / Math.ceil(most / per));
  // Only as tall as the biggest stack gets, so a short rivalry isn't under a big gap.
  const tall = Math.max(74, thick * Math.ceil(most / per) + 26);
  const chips = (n: number) => (n ? Math.max(1, Math.round(n / per)) : 0);

  const now = games[at - 1];
  const gap = now.aCumulative - now.bCumulative;
  const standing = Math.abs(gap) < 0.005 ? "Dead level" : `${gap > 0 ? a : b} is ${formatCurrency(Math.abs(gap))} ahead`;

  return (
    <>
      <div className={css.score} role="img" aria-label={`Rounds won: ${a} ${score.a}, ${b} ${score.b}${level ? `, ${level} level` : ""}`}>
        <b className={score.a > score.b ? "text-[#7DFF62]" : undefined}>{score.a}</b>
        <svg viewBox={`0 0 150 ${tall}`}>
          <ChipPile x={12} y={tall - 8} width={54} thickness={thick} count={chips(score.a)} colour="green" chipClass="chip-drop" />
          <ChipPile x={84} y={tall - 8} width={54} thickness={thick} count={chips(score.b)} colour="green" start={3} chipClass="chip-drop" />
        </svg>
        <b className={score.b > score.a ? "text-[#7DFF62]" : undefined}>{score.b}</b>
      </div>
      <p className="text-center text-[14.5px] text-[#C9C4B8]">
        <b className="font-bold text-white">Rounds won</b>
        {level > 0 && `, ${level} level`}
        {per > 1 && `. 1 chip is ${per} rounds`}
      </p>

      <div className="px-5 pt-3">
        <div className="flex min-h-12 items-center justify-between gap-3">
          <p className="min-w-0 text-[17px] font-bold leading-tight text-balance">
            {standing} after {rounds(at)}
            {at < games.length && <span className="block text-[14.5px] font-medium text-[#C9C4B8]">{now.date}</span>}
          </p>
          {games.length > 1 && (
            <button
              type="button"
              className={`shrink-0 ${WORDS}`}
              onClick={() => {
                if (!running && at === games.length) setAt(1);
                setPlaying(!running);
              }}
            >
              {running ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
              {running ? "Pause" : "Play"}
            </button>
          )}
        </div>
        {games.length > 1 && (
          <input
            type="range"
            min={1}
            max={games.length}
            value={at}
            onChange={(e) => {
              setPlaying(false);
              setAt(Number(e.target.value));
            }}
            aria-label="Go through every round"
            aria-valuetext={`Round ${at}, ${now.date}. ${standing}`}
            className="h-11 w-full accent-[#7DFF62]"
          />
        )}
      </div>
    </>
  );
}

function Comparison({ h2h, avatarMap }: { h2h: HeadToHead; avatarMap: Record<string, string | null | undefined> }) {
  const [all, setAll] = useState(false);
  const { a, b, games, biggestSwing: swing, aAhead, bAhead } = h2h;
  const aNets = games.map((g) => g.aNet);
  const bNets = games.map((g) => g.bNet);
  const up = (nets: number[]) => Math.round((nets.filter((n) => isWin(n)).length / nets.length) * 100);
  const percent = (n: number) => `${n}%`;
  const tape: [string, number, number, (n: number) => string][] = [
    ["Profit", h2h.aNet, h2h.bNet, signed],
    ["Finished up", up(aNets), up(bNets), percent],
    ["Best night", Math.max(...aNets), Math.max(...bNets), signed],
    ["Worst night", Math.min(...aNets), Math.min(...bNets), signed],
  ];
  const ahead = (g: SharedGame) => (g.diff > 0 ? a : b);

  return (
    <>
      <section aria-label="Side by side" className="mt-5">
        <p className="text-center text-[15px] leading-snug text-[#C9C4B8] text-pretty">
          {aAhead === bAhead ? (
            <>
              Dead even across {games.length} shared {games.length === 1 ? "night" : "nights"}.
            </>
          ) : (
            <>
              <b className="font-bold text-white">{aAhead > bAhead ? a : b}</b> finished ahead more often, {Math.max(aAhead, bAhead)} of {games.length} shared {games.length === 1 ? "night" : "nights"}.
            </>
          )}
        </p>
        {tape.map(([what, x, y, say]) => {
          const even = Math.abs(x - y) < 0.005;
          // How the bar's shared out. Both always keep a little.
          const share = even ? 50 : Math.max(8, Math.min(92, 50 + ((x - y) / (Math.abs(x) + Math.abs(y))) * 42));
          const [left, right] = [!even && x > y, !even && y > x];
          return (
            <div key={what} className="pt-3">
              <p className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-2 text-[17px] font-bold">
                <span className={left ? "text-[#7DFF62]" : undefined}>
                  <span className="sr-only">{a} </span>
                  {say(x)}
                </span>
                <span className="text-[14.5px] font-medium text-[#C9C4B8]">{what}</span>
                <span className={`text-right ${right ? "text-[#7DFF62]" : ""}`}>
                  <span className="sr-only">{b} </span>
                  {say(y)}
                </span>
              </p>
              <span aria-hidden="true" className="mt-1.5 flex gap-[3px]">
                <i className={`h-1.5 rounded-full ${left ? "bg-[#7DFF62]" : "bg-white/20"}`} style={{ width: `${share}%` }} />
                <i className={`h-1.5 flex-1 rounded-full ${right ? "bg-[#7DFF62]" : "bg-white/20"}`} />
              </span>
            </div>
          );
        })}
      </section>

      {swing && (
        <section aria-label="Biggest swing" className="mt-7">
          <h2 className="mb-2 text-[19px] font-bold">Biggest swing</h2>
          <Link href={`/games/history/${swing.id}`} className={ROW}>
            <PlayerAvatar name={ahead(swing)} avatarUrl={avatarMap[ahead(swing)]} size={46} className="rounded-full" />
            <RowWords title={swing.date} detail={`${ahead(swing)}'s night`} />
            <span className="shrink-0 text-[17px] font-bold">{formatCurrency(Math.abs(swing.diff))}</span>
            <ChevronRight size={16} aria-hidden="true" className="-ml-2 shrink-0 text-[#C9C4B8]" />
          </Link>
        </section>
      )}

      <section aria-label="Night by night" className="mt-7">
        <h2 className="text-[19px] font-bold">Night by night</h2>
        <p className="text-[14.5px] text-[#C9C4B8]">Everything won and lost, added up as it went.</p>
        <p aria-hidden="true" className="mb-2 mt-2 flex flex-wrap gap-x-5 text-[14.5px] font-semibold">
          <span className="flex min-w-0 items-center gap-2">
            <i className="w-7 shrink-0 border-t-[3px] border-[#7DFF62]" />
            {a}
          </span>
          <span className="flex min-w-0 items-center gap-2">
            <i className="w-7 shrink-0 border-t-[3px] border-dashed border-[#E8C98F]" />
            {b}
          </span>
        </p>
        <div className="h-[240px]">
          <RivalryChart games={games} a={a} b={b} />
        </div>
      </section>

      <section aria-label="Every round" className="mt-7">
        <h2 className="text-[19px] font-bold">Every round</h2>
        <p className="mb-2 text-[14.5px] text-[#C9C4B8]">Newest first. Tap one to see the night.</p>
        {[...games]
          .reverse()
          .slice(0, all ? undefined : RECENT)
          .map((g, i) => {
            const level = Math.abs(g.diff) < 0.005;
            return (
              <Link key={g.id} href={`/games/history/${g.id}`} className={ROW}>
                {level ? <span className="size-[46px] shrink-0" /> : <PlayerAvatar name={ahead(g)} avatarUrl={avatarMap[ahead(g)]} size={46} className="rounded-full" />}
                <RowWords
                  title={g.date}
                  detail={
                    <>
                      <span className="block text-[14.5px]">
                        Round {games.length - i}, {level ? "level" : `${ahead(g)} by ${formatCurrency(Math.abs(g.diff))}`}
                      </span>
                      {[
                        [a, g.aNet],
                        [b, g.bNet],
                      ].map(([name, net]) => (
                        <span key={name} className="mr-3 inline-block text-[14.5px]">
                          {name} <b className={`whitespace-nowrap font-bold ${tone(net as number)}`}>{signed(net as number)}</b>
                        </span>
                      ))}
                    </>
                  }
                />
                <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-[#C9C4B8]" />
              </Link>
            );
          })}
        {games.length > RECENT && (
          <button type="button" aria-expanded={all} onClick={() => setAll((v) => !v)} className={WORDS}>
            {all ? "Show fewer" : `Show all ${rounds(games.length)}`}
          </button>
        )}
      </section>
    </>
  );
}
