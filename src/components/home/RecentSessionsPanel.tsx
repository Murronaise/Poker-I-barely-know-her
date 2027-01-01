"use client";

import { useMemo } from "react";
import Link from "@/lib/groups/nav";
import type { CSSProperties } from "react";
import { Crown, ChevronRight, History, Clock, Users } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { Skeleton } from "@/components/Skeleton";
import {
  PotGauge,
  TicketDateStub,
  TicketPerforation,
  potChipCount,
  sessionStory,
  winnerShare,
} from "@/components/SessionTicket";
import PointsNightTicket from "@/components/PointsNightTicket";
import { nightsInOrder, type PointsNight } from "@/lib/points-night";
import type { HistoricalGame } from "@/lib/historical-games";
import { formatMoney } from "@/lib/money";
import { rankTable } from "@/lib/guests";
import { OffSeason } from "@/components/festive/Festive";

type Props = {
  games: HistoricalGame[];
  pointsNights: PointsNight[];
  loaded: boolean;
  avatarsLoading: boolean;
  avatarMap: Record<string, string>;
  /** Delay for the CSS entrance (`rise-in`), in ms. */
  riseDelayMs?: number;
};

// Each session reads like a torn-off game ticket (shared pieces in
// SessionTicket.tsx, also used by /games' Past Sessions). Here the chip stack
// is scaled to the biggest pot of the four shown, so the stacks (and the
// winner's share bar) make one recent night look different from the next.

export default function RecentSessionsPanel({ games, pointsNights, loaded, avatarsLoading, avatarMap, riseDelayMs = 0 }: Props) {
  const recentSessions = useMemo(() => {
    const shown = nightsInOrder(games.slice(0, 4), pointsNights).slice(0, 4);
    const maxPot = Math.max(0, ...shown.map((n) => ("game" in n ? n.game.totalPot : 0)));
    return shown.map((n) => {
      if ("night" in n) return n;
      const g = n.game;
      const ranked = rankTable(g);
      const winner = ranked[0];
      const runnerUp = ranked[1];
      const share = winnerShare(winner?.cashOut, g.totalPot);
      const chips = potChipCount(g.totalPot, maxPot);
      const story = sessionStory(winner, runnerUp, share);

      return {
        id: g.id,
        date: g.date,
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
  }, [games, pointsNights]);

  return (
    <aside
      style={{ "--rise-delay": `${riseDelayMs}ms` } as CSSProperties}
      aria-label="Recent nights"
      className="rise-in flex flex-col bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 min-h-0 max-h-[420px] max-md:max-h-none lg:max-h-none"
    >
      <div className="flex items-center justify-between mb-3 shrink-0">
        <div className="flex items-center gap-3">
          <History className="text-[#7DFF62] drop-shadow-[0_0_6px_rgba(57,255,20,0.5)]" size={18} />
          <h2 className="text-lg md:text-xl font-black tracking-tight">Recent</h2>
        </div>
        <Link
          href="/games"
          className="inline-flex min-h-11 items-center -my-3 px-2 -mx-2 gap-1 text-sm font-bold text-white/70 hover:text-[#7DFF62] transition-colors"
        >
          View all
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
              if ("night" in s)
                return (
                  <div key={s.night.id} className={`rise-in ${i === 3 ? "max-md:hidden" : ""}`} style={{ "--rise-delay": `${riseDelayMs + 80 + i * 70}ms` } as CSSProperties}>
                    <PointsNightTicket night={s.night} avatarMap={avatarMap} latest={i === 0} />
                  </div>
                );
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
                      ? "border-[#7DFF62]/25 bg-[linear-gradient(135deg,rgba(57,255,20,0.09),rgba(57,255,20,0.015)_55%,rgba(0,0,0,0.2))] hover:border-[#7DFF62]/50 hover:shadow-[0_0_22px_rgba(57,255,20,0.18)]"
                      : "border-white/[0.06] bg-black/25 hover:border-[#7DFF62]/30 hover:bg-white/[0.04] hover:shadow-[0_0_18px_rgba(57,255,20,0.12)]"
                  } ${i === 3 ? "max-md:hidden" : ""}`}
                >
                  <TicketDateStub date={s.date} latest={latest} className="w-[52px] max-[359px]:w-[44px]" />
                  <TicketPerforation />

                  <div className="min-w-0 flex-1 py-2.5 pl-3 pr-2">
                    <div className="flex items-start gap-2.5">
                      <div className="relative shrink-0 mt-0.5">
                        <PlayerAvatar
                          festiveHat="gold"
                          name={s.winner.name}
                          avatarUrl={avatarMap[s.winner.name]}
                          size={36}
                          className="rounded-full border-2 border-yellow-400/50 shadow-[0_0_10px_rgba(232,201,143,0.2)]"
                        />
                        <OffSeason>
                          <Crown
                            size={13}
                            fill="currentColor"
                            className="absolute -top-1.5 -right-1 rotate-12 text-yellow-400 drop-shadow-[0_0_4px_rgba(232,201,143,0.7)]"
                          />
                        </OffSeason>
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
                              className={`ml-auto shrink-0 max-[359px]:hidden rounded-full border px-1.5 py-px text-xs font-black ${s.story.className}`}
                            >
                              {s.story.label}
                            </span>
                          )}
                        </div>
                        <p className="text-lg leading-tight font-black tabular-nums text-white">
                          {formatMoney(s.winner.cashOut)}
                        </p>
                        <p
                          className={`text-xs font-bold tabular-nums ${
                            positive ? "text-[#7DFF62]" : "text-red-400"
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
                          className="h-full rounded-full bg-gradient-to-r from-[#7DFF62]/70 to-[#7DFF62] shadow-[0_0_6px_rgba(57,255,20,0.6)]"
                          style={{ width: `${sharePct}%` }}
                        />
                      </div>
                      <span className="shrink-0 text-xs font-bold tabular-nums text-white/60">
                        {sharePct}% of pot
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center gap-x-2 gap-y-1 text-xs text-white/60 min-w-0">
                      {s.duration && (
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <Clock size={10} className="text-white/50" />
                          <span className="font-mono">{s.duration}</span>
                        </span>
                      )}
                      <span className="font-mono truncate">{s.blinds}</span>
                      <span className="inline-flex items-center gap-0.5 shrink-0">
                        <Users size={10} className="text-white/50" />
                        {s.playerCount}
                      </span>
                    </div>
                  </div>

                  {/* Pot gauge: chip stack scaled to the biggest pot shown */}
                  <PotGauge
                    id={`recent-${s.id}`}
                    chips={s.chips}
                    potLabel={formatMoney(s.pot).replace(/\.00$/, "")}
                    className="w-[54px] max-[359px]:w-[48px] pb-2.5 pr-2 pt-2"
                  />
                </Link>
              );
            })}
      </div>
    </aside>
  );
}
