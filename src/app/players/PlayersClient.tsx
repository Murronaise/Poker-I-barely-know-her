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
  Crown,
  CalendarDays,
  Trophy,
  Swords,
  BarChart3,
} from "lucide-react";
import PageTitle from "@/components/PageTitle";
import { askToConfirm } from "@/components/ConfirmDialog";
import { motion } from "framer-motion";
import PlayerAvatar from "@/components/PlayerAvatar";
import Sparkline from "@/components/Sparkline";
import { padSparklineTrend } from "@/lib/sparkline";
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { getStoredPlayers, removeStoredPlayer } from "@/lib/local-store";
import { mergeAvatarMaps } from "@/lib/merge-avatars";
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

// The phone tab bar only has room for Players, so these hang off it.
const MORE_PAGES = [
  { href: "/leaderboards", label: "Leaderboards", icon: Trophy, color: "text-yellow-400" },
  { href: "/rivals", label: "Rivals", icon: Swords, color: "text-red-400" },
  { href: "/stats", label: "Stats", icon: BarChart3, color: "text-cyan-400" },
];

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
    const merged = mergeAvatarMaps(serverAvatarMap, local.avatarMap);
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
  const handleRemoveLocalPlayer = async (name: string) => {
    const sure = await askToConfirm({
      title: `Remove ${name}?`,
      body: "They were only ever added on this device, so they and their picture go for good.",
      confirmLabel: "Remove",
      tone: "danger",
    });
    if (!sure) return;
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
        <PageTitle
          icon={<Users size={24} />}
          eyebrow="The regulars"
          title="Player Roster"
          subtitle="Everyone's lifetime stats."
        />

        <div className="flex flex-col md:flex-row w-full md:w-auto gap-3">
          <div className="w-full md:w-72 relative">
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/55"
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

      {/* Phones only: these are in the top bar on bigger screens. */}
      <nav aria-label="More about the players" className="mb-4 grid shrink-0 grid-cols-3 gap-2 md:hidden">
        {MORE_PAGES.map((p) => (
          <Link
            key={p.href}
            href={p.href}
            className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border border-white/10 bg-white/5 text-xs font-bold text-white/85 transition-colors active:border-[#39FF14]/50 active:text-[#39FF14]"
          >
            <p.icon size={18} className={p.color} aria-hidden="true" />
            {p.label}
          </Link>
        ))}
      </nav>

      <div className="md:flex-1 md:min-h-0 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl flex flex-col md:overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-white/10 shrink-0 flex-wrap">
          <div className="flex items-center gap-3">
            <Users className="text-[#39FF14]" size={18} />
            <h2 className="text-base md:text-lg font-black tracking-widest uppercase">All Players</h2>
            <span className="text-xs font-bold tracking-widest uppercase text-white/55 px-2 py-0.5 rounded-full bg-white/5 border border-white/10 min-w-[1.5rem] text-center">
              {isLoading ? "…" : visiblePlayers.length}
            </span>
          </div>

          <div className="flex items-center gap-1 bg-black/30 border border-white/10 rounded-lg p-1">
            <ArrowUpDown size={12} className="hidden min-[360px]:block text-white/50 ml-1.5 mr-0.5" />
            {sortOptions.map((opt) => (
              <button
                key={opt.key}
                onClick={() => setSortKey(opt.key)}
                className={`whitespace-nowrap text-xs md:text-sm font-bold min-[360px]:tracking-widest uppercase px-1 min-[360px]:px-2 md:px-2.5 py-1 rounded-md transition-colors ${
                  sortKey === opt.key
                    ? "bg-[#39FF14]/15 text-[#39FF14]"
                    : "text-white/60 hover:text-white"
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
            <div className="h-full flex items-center justify-center text-white/60">
              <p className="text-base font-bold uppercase tracking-widest">
                No players match &ldquo;{query}&rdquo;
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 md:gap-4">
              {visiblePlayers.map((player, i) => {
                const isPositive = player.profit >= 0;
                // Card tint: green when up, red when down, neutral before a first game.
                const rgb = player.sessions === 0 ? NEUTRAL_RGB : isPositive ? GREEN_RGB : RED_RGB;
                // Medal for the three biggest lifetime earners. Based on profit
                // across the whole roster, not grid position, so it stays put
                // whatever the sort or search.
                const earnerRank =
                  player.profit > 0 ? allPlayers.filter((p) => p.profit > player.profit).length : -1;
                const medal = earnerRank >= 0 && earnerRank < 3 ? MEDALS[earnerRank] : null;
                const verified = isRegistered(registered, player.name);
                const avatarUrl = avatarMap[player.name] ?? player.avatarUrl ?? undefined;
                const lastPlayedText = player.sessions === 0 ? "Yet to play" : player.lastPlayed;
                return (
                  <motion.div
                    key={player.name}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: Math.min(i * 0.035, 0.35), ease: "easeOut" }}
                  >
                  <Link
                    href={`/profile/${encodeURIComponent(player.name.toLowerCase().replace(/ /g, "-"))}`}
                    className="block h-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60"
                  >
                    <div
                      className={`relative group overflow-hidden h-full rounded-2xl backdrop-blur-xl border border-[rgba(var(--card-rgb),0.2)] hover:border-[rgba(var(--card-rgb),0.55)] shadow-[0_4px_20px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.06)] hover:shadow-[0_0_22px_rgba(var(--card-rgb),0.28),inset_0_1px_0_rgba(255,255,255,0.08)] transition-all duration-300 cursor-pointer p-3 sm:p-4 ${player.isLocal ? "max-sm:pr-11" : ""}`}
                      style={{
                        "--card-rgb": rgb,
                        background: `radial-gradient(120% 90% at 0% 0%, rgba(${rgb},0.12) 0%, rgba(${rgb},0.03) 45%, transparent 70%), linear-gradient(160deg, rgba(255,255,255,0.06), rgba(255,255,255,0.015))`,
                      } as CSSProperties}
                    >
                      {/* Foil edge along the top — gold/silver/bronze for the top
                          three earners, otherwise tinted up/down. */}
                      <div
                        aria-hidden
                        className="absolute top-0 inset-x-0 h-[2px] pointer-events-none"
                        style={{
                          background: medal
                            ? `linear-gradient(90deg, transparent, rgba(${medal.rgb},0.95) 25%, rgba(255,255,255,0.85) 50%, rgba(${medal.rgb},0.95) 75%, transparent)`
                            : `linear-gradient(90deg, transparent, rgba(${rgb},0.7) 30%, rgba(255,255,255,0.5) 50%, rgba(${rgb},0.7) 70%, transparent)`,
                        }}
                      />

                      {/* Remove button — only for local-only players (Test
                          accounts etc). Stops propagation so it doesn't
                          navigate into the profile page. */}
                      {player.isLocal && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            void handleRemoveLocalPlayer(player.name);
                          }}
                          className="absolute top-2 right-2 z-10 w-7 h-7 rounded-full bg-black/50 backdrop-blur-md hover:bg-red-500/25 border border-dashed border-white/20 hover:border-red-400/70 text-white/60 hover:text-red-400 hover:shadow-[0_0_12px_rgba(248,113,113,0.45)] flex items-center justify-center transition-all"
                          title={`Remove ${player.name} from local roster`}
                          aria-label={`Remove ${player.name}`}
                        >
                          <X size={13} />
                        </button>
                      )}

                      {/* Phones: one slim row */}
                      <div className="sm:hidden relative flex items-center gap-3">
                        <WinRateRing winRate={player.winRate} sessions={player.sessions} size={54} medal={medal}>
                          <PlayerAvatar name={player.name} avatarUrl={avatarUrl} size={44} className="rounded-full" />
                        </WinRateRing>
                        <div className="flex-1 min-w-0">
                          <p className="flex items-center gap-1.5 text-base font-black text-white/95 leading-tight">
                            <span className="truncate">{player.name}</span>
                            {verified && (
                              <BadgeCheck size={14} className="text-[#39FF14] shrink-0" aria-label="Verified" />
                            )}
                          </p>
                          <p className="mt-1 flex items-center gap-1.5 max-[374px]:flex-wrap max-[374px]:gap-y-0 text-[11px] font-bold uppercase tracking-wider text-white/60 tabular-nums">
                            <span className="whitespace-nowrap">
                              {player.sessions} {player.sessions === 1 ? "game" : "games"}
                            </span>
                            <span aria-hidden className="text-white/20 max-[374px]:hidden">·</span>
                            <span className="truncate max-[374px]:basis-full normal-case tracking-normal font-semibold text-white/50">{lastPlayedText}</span>
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span className={`font-black text-lg leading-none tabular-nums ${isPositive ? "text-[#39FF14]" : "text-red-400"}`}>
                            {formatProfit(player.profit)}
                          </span>
                          <Sparkline data={player.trend} positive={isPositive} width={64} height={18} />
                        </div>
                      </div>

                      {/* Tablet and up: full roster card */}
                      <div className="hidden sm:flex relative flex-col h-full">
                        <div className="flex items-center gap-3.5">
                          <WinRateRing winRate={player.winRate} sessions={player.sessions} size={72} medal={medal}>
                            <PlayerAvatar
                              name={player.name}
                              avatarUrl={avatarUrl}
                              size={60}
                              className="rounded-full transition-transform duration-300 group-hover:scale-[1.04]"
                            />
                          </WinRateRing>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <h3 className="text-lg font-black text-white/95 group-hover:text-white transition-colors leading-tight line-clamp-2 break-words">
                                {player.name}
                              </h3>
                              {verified && (
                                <BadgeCheck
                                  size={15}
                                  className="text-[#39FF14] shrink-0"
                                  aria-label="Verified — claimed by a registered account"
                                />
                              )}
                            </div>
                            <p
                              className="mt-1 flex items-center gap-1 text-xs text-white/55 min-w-0"
                              title={player.sessions === 0 ? undefined : `Last played ${player.lastPlayed}`}
                            >
                              <CalendarDays size={12} className="shrink-0 text-white/50" aria-hidden />
                              <span className="truncate">{lastPlayedText}</span>
                            </p>
                          </div>
                          <ChevronRight
                            size={18}
                            className={`text-white/25 group-hover:text-[rgb(var(--card-rgb))] group-hover:translate-x-0.5 transition-all shrink-0 self-start mt-1 ${player.isLocal ? "invisible" : ""}`}
                          />
                        </div>

                        <div className="mt-4 flex items-end justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-white/55 whitespace-nowrap">
                              Lifetime
                              {medal && (
                                <span className="font-black" style={{ color: `rgb(${medal.rgb})` }}>
                                  {" "}· {medal.label}
                                </span>
                              )}
                            </p>
                            <div className="flex items-center gap-1.5 mt-1">
                              {isPositive ? (
                                <TrendingUp size={14} className="text-[#39FF14] shrink-0" />
                              ) : (
                                <TrendingDown size={14} className="text-red-400 shrink-0" />
                              )}
                              <span
                                className={`font-black text-2xl leading-none tabular-nums truncate ${
                                  isPositive ? "text-[#39FF14]" : "text-red-400"
                                }`}
                              >
                                {formatProfit(player.profit)}
                              </span>
                            </div>
                          </div>
                          <Sparkline data={player.trend} positive={isPositive} width={84} height={30} className="shrink-0" />
                        </div>

                        <div aria-hidden className="mt-auto pt-3" />
                        <div aria-hidden className="border-t border-dashed border-white/10" />
                        <div className="pt-3 flex items-end justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/55">Win %</p>
                              <p className="text-sm font-black tabular-nums text-cyan-300">{player.winRate}%</p>
                            </div>
                            <div className="mt-1.5 h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-cyan-300 shadow-[0_0_8px_rgba(34,211,238,0.6)]"
                                style={{ width: `${player.winRate}%` }}
                              />
                            </div>
                          </div>
                          <div className="text-right shrink-0 pl-3 border-l border-white/10">
                            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/55">Sessions</p>
                            <p className="text-base font-black tabular-nums text-white/85 leading-tight">{player.sessions}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Link>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </motion.main>
  );
}

const GREEN_RGB = "57,255,20";
const RED_RGB = "248,113,113";
const NEUTRAL_RGB = "255,255,255";

type Medal = { rgb: string; label: string };
const MEDALS: Medal[] = [
  { rgb: "250,204,21", label: "Top earner" },
  { rgb: "203,213,225", label: "2nd earner" },
  { rgb: "217,140,82", label: "3rd earner" },
];

/** Avatar wrapped in a cyan ring that fills with the player's win rate, a
 *  small chip at the bottom reading the percentage, and a crown for the top
 *  three earners. */
function WinRateRing({
  winRate,
  sessions,
  size,
  medal,
  children,
}: {
  winRate: number;
  sessions: number;
  size: number;
  medal: Medal | null;
  children: ReactNode;
}) {
  const stroke = size >= 70 ? 3.5 : 3;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const filled = sessions === 0 ? 0 : (Math.max(0, Math.min(100, winRate)) / 100) * c;
  return (
    <div
      className="relative shrink-0 flex items-center justify-center"
      style={{ width: size, height: size }}
      aria-label={sessions === 0 ? "No games yet" : `${winRate}% of games won`}
      role="img"
    >
      <svg width={size} height={size} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        {filled > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="#22d3ee"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${filled} ${c}`}
            style={{ filter: "drop-shadow(0 0 3px rgba(34,211,238,0.7))" }}
          />
        )}
      </svg>
      {children}
      <span
        aria-hidden
        className={`absolute left-1/2 -translate-x-1/2 -bottom-1.5 rounded-full border border-cyan-400/40 bg-[#0E1117]/95 font-black tabular-nums text-cyan-300 leading-none ${
          size >= 70 ? "text-[11px] px-1.5 py-[3px]" : "text-[10px] px-1 py-[2px]"
        }`}
      >
        {sessions === 0 ? "–" : `${winRate}%`}
      </span>
      {medal && (
        <span
          aria-hidden
          className={`absolute -top-1 -right-1 rounded-full flex items-center justify-center border ${size >= 70 ? "w-6 h-6" : "w-5 h-5"}`}
          style={{
            background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.55), rgba(${medal.rgb},0.95) 45%, rgba(${medal.rgb},0.6))`,
            borderColor: `rgba(${medal.rgb},0.9)`,
            boxShadow: `0 0 10px rgba(${medal.rgb},0.55)`,
          }}
        >
          <Crown size={size >= 70 ? 12 : 10} className="text-[#0E1117]" strokeWidth={2.5} />
        </span>
      )}
    </div>
  );
}
