"use client";

import { SkeletonList } from "@/components/Skeleton";

import Link from "next/link";
import {
  Users,
  TrendingUp,
  TrendingDown,
  Search,
  ChevronRight,
  ArrowUpDown,
  X,
  BadgeCheck,
} from "lucide-react";
import { motion } from "framer-motion";
import PlayerAvatar from "@/components/PlayerAvatar";
import Sparkline from "@/components/Sparkline";
import { padSparklineTrend } from "@/lib/sparkline";
import { useEffect, useMemo, useState } from "react";
import { getStoredPlayers, removeStoredPlayer } from "@/lib/local-store";
import { type HistoricalGame } from "@/lib/historical-games";
import { setGameStoreCache } from "@/lib/game-store";
import { isWin } from "@/lib/win-rule";
import { aliasMapFromPairs, applyAliasesToGames } from "@/lib/player-aliases";
import { isRegistered, type RegisteredPlayerMap } from "@/lib/registered-players";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/format";
import { useIsMounted } from "@/lib/use-hydration";
import { isAdminDb } from "@/lib/auth";
import { getSignedInUser } from "@/lib/supabase/current-user";

type PlayerRow = {
  name: string;
  profit: number;
  winRate: number;
  sessions: number;
  lastPlayed: string;
  trend: number[];
  avatarUrl?: string | null;
  /** True if this player only exists in localStorage (not in any historical
   *  game). Local-only players can be removed; seed players cannot. */
  isLocal?: boolean;
};

// Derive the roster + per-player stats from real game history. Means the
// leaderboard, profile chart, and roster all stay in sync as new sessions
// land in historical-games.ts.
function computeSeedPlayers(games: HistoricalGame[]): PlayerRow[] {
  const byName = new Map<string, { date: string; net: number }[]>();
  // games is stored most-recent-first; reverse so we walk
  // chronologically for the running-net trend.
  [...games].reverse().forEach((g) => {
    g.players.forEach((p) => {
      // Poker net only — food is handled via the food settlement, never
      // baked into a player's headline profit.
      const net = p.cashOut - p.buyIn;
      if (!byName.has(p.name)) byName.set(p.name, []);
      byName.get(p.name)!.push({ date: g.date, net });
    });
  });

  return [...byName.entries()].map(([name, sessions]) => {
    const profit = sessions.reduce((sum, s) => sum + s.net, 0);
    const wins = sessions.filter((s) => isWin(s.net)).length;
    const winRate = Math.round((wins / sessions.length) * 100);
    // Running cumulative net — drives the sparkline trend.
    const trend = sessions.reduce<number[]>((acc, s) => {
      const last = acc.length > 0 ? acc[acc.length - 1] : 0;
      acc.push(Number((last + s.net).toFixed(2)));
      return acc;
    }, []);
    return {
      name,
      profit: Number(profit.toFixed(2)),
      winRate,
      sessions: sessions.length,
      lastPlayed: sessions[sessions.length - 1].date,
      // Padded to 6 points for 3+ sessions so the shape matches; 1-2 stay raw.
      trend: padSparklineTrend(trend),
    };
  });
}

type SortKey = "name" | "profit" | "winRate" | "sessions";

const sortOptions: { key: SortKey; label: string }[] = [
  { key: "name", label: "A → Z" },
  { key: "profit", label: "Profit" },
  { key: "winRate", label: "Win %" },
  { key: "sessions", label: "Sessions" },
];

const formatProfit = (p: number) => formatCurrency(p, true);

function computeLocalPlayers(seed: PlayerRow[]): { rows: PlayerRow[]; avatarMap: Record<string, string> } {
  if (typeof window === "undefined") return { rows: [], avatarMap: {} };
  const stored = getStoredPlayers();
  const seedNames = new Set(seed.map((p) => p.name.toLowerCase()));
  const rows: PlayerRow[] = stored
    .filter((p) => !seedNames.has(p.name.toLowerCase()))
    .map((p) => ({
      name: p.name,
      profit: 0,
      winRate: 0,
      sessions: 0,
      lastPlayed: "Never",
      trend: [0, 0, 0, 0, 0, 0],
      avatarUrl: p.avatarUrl ?? null,
      isLocal: true,
    }));
  const avatarMap: Record<string, string> = {};
  stored.forEach((p) => {
    if (p.avatarUrl) avatarMap[p.name] = p.avatarUrl;
  });
  return { rows, avatarMap };
}

type Props = {
  /** Effective games, newest first, from the server cache. */
  games: HistoricalGame[];
  /** Admin name merges as [alias, canonical] pairs. */
  aliasPairs: [string, string][];
  avatarMap: Record<string, string>;
  /** Registered accounts' player names (user_directory), newest first. */
  registeredNames: string[];
};

export default function PlayersClient({ games: rawGames, aliasPairs, avatarMap: serverAvatarMap, registeredNames }: Props) {
  // The roster and its stats use the games with name merges applied.
  const games = useMemo(
    () => applyAliasesToGames(rawGames, aliasMapFromPairs(aliasPairs)),
    [rawGames, aliasPairs],
  );
  // Players added only in this browser (localStorage) are read after mount so
  // the server render and the first client render match.
  const mounted = useIsMounted();
  const [removedLocal, setRemovedLocal] = useState<Set<string>>(new Set());
  const local = useMemo(
    () => (mounted ? computeLocalPlayers(computeSeedPlayers(games)) : { rows: [] as PlayerRow[], avatarMap: {} as Record<string, string> }),
    [mounted, games],
  );
  const extraPlayers = useMemo(() => local.rows.filter((p) => !removedLocal.has(p.name)), [local, removedLocal]);
  const avatarMap = useMemo(() => {
    const merged = { ...serverAvatarMap, ...local.avatarMap };
    for (const n of removedLocal) delete merged[n];
    return merged;
  }, [serverAvatarMap, local, removedLocal]);
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const isLoading = false;
  const registered = useMemo<RegisteredPlayerMap>(() => {
    const m: RegisteredPlayerMap = new Map();
    for (const name of registeredNames) m.set(name.toLowerCase(), name);
    return m;
  }, [registeredNames]);
  // Only admins can add roster rows (RLS + /players/new layout enforce it);
  // players don't see the button at all.
  const [isAdminUser, setIsAdminUser] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();
    getSignedInUser(sb).then(async (me) => {
      const admin = await isAdminDb(sb, me?.email);
      if (!cancelled) setIsAdminUser(admin);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Warm the browser-side games cache so other pages that still read it open instantly.
  // (names as written on the night; money screens read this cache)
  useEffect(() => {
    setGameStoreCache(rawGames);
  }, [rawGames]);


  const seedPlayers = useMemo(() => computeSeedPlayers(games), [games]);

  // Remove a locally-stored player (Test/Another etc). Only available for
  // rows with isLocal === true; seed players from historical games can't be
  // deleted from the UI.
  const handleRemoveLocalPlayer = (name: string) => {
    if (!confirm(`Remove ${name} from your local roster? Their stored avatar will also be cleared.`)) return;
    removeStoredPlayer(name);
    setRemovedLocal((prev) => new Set(prev).add(name));
  };

  // Synthesize a row for any signed-up account whose player_name isn't already
  // covered by historical games or the local roster. Without this, a brand-new
  // signup is invisible on /players until they actually play a session.
  const registeredOnly = useMemo<PlayerRow[]>(() => {
    const known = new Set<string>([
      ...seedPlayers.map((p) => p.name.toLowerCase()),
      ...extraPlayers.map((p) => p.name.toLowerCase()),
    ]);
    return [...registered.entries()]
      .filter(([lower]) => !known.has(lower))
      .map(([, displayName]) => ({
        name: displayName,
        profit: 0,
        winRate: 0,
        sessions: 0,
        lastPlayed: "Never",
        trend: [0, 0, 0, 0, 0, 0],
      }));
  }, [registered, extraPlayers, seedPlayers]);

  const allPlayers = useMemo(() => {
    const seedNames = new Set(seedPlayers.map((p) => p.name.toLowerCase()));
    const localRows = extraPlayers.filter((p) => !seedNames.has(p.name.toLowerCase()));
    return [...seedPlayers, ...localRows, ...registeredOnly];
  }, [seedPlayers, extraPlayers, registeredOnly]);

  const visiblePlayers = useMemo(() => {
    const filtered = allPlayers.filter((p) =>
      p.name.toLowerCase().includes(query.trim().toLowerCase())
    );
    const sorted = [...filtered].sort((a, b) => {
      switch (sortKey) {
        case "profit":
          return b.profit - a.profit;
        case "winRate":
          return b.winRate - a.winRate;
        case "sessions":
          return b.sessions - a.sessions;
        case "name":
          return a.name.localeCompare(b.name);
      }
    });
    return sorted;
  }, [allPlayers, query, sortKey]);

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="flex-1 flex flex-col md:min-h-0 md:overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5"
    >
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-5 gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/20 shrink-0">
            <Users className="text-[#39FF14]" size={22} />
          </div>
          <div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
              Player Roster
            </h1>
            <p className="text-white/50 text-base mt-2">All tracked players and their lifetime stats.</p>
          </div>
        </div>

        <div className="flex flex-col md:flex-row w-full md:w-auto gap-3">
          <div className="w-full md:w-72 relative">
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40"
              size={16}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search players..."
              className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 pl-10 pr-4 text-base text-white focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14] transition-all"
            />
          </div>

{isAdminUser && (
                    <Link href="/players/new" className="w-full md:w-auto">
            <button className="w-full md:w-auto relative group overflow-hidden rounded-xl p-[1px]">
              <span className="absolute inset-0 bg-gradient-to-r from-[#39FF14] to-cyan-400 rounded-xl opacity-70 group-hover:opacity-100 transition-opacity blur-sm"></span>
              <div className="relative bg-black/50 backdrop-blur-xl px-5 py-2.5 rounded-xl flex items-center justify-center gap-2 border border-white/10 group-hover:border-[#39FF14]/50 transition-colors whitespace-nowrap">
                <span className="font-bold tracking-wide text-white group-hover:text-[#39FF14] transition-colors uppercase text-base">
                  Add Player
                </span>
              </div>
            </button>
          </Link>
          )}
        </div>
      </div>

      <div className="md:flex-1 md:min-h-0 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl flex flex-col md:overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-white/10 shrink-0 flex-wrap">
          <div className="flex items-center gap-3">
            <Users className="text-[#39FF14]" size={18} />
            <h2 className="text-base md:text-lg font-black tracking-widest uppercase">All Players</h2>
            <span className="text-xs font-bold tracking-widest uppercase text-white/40 px-2 py-0.5 rounded-full bg-white/5 border border-white/10 min-w-[1.5rem] text-center">
              {isLoading ? "…" : visiblePlayers.length}
            </span>
          </div>

          <div className="flex items-center gap-1 bg-black/30 border border-white/10 rounded-lg p-1">
            <ArrowUpDown size={12} className="hidden min-[360px]:block text-white/30 ml-1.5 mr-0.5" />
            {sortOptions.map((opt) => (
              <button
                key={opt.key}
                onClick={() => setSortKey(opt.key)}
                className={`whitespace-nowrap text-xs md:text-sm font-bold min-[360px]:tracking-widest uppercase px-1 min-[360px]:px-2 md:px-2.5 py-1 rounded-md transition-colors ${
                  sortKey === opt.key
                    ? "bg-[#39FF14]/15 text-[#39FF14]"
                    : "text-white/50 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="md:flex-1 md:min-h-0 md:overflow-auto p-3 md:p-4">
          {isLoading ? (
            <SkeletonList rows={6} />
          ) : visiblePlayers.length === 0 ? (
            <div className="h-full flex items-center justify-center text-white/50">
              <p className="text-base font-bold uppercase tracking-widest">
                No players match &ldquo;{query}&rdquo;
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 md:gap-4">
              {visiblePlayers.map((player) => {
                const isPositive = player.profit >= 0;
                return (
                  <Link
                    key={player.name}
                    href={`/profile/${encodeURIComponent(player.name.toLowerCase().replace(/ /g, "-"))}`}
                  >
                    <div className={`relative group bg-black/20 hover:bg-[#39FF14]/[0.07] border border-white/5 hover:border-[#39FF14]/30 rounded-xl p-3 sm:p-4 transition-all cursor-pointer h-full flex gap-3 sm:gap-4 items-center sm:items-start ${player.isLocal ? "max-sm:pr-11" : ""}`}>
                      {/* Remove button — only for local-only players (Test
                          accounts etc). Stops propagation so it doesn't
                          navigate into the profile page. */}
                      {player.isLocal && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            handleRemoveLocalPlayer(player.name);
                          }}
                          className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-black/40 hover:bg-red-500/30 border border-white/10 hover:border-red-400/60 text-white/40 hover:text-red-400 flex items-center justify-center transition-colors"
                          title={`Remove ${player.name} from local roster`}
                          aria-label={`Remove ${player.name}`}
                        >
                          <X size={13} />
                        </button>
                      )}
                      {/* Phones: one slim row */}
                      <PlayerAvatar
                        name={player.name}
                        avatarUrl={avatarMap[player.name] ?? player.avatarUrl ?? undefined}
                        size={52}
                        className="sm:hidden rounded-full border-2 border-white/10 shrink-0"
                      />
                      <div className="sm:hidden flex-1 min-w-0">
                        <p className="flex items-center gap-1.5 text-base font-bold text-white/90">
                          <span className="truncate">{player.name}</span>
                          {isRegistered(registered, player.name) && (
                            <BadgeCheck size={13} className="text-[#39FF14] shrink-0" aria-label="Verified" />
                          )}
                        </p>
                        <p className="text-xs text-white/40">
                          {player.sessions} {player.sessions === 1 ? "game" : "games"} · {player.winRate}%<span className="max-[359px]:hidden"> won</span>
                        </p>
                      </div>
                      <div className="sm:hidden flex flex-col items-end gap-0.5 shrink-0">
                        <span className={`font-black text-base tabular-nums ${isPositive ? "text-[#39FF14]" : "text-red-400"}`}>
                          {formatProfit(player.profit)}
                        </span>
                        <Sparkline data={player.trend} positive={isPositive} width={64} height={18} />
                      </div>
                      <PlayerAvatar
                        name={player.name}
                        avatarUrl={avatarMap[player.name] ?? player.avatarUrl ?? undefined}
                        size={100}
                        className="hidden sm:block rounded-full border-2 border-white/10 group-hover:border-[#39FF14]/50 transition-colors shrink-0"
                      />

                      <div className="hidden sm:flex flex-1 min-w-0 flex-col gap-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h3 className="text-lg font-bold text-white/90 group-hover:text-white transition-colors line-clamp-2 break-words">
                                {player.name}
                              </h3>
                              {isRegistered(registered, player.name) && (
                                <BadgeCheck
                                  size={14}
                                  className="text-[#39FF14] shrink-0"
                                  aria-label="Verified — claimed by a registered account"
                                />
                              )}
                            </div>
                            <p className="text-sm text-white/40 truncate">
                              {player.lastPlayed}
                            </p>
                          </div>
                          <ChevronRight
                            size={18}
                            className="text-white/20 group-hover:text-[#39FF14] transition-colors shrink-0 mt-0.5"
                          />
                        </div>

                        <div className="flex items-end justify-between gap-2">
                          <div>
                            <p className="text-xs text-white/40 uppercase font-bold tracking-widest mb-0.5">
                              Profit
                            </p>
                            <div className="flex items-center gap-1.5">
                              {isPositive ? (
                                <TrendingUp size={12} className="text-[#39FF14]" />
                              ) : (
                                <TrendingDown size={12} className="text-red-400" />
                              )}
                              <span
                                className={`font-black text-lg ${
                                  isPositive ? "text-[#39FF14]" : "text-red-400"
                                }`}
                              >
                                {formatProfit(player.profit)}
                              </span>
                            </div>
                          </div>
                          <Sparkline
                            data={player.trend}
                            positive={isPositive}
                            width={70}
                            height={24}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/5">
                          <div>
                            <p className="text-xs text-white/40 uppercase font-bold tracking-widest">
                              Win %
                            </p>
                            <p className="text-base font-bold text-white/80">{player.winRate}%</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-white/40 uppercase font-bold tracking-widest">
                              Sessions
                            </p>
                            <p className="text-base font-bold text-white/80">{player.sessions}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </motion.main>
  );
}
