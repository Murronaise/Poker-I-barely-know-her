"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowDown, ArrowUp, ChevronDown, Minus, Sparkles, TrendingUp } from "lucide-react";
import type { HistoricalGame } from "@/lib/historical-games";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchSavedGames } from "@/lib/games-db";
import { fetchDeletedGameIds } from "@/lib/soft-delete-db";
import { getDeletedGameIds } from "@/lib/local-store";
import { getEffectiveHistoricalGamesWith } from "@/lib/game-store";
import { fetchAliasMap } from "@/lib/aliases-db";
import { isNegativeFormatted } from "@/lib/money";
import type { PointsNight } from "@/lib/points-night";
import { fetchPointsNights } from "@/lib/points-nights-db";
import { applyAliasesToGames, applyAliasesToPointsNights, canonicalisePlayerName, type AliasMap } from "@/lib/player-aliases";
import {
  computeLeaderboardPositionChanges,
  headlineMoves,
  type CategoryPositionChanges,
  type PositionChange,
} from "@/lib/leaderboard-data";

type FinishedPlayer = {
  name: string;
  buyIn: number;
  cashOut: number | null;
  foodSpend: number;
};

/**
 * End-game panel: how this game moved every player on every leaderboard.
 *
 * Rankings are computed from the effective games list with this game left
 * out ("before") and added as the newest game ("after"). It reads the saved
 * games directly instead of through fetchEffectiveGames so it never warms
 * the shared game-store cache while the page's own save is still running.
 */
export default function LeaderboardShifts({
  gameId,
  players,
  location,
}: {
  gameId: string;
  players: FinishedPlayer[];
  location: string;
}) {
  const [games, setGames] = useState<HistoricalGame[] | null>(null);
  const [aliases, setAliases] = useState<AliasMap>(() => new Map());
  const [pointsNights, setPointsNights] = useState<PointsNight[]>([]);

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();
    // Admin name merges, so "Tobby" and "Toby" are one player in these
    // rankings and unlocks. A failed read just means no merges.
    fetchAliasMap(sb).then((map) => {
      if (!cancelled) setAliases(map);
    });
    // They count towards the league, so its places depend on them.
    fetchPointsNights(sb)
      .then((nights) => !cancelled && setPointsNights(nights))
      .catch(() => {});
    Promise.all([fetchDeletedGameIds(sb), fetchSavedGames(sb)])
      .then(([remoteDeleted, saved]) => {
        const deleted = new Set<string>([...remoteDeleted, ...getDeletedGameIds()]);
        return getEffectiveHistoricalGamesWith(deleted, saved);
      })
      .catch(() => getEffectiveHistoricalGamesWith(getDeletedGameIds()))
      .then((list) => {
        if (!cancelled) setGames(list);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const boards = useMemo<CategoryPositionChanges[] | null>(() => {
    if (!games) return null;
    const now = new Date();
    const thisGame: HistoricalGame = {
      id: gameId,
      date: now.toISOString(),
      playedAt: now.toISOString(),
      duration: "",
      blinds: "",
      totalPot: players.reduce((s, p) => s + p.buyIn, 0),
      location,
      players: players.map((p) => ({
        name: p.name,
        buyIn: p.buyIn,
        cashOut: p.cashOut ?? 0,
        food: p.foodSpend,
      })),
    };
    const [merged] = applyAliasesToGames([thisGame], aliases);
    return computeLeaderboardPositionChanges(applyAliasesToGames(games, aliases), merged, applyAliasesToPointsNights(pointsNights, aliases));
  }, [games, pointsNights, aliases, gameId, players, location]);

  const headlines = useMemo(() => (boards ? headlineMoves(boards) : []), [boards]);
  // Fifteen boards is a lot of scrolling for the end of a night, so they stay
  // folded behind the moves that matter.
  const [showAll, setShowAll] = useState(false);

  return (
    <section className="mt-8" aria-labelledby="leaderboard-shifts-title">
      <div className="flex items-center gap-3 mb-4">
        <div className="p-2.5 bg-cyan-400/10 rounded-xl border border-cyan-400/20 shrink-0">
          <TrendingUp className="text-cyan-400" size={20} />
        </div>
        <div>
          <h2
            id="leaderboard-shifts-title"
            className="text-xl md:text-2xl font-black tracking-tight uppercase leading-none"
          >
            Leaderboard Shake-up
          </h2>
          <p className="text-white/60 mt-1 text-sm md:text-base">
            Tonight&apos;s biggest climbs.
          </p>
        </div>
      </div>

      {!boards ? (
        <div className="h-48 rounded-2xl bg-white/5 border border-white/10 animate-pulse" aria-busy="true" />
      ) : (
        <>
          {headlines.length > 0 ? (
            <ul className="overflow-hidden rounded-2xl border border-white/10 bg-white/5 divide-y divide-white/5">
              {headlines.map(({ slug, board, change }) => (
                <li key={change.player}>
                  <Link
                    href={`/leaderboards?category=${slug}`}
                    className="flex min-h-13 items-center gap-3 px-4 py-2 transition-colors hover:bg-white/[0.06] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#39FF14]/60"
                  >
                    <MoveBadge change={change} />
                    <span className="min-w-0 flex-1 text-sm leading-snug text-white/70">
                      <span className="sr-only">Up {change.delta}: </span>
                      <span className="font-bold text-white">{change.player}</span>{" "}
                      {change.after === 1 ? "takes the top spot on" : `climbs to #${change.after} on`}{" "}
                      <span className="font-bold text-white/85">{board}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white/60">
              Nobody climbed a leaderboard tonight.
            </p>
          )}
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            aria-expanded={showAll}
            className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 text-sm font-bold text-white/80 transition-colors hover:border-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60"
          >
            {showAll ? "Hide the boards" : `See all ${boards.length} boards`}
            <ChevronDown size={16} aria-hidden="true" className={`transition-transform ${showAll ? "rotate-180" : ""}`} />
          </button>
          {showAll && (
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
              {boards.map((board, i) => (
                <BoardCard key={board.slug} board={board} index={i} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function BoardCard({ board, index }: { board: CategoryPositionChanges; index: number }) {
  // Everyone who played, plus anyone else this game bumped up or down.
  const shown = board.changes.filter((c) => c.played || c.delta !== 0);
  const moved = board.changes.some((c) => c.delta !== 0 || c.before === null);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.04, 0.6), duration: 0.35, ease: "easeOut" }}
      className={`bg-white/5 backdrop-blur-xl border rounded-2xl overflow-hidden transition-shadow ${
        moved
          ? "border-white/10 hover:shadow-[0_0_20px_rgba(57,255,20,0.15)]"
          : "border-white/5 opacity-70"
      }`}
    >
      <Link
        href={`/leaderboards?category=${board.slug}`}
        className="flex items-baseline justify-between gap-3 px-4 py-2.5 border-b border-white/10 bg-black/30 hover:bg-black/40 transition-colors"
      >
        <h3 className="font-black uppercase tracking-widest text-sm text-white/80 truncate">
          {board.title}
        </h3>
        <span className="text-xs font-bold uppercase tracking-widest text-white/60 shrink-0">
          {board.metricLabel}
        </span>
      </Link>
      {shown.length === 0 ? (
        <p className="px-4 py-3 text-sm text-white/55">No one from tonight is on this board yet.</p>
      ) : (
        <ul className="divide-y divide-white/5">
          {shown.map((c) => (
            <ShiftRow key={c.player} change={c} signed={board.signed} />
          ))}
        </ul>
      )}
    </motion.div>
  );
}

function ShiftRow({ change: c, signed }: { change: PositionChange; signed?: boolean }) {
  const negative = isNegativeFormatted(c.value);
  const valueClass = !signed ? "text-white/70" : negative ? "text-red-400" : "text-[#39FF14]";
  const label =
    c.before === null
      ? `${c.player} enters at #${c.after}`
      : c.delta > 0
        ? `${c.player} up ${c.delta} from #${c.before} to #${c.after}`
        : c.delta < 0
          ? `${c.player} down ${-c.delta} from #${c.before} to #${c.after}`
          : `${c.player} stays #${c.after}`;

  return (
    <li
      aria-label={label}
      className={`flex items-center gap-3 px-4 py-2 min-h-11 ${c.played ? "" : "opacity-55"}`}
    >
      <span className="w-8 shrink-0 text-right font-black tabular-nums text-white/60">#{c.after}</span>
      <MoveBadge change={c} />
      <span className={`flex-1 min-w-0 truncate ${c.played ? "font-bold text-white" : "text-white/70"}`}>
        {c.player}
      </span>
      <span className={`shrink-0 font-black tabular-nums text-sm ${valueClass}`}>{c.value}</span>
    </li>
  );
}

function MoveBadge({ change: c }: { change: PositionChange }) {
  const base =
    "inline-flex items-center justify-center gap-0.5 w-12 shrink-0 rounded-md border px-1 py-0.5 text-xs font-black tabular-nums";
  if (c.before === null) {
    return (
      <span className={`${base} border-cyan-400/40 bg-cyan-400/10 text-cyan-400`} aria-hidden="true">
        <Sparkles size={11} /> NEW
      </span>
    );
  }
  if (c.delta > 0) {
    return (
      <span
        className={`${base} border-[#39FF14]/40 bg-[#39FF14]/10 text-[#39FF14] shadow-[0_0_10px_rgba(57,255,20,0.25)]`}
        aria-hidden="true"
      >
        <ArrowUp size={12} strokeWidth={3} />+{c.delta}
      </span>
    );
  }
  if (c.delta < 0) {
    return (
      <span className={`${base} border-red-400/40 bg-red-400/10 text-red-400`} aria-hidden="true">
        <ArrowDown size={12} strokeWidth={3} />
        {c.delta}
      </span>
    );
  }
  return (
    <span className={`${base} border-white/10 bg-white/5 text-white/50`} aria-hidden="true">
      <Minus size={12} />
    </span>
  );
}
