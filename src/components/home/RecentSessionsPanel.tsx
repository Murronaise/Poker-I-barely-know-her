"use client";

import { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Crown, ChevronRight, History, Clock, Users } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { Skeleton } from "@/components/Skeleton";
import {
  ChipContactShadow,
  ChipGradientDefs,
  ChipShade,
  SideChip,
  chipGradientIds,
  type ChipPalette,
} from "@/components/ChipStackShape";
import type { HistoricalGame } from "@/lib/historical-games";
import { formatMoney } from "@/lib/money";
import { rankTable } from "@/lib/guests";

type Props = {
  games: HistoricalGame[];
  loaded: boolean;
  avatarsLoading: boolean;
  avatarMap: Record<string, string>;
  /** Delay for the CSS entrance (`rise-in`), in ms. */
  riseDelayMs?: number;
};

// Each session reads like a torn-off game ticket: a date stub on the left, the
// winner in the middle, and the pot drawn as a little stack of cyan chips on
// the right whose height is that night's pot against the biggest of the ones
// shown. The stacks (and the winner's share bar) are what make one night look
// different from the next at a glance.

const POT_CHIPS: ChipPalette = { base: "#22d3ee", dark: "#155e75" };
const MIN_CHIPS = 2;
const MAX_CHIPS = 7;
const CHIP_W = 30;
const CHIP_H = 5;
const STACK_SVG_H = MAX_CHIPS * CHIP_H + 6;

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const WEEKDAYS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

/** Split game-store's "1 May 2026" display date into stub parts. Computed in
 * UTC from the display string so server and client agree on the weekday. */
function dateStub(date: string): { day: string; month: string; weekday: string } | null {
  const m = /^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\s+(\d{4})$/.exec(date.trim());
  if (!m) return null;
  const monthIdx = MONTHS.indexOf(m[2].toUpperCase());
  if (monthIdx < 0) return null;
  const weekday = new Date(Date.UTC(Number(m[3]), monthIdx, Number(m[1]))).getUTCDay();
  return { day: m[1], month: MONTHS[monthIdx], weekday: WEEKDAYS[weekday] };
}

type Story = { label: string; className: string } | null;

const noopSubscribe = () => () => {};

function PotStack({ id, chips }: { id: string; chips: number }) {
  // SideChip places its edge marks with trig, and the server and browser can
  // disagree on the last digit of those floats — a hydration mismatch. The
  // stack is decoration, so draw it on the client only (same-size box on the
  // server so nothing shifts).
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!mounted) return <div aria-hidden="true" style={{ width: CHIP_W + 6, height: STACK_SVG_H }} />;
  const ids = chipGradientIds(`recent-${id}`);
  const x = 3;
  const base = STACK_SVG_H - 3;
  return (
    <svg
      width={CHIP_W + 6}
      height={STACK_SVG_H}
      viewBox={`0 0 ${CHIP_W + 6} ${STACK_SVG_H}`}
      aria-hidden="true"
      className="overflow-visible drop-shadow-[0_0_6px_rgba(34,211,238,0.25)]"
    >
      <ChipGradientDefs ids={ids} palette={POT_CHIPS} />
      {Array.from({ length: chips }, (_, i) => (
        <SideChip
          key={i}
          x={x}
          y={base - CHIP_H * (i + 1)}
          width={CHIP_W}
          height={CHIP_H}
          index={i}
          topExposed={i === chips - 1}
          ids={ids}
        />
      ))}
      <ChipShade x={x} y={base - CHIP_H * chips} width={CHIP_W} height={CHIP_H * chips} ids={ids} />
      <ChipContactShadow cx={x + CHIP_W / 2} y={base} width={CHIP_W} ids={ids} />
    </svg>
  );
}

export default function RecentSessionsPanel({ games, loaded, avatarsLoading, avatarMap, riseDelayMs = 0 }: Props) {
  const recentSessions = useMemo(() => {
    const shown = games.slice(0, 4);
    const maxPot = Math.max(0, ...shown.map((g) => g.totalPot));
    return shown.map((g) => {
      const ranked = rankTable(g);
      const winner = ranked[0];
      const runnerUp = ranked[1];
      const share = winner && g.totalPot > 0 ? Math.min(1, Math.max(0, winner.cashOut / g.totalPot)) : 0;
      const chips =
        maxPot > 0
          ? Math.max(MIN_CHIPS, Math.round(MIN_CHIPS + (MAX_CHIPS - MIN_CHIPS) * (g.totalPot / maxPot)))
          : MIN_CHIPS;

      // One short "how it went" tag per night, so the list isn't four
      // identical shapes. Close finishes beat runaways when both apply.
      let story: Story = null;
      if (winner && runnerUp && winner.net > 0) {
        const margin = winner.net - runnerUp.net;
        if (margin <= Math.max(2, winner.net * 0.1)) {
          story = { label: "Photo finish", className: "text-amber-300 border-amber-300/30 bg-amber-300/10" };
        } else if (share >= 0.5 || (runnerUp.net > 0 && winner.net >= runnerUp.net * 3)) {
          story = { label: "Runaway", className: "text-fuchsia-300 border-fuchsia-300/30 bg-fuchsia-300/10" };
        }
      }

      return {
        id: g.id,
        date: g.date,
        stub: dateStub(g.date),
        duration: g.duration,
        blinds: g.blinds,
        pot: g.totalPot,
        playerCount: ranked.length,
        share,
        chips,
        story,
        winner: winner ? { name: winner.name, net: winner.net, cashOut: winner.cashOut, buyIn: winner.buyIn } : null,
      };
    });
  }, [games]);

  return (
    <aside
      style={{ "--rise-delay": `${riseDelayMs}ms` } as CSSProperties}
      aria-label="Recent sessions"
      className="rise-in flex flex-col bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 min-h-0 max-h-[420px] max-md:max-h-none lg:max-h-none"
    >
      <div className="flex items-center justify-between mb-3 shrink-0">
        <div className="flex items-center gap-3">
          <History className="text-[#39FF14] drop-shadow-[0_0_6px_rgba(57,255,20,0.5)]" size={18} />
          <h2 className="text-base md:text-lg font-black tracking-widest uppercase">Recent</h2>
        </div>
        <Link
          href="/games"
          className="inline-flex items-center gap-1 text-xs font-bold tracking-widest uppercase text-white/50 hover:text-[#39FF14] transition-colors"
        >
          View All
          <ChevronRight size={12} />
        </Link>
      </div>

      <div className="flex-1 min-h-0 overflow-auto flex flex-col gap-2.5" aria-busy={avatarsLoading || !loaded}>
        {!loaded
          ? [0, 1, 2, 3].map((i) => (
              <Skeleton
                key={`recent-skeleton-${i}`}
                className={`h-[104px] rounded-xl ${i === 3 ? "max-md:hidden" : ""}`}
              />
            ))
          : recentSessions.map((s, i) => {
              if (!s.winner) return null;
              const positive = s.winner.net >= 0;
              const latest = i === 0;
              const sharePct = Math.round(s.share * 100);
              return (
                <Link
                  key={s.id}
                  href={`/games/history/${s.id}`}
                  aria-label={`${s.date}: ${s.winner.name} won, cashing out ${formatMoney(s.winner.cashOut)} from a ${formatMoney(s.pot)} pot`}
                  style={{ "--rise-delay": `${riseDelayMs + 80 + i * 70}ms` } as CSSProperties}
                  // Phones show three whole games; the panel grows to fit
                  // them rather than scrolling inside the page.
                  className={`rise-in group relative flex items-stretch overflow-hidden rounded-xl border transition-all duration-200 ${
                    latest
                      ? "border-[#39FF14]/25 bg-[linear-gradient(135deg,rgba(57,255,20,0.09),rgba(57,255,20,0.015)_55%,rgba(0,0,0,0.2))] hover:border-[#39FF14]/50 hover:shadow-[0_0_22px_rgba(57,255,20,0.18)]"
                      : "border-white/[0.06] bg-black/25 hover:border-[#39FF14]/30 hover:bg-white/[0.04] hover:shadow-[0_0_18px_rgba(57,255,20,0.12)]"
                  } ${i === 3 ? "max-md:hidden" : ""}`}
                >
                  {/* Date stub */}
                  <div
                    className={`relative flex w-[52px] max-[359px]:w-[44px] shrink-0 flex-col items-center justify-center py-2 ${
                      latest ? "bg-[#39FF14]/[0.07]" : "bg-white/[0.025]"
                    }`}
                  >
                    {s.stub ? (
                      <>
                        <span
                          className={`text-[9px] font-black tracking-[0.18em] ${
                            latest ? "text-[#39FF14]" : "text-white/45"
                          }`}
                        >
                          {s.stub.month}
                        </span>
                        <span className="text-[22px] leading-none font-black tabular-nums text-white my-0.5">
                          {s.stub.day}
                        </span>
                        {latest ? (
                          <span className="mt-0.5 rounded-full bg-[#39FF14] px-1 py-px text-[7px] font-black tracking-widest text-black shadow-[0_0_8px_rgba(57,255,20,0.6)]">
                            LATEST
                          </span>
                        ) : (
                          <span className="text-[9px] font-bold tracking-[0.14em] text-white/35">{s.stub.weekday}</span>
                        )}
                      </>
                    ) : (
                      <span className="px-1 text-center text-[10px] font-bold leading-tight text-white/70">{s.date}</span>
                    )}
                  </div>
                  {/* Perforation between stub and ticket */}
                  <div
                    aria-hidden="true"
                    className="w-px shrink-0 bg-[repeating-linear-gradient(to_bottom,rgba(255,255,255,0.18)_0_3px,transparent_3px_7px)]"
                  />

                  <div className="min-w-0 flex-1 py-2.5 pl-3 pr-2">
                    <div className="flex items-start gap-2.5">
                      <div className="relative shrink-0 mt-0.5">
                        <PlayerAvatar
                          name={s.winner.name}
                          avatarUrl={avatarMap[s.winner.name]}
                          size={36}
                          className="rounded-full border-2 border-yellow-400/50 shadow-[0_0_10px_rgba(250,204,21,0.2)]"
                        />
                        <Crown
                          size={13}
                          fill="currentColor"
                          className="absolute -top-1.5 -right-1 rotate-12 text-yellow-400 drop-shadow-[0_0_4px_rgba(250,204,21,0.7)]"
                        />
                      </div>
                      {/* Headline number is the winner's final stack (£81.50)
                          not the net (£56.50) — readers expected to see what
                          they walked away with. The net stays alongside it
                          because that's still the meaningful tracking figure
                          (cash-out − buy-in). */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="text-[13px] font-bold text-white/90 truncate">{s.winner.name}</p>
                          {s.story && (
                            <span
                              className={`ml-auto shrink-0 max-[359px]:hidden rounded-full border px-1.5 py-px text-[8px] font-black uppercase tracking-wider ${s.story.className}`}
                            >
                              {s.story.label}
                            </span>
                          )}
                        </div>
                        <p className="text-lg leading-tight font-black tabular-nums text-white">
                          {formatMoney(s.winner.cashOut)}
                        </p>
                        <p
                          className={`text-[11px] font-bold tabular-nums ${
                            positive ? "text-[#39FF14]" : "text-red-400"
                          }`}
                        >
                          {formatMoney(s.winner.net, { signed: true })}
                          <span className="max-[359px]:hidden"> profit</span>
                        </p>
                      </div>
                    </div>

                    {/* Winner's share of the pot */}
                    <div className="mt-2 flex items-center gap-2">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.07]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#39FF14]/70 to-[#39FF14] shadow-[0_0_6px_rgba(57,255,20,0.6)]"
                          style={{ width: `${sharePct}%` }}
                        />
                      </div>
                      <span className="shrink-0 text-[10px] font-bold tabular-nums text-white/45">
                        {sharePct}% of pot
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center gap-x-2 gap-y-1 text-[11px] text-white/45 min-w-0">
                      <span className="inline-flex items-center gap-1 shrink-0">
                        <Clock size={10} className="text-white/30" />
                        <span className="font-mono">{s.duration}</span>
                      </span>
                      <span className="font-mono truncate">{s.blinds}</span>
                      <span className="inline-flex items-center gap-0.5 shrink-0">
                        <Users size={10} className="text-white/30" />
                        {s.playerCount}
                      </span>
                    </div>
                  </div>

                  {/* Pot gauge: chip stack scaled to the biggest pot shown */}
                  <div className="flex w-[54px] max-[359px]:w-[48px] shrink-0 flex-col items-center justify-end gap-1 pb-2.5 pr-2 pt-2">
                    <PotStack id={s.id} chips={s.chips} />
                    <span className="text-[11px] font-black tabular-nums text-cyan-300 drop-shadow-[0_0_6px_rgba(34,211,238,0.45)]">
                      {formatMoney(s.pot).replace(/\.00$/, "")}
                    </span>
                    <span className="-mt-1 text-[8px] font-bold tracking-[0.2em] text-white/30">POT</span>
                  </div>
                </Link>
              );
            })}
      </div>
    </aside>
  );
}
