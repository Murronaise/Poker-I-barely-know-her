// One row for each player, worked out from the nights they've played.

import { getStoredPlayers } from "@/lib/local-store";
import { type HistoricalGame } from "@/lib/historical-games";
import { isWin } from "@/lib/win-rule";
import { padSparklineTrend } from "@/lib/sparkline";

export type PlayerRow = {
  name: string;
  profit: number;
  winRate: number;
  sessions: number;
  /** Their best single night. */
  best: number;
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
export function computeSeedPlayers(games: HistoricalGame[]): PlayerRow[] {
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
      best: Number(Math.max(...sessions.map((s) => s.net)).toFixed(2)),
      lastPlayed: sessions[sessions.length - 1].date,
      // Padded to 6 points for 3+ sessions so the shape matches; 1-2 stay raw.
      trend: padSparklineTrend(trend),
    };
  });
}

export type SortKey = "name" | "profit" | "winRate" | "sessions";

export const SORTS: { key: SortKey; label: string; by: string }[] = [
  { key: "name", label: "A to Z", by: "name" },
  { key: "profit", label: "Profit", by: "profit" },
  { key: "winRate", label: "Win rate", by: "win rate" },
  { key: "sessions", label: "Nights", by: "nights" },
];

export function computeLocalPlayers(seed: PlayerRow[]): { rows: PlayerRow[]; avatarMap: Record<string, string> } {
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
      best: 0,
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
