import { type HistoricalGame } from "./historical-games";
import { formatCurrency } from "./format";

type LeaderboardRow = {
  rank: number;
  player: string;
  value: string;
  winRate: string;
  sessions: number;
  positive?: boolean;
  trendDirection?: "up" | "down" | "flat";
};

export type LeaderboardCategory = {
  slug: string;
  title: string;
  subtitle: string;
  metricLabel: string;
  rows: LeaderboardRow[];
};

/**
 * Rate-based awards (win rate) only consider players with at least this
 * many sessions, so one lucky night can't top "Probably Cheating" at 100%.
 * The dashboard card in src/app/page.tsx should use the same threshold.
 */
export const MIN_SESSIONS_FOR_RATE_AWARDS = 3;

export const leaderboardCategoryOrder: string[] = [
  "overall-winners",
  "overall-leader",
  "the-shark",
  "the-whale",
  "the-tank",
  "the-vacuum",
  "the-grinder",
  "the-maniac",
];

// Stats are computed from the effective games list (game-store.ts), which is
// most-recent-first. "Net" everywhere is poker net only (cash-out minus
// buy-in) — food is settled separately to the food payer (see local-store.ts
// FOOD_PAYER) and never folded into a player's headline numbers.
export function computeLeaderboardCategories(games: HistoricalGame[] = []): Record<string, LeaderboardCategory> {
  const safeGames = games ?? [];
  const byPlayer = new Map<string, { net: number; buyIn: number; food: number }[]>();
  // Reverse games so we walk oldest first (chronological order)
  const chronoGames = [...safeGames].reverse();
  chronoGames.forEach((g) => {
    if (!g || !g.players) return;
    g.players.forEach((p) => {
      if (!p || !p.name) return;
      const net = (p.cashOut ?? 0) - (p.buyIn ?? 0);
      const lower = p.name.toLowerCase();
      if (!byPlayer.has(lower)) byPlayer.set(lower, []);
      byPlayer.get(lower)!.push({ net, buyIn: p.buyIn ?? 0, food: p.food ?? 0 });
    });
  });

  const playerStats = [...byPlayer.entries()].map(([lower, sessions]) => {
    // Find the latest casing of the name from the games list
    let displayName = lower;
    for (const g of safeGames) {
      if (!g || !g.players) continue;
      const p = g.players.find(pl => pl && pl.name && pl.name.toLowerCase() === lower);
      if (p) {
        displayName = p.name;
        break;
      }
    }

    const netLifetime = sessions.reduce((sum, s) => sum + s.net, 0);
    const totalBuyIn = sessions.reduce((sum, s) => sum + s.buyIn, 0);
    const totalFood = sessions.reduce((sum, s) => sum + s.food, 0);
    const winSessions = sessions.filter(s => s.net >= 0).length;
    const winRate = sessions.length > 0 ? (winSessions / sessions.length) * 100 : 0;

    const worstNet = sessions.reduce((worst, s) => Math.min(worst, s.net), sessions[0]?.net ?? 0);
    const bestNet = sessions.reduce((best, s) => Math.max(best, s.net), sessions[0]?.net ?? 0);
    const lastSessionNet = sessions[sessions.length - 1]?.net ?? 0;

    return {
      name: displayName,
      netLifetime,
      totalBuyIn,
      totalFood,
      sessions: sessions.length,
      winRate,
      worstSingleNet: worstNet,
      swing: bestNet - worstNet,
      lastSessionNet,
    };
  });
  type PlayerStat = (typeof playerStats)[number];

  const winRateLabel = (p: PlayerStat) => `${Math.round(p.winRate)}%`;
  const rankBy = (
    pool: PlayerStat[],
    compare: (a: PlayerStat, b: PlayerStat) => number,
    value: (p: PlayerStat) => string,
    extra?: (p: PlayerStat) => Partial<LeaderboardRow>,
  ): LeaderboardRow[] =>
    [...pool].sort(compare).map((p, idx) => ({
      rank: idx + 1,
      player: p.name,
      value: value(p),
      winRate: winRateLabel(p),
      sessions: p.sessions,
      positive: p.netLifetime >= 0,
      ...extra?.(p),
    }));

  // 1. Money Printer (overall-leader)
  const overallLeaderRows = rankBy(
    playerStats,
    (a, b) => b.netLifetime - a.netLifetime,
    (p) => formatCurrency(p.netLifetime, true),
    (p) => ({
      trendDirection: p.lastSessionNet > 0.005 ? "up" : p.lastSessionNet < -0.005 ? "down" : "flat",
    }),
  );

  // 2. Probably Cheating (the-shark). Rate-based, so only players with
  // enough sessions qualify; if nobody does yet, the board is empty and the
  // page renders no podium.
  const sharkRows = rankBy(
    playerStats.filter((p) => p.sessions >= MIN_SESSIONS_FOR_RATE_AWARDS),
    (a, b) => {
      const diff = b.winRate - a.winRate;
      if (Math.abs(diff) > 0.001) return diff;
      return b.netLifetime - a.netLifetime;
    },
    winRateLabel,
  );

  // 3. Mortgage Material (the-whale)
  const whaleRows = rankBy(playerStats, (a, b) => b.totalBuyIn - a.totalBuyIn, (p) => formatCurrency(p.totalBuyIn));

  // 4. The Pit (the-tank) — lowest single-session net first
  const tankRows = rankBy(playerStats, (a, b) => a.worstSingleNet - b.worstSingleNet, (p) => formatCurrency(p.worstSingleNet, true));

  // 5. Food Gremlin (the-vacuum)
  const vacuumRows = rankBy(playerStats, (a, b) => b.totalFood - a.totalFood, (p) => formatCurrency(p.totalFood));

  // 6. Part of the Furniture (the-grinder)
  const grinderRows = rankBy(playerStats, (a, b) => b.sessions - a.sessions, (p) => String(p.sessions));

  // 7. Cardiac Episode (the-maniac)
  const maniacRows = rankBy(playerStats, (a, b) => b.swing - a.swing, (p) => formatCurrency(p.swing));

  return {
    "overall-winners": {
      slug: "overall-winners",
      title: "Overall Winners",
      subtitle: "Lifetime net profit at a glance.",
      metricLabel: "Profit",
      rows: [],
    },
    "overall-leader": {
      slug: "overall-leader",
      title: "Money Printer",
      subtitle: "The biggest all-time winner.",
      metricLabel: "Profit",
      rows: overallLeaderRows,
    },
    "the-shark": {
      slug: "the-shark",
      title: "Probably Cheating",
      subtitle: `Wins so consistently it raises eyebrows. Minimum ${MIN_SESSIONS_FOR_RATE_AWARDS} sessions.`,
      metricLabel: "Win Rate",
      rows: sharkRows,
    },
    "the-whale": {
      slug: "the-whale",
      title: "Mortgage Material",
      subtitle: "Has pushed the most chips across the table.",
      metricLabel: "Total Invested",
      rows: whaleRows,
    },
    "the-tank": {
      slug: "the-tank",
      title: "The Pit",
      subtitle: "Took the worst beating in a single night.",
      metricLabel: "Worst Loss",
      rows: tankRows,
    },
    "the-vacuum": {
      slug: "the-vacuum",
      title: "Food Gremlin",
      subtitle: "Eats more than they play.",
      metricLabel: "Food Spend",
      rows: vacuumRows,
    },
    "the-grinder": {
      slug: "the-grinder",
      title: "Part of the Furniture",
      subtitle: "Never misses a session — practically lives at the table.",
      metricLabel: "Sessions",
      rows: grinderRows,
    },
    "the-maniac": {
      slug: "the-maniac",
      title: "Cardiac Episode",
      subtitle: "Wild swings between best and worst nights.",
      metricLabel: "Max Swing",
      rows: maniacRows,
    },
  };
}
