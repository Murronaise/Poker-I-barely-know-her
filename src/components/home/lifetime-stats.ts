import {
  Trophy,
  Swords,
  CircleDollarSign,
  Anchor,
  Pizza,
  Timer,
  Zap,
} from "lucide-react";
import { type HistoricalGame } from "@/lib/historical-games";
import { formatCurrency } from "@/lib/format";
import { isWin } from "@/lib/win-rule";
import { MIN_SESSIONS_FOR_RATE_AWARDS } from "@/lib/leaderboard-data";

export type MetricCard = {
  id: number;
  title: string;
  subtext: string;
  /** Slug into /leaderboards?category=<slug>. Kept explicit so we can rename
   *  the displayed title without breaking the link. */
  categorySlug: string;
  player: string;
  value: string;
  icon: typeof Trophy;
  valColor: string;
  themeColor: string;
  themeRgb: string;
  runnerUp: { name: string; value: string };
  lead: string;
  trend: number[];
  trendPositive: boolean;
};

// Per-player lifetime stats — derived from the historical session log so the
// dashboard metrics, runner-up labels, and sparkline trends stay accurate as
// new sessions land in historicalGames.ts (was previously a frozen snapshot
// of leaders from a specific date).
export type PlayerLifetimeStats = {
  name: string;
  netLifetime: number;
  totalBuyIn: number;
  totalFood: number;
  sessions: number;
  winRate: number;          // 0..100
  bestSingleNet: number;
  worstSingleNet: number;
  worstSingleDate: string;
  swing: number;
  netTrend: number[];       // running cumulative net
  winRateTrend: number[];   // running win-rate %
  volumeTrend: number[];    // running cumulative buy-ins
  foodTrend: number[];      // running cumulative food spend
  worstTrend: number[];     // running worst single-night net
  sessionCountTrend: number[];
  swingTrend: number[];
};

export function computeLifetimeStats(games: HistoricalGame[]): PlayerLifetimeStats[] {
  type SessionEntry = { date: string; net: number; buyIn: number; food: number };
  const byName = new Map<string, SessionEntry[]>();
  // Walk chronologically (games list is most-recent-first, reverse so trend
  // arrays read left → right oldest → newest)
  [...games].reverse().forEach((g) => {
    g.players.forEach((p) => {
      const net = p.cashOut - p.buyIn;
      if (!byName.has(p.name)) byName.set(p.name, []);
      byName.get(p.name)!.push({ date: g.date, net, buyIn: p.buyIn, food: p.food });
    });
  });

  const padTrend = (trend: number[]): number[] => {
    const out = [...trend];
    while (out.length < 6) out.unshift(0);
    return out;
  };

  return [...byName.entries()].map(([name, sessions]): PlayerLifetimeStats => {
    const netLifetime = sessions.reduce((s, x) => s + x.net, 0);
    const totalBuyIn = sessions.reduce((s, x) => s + x.buyIn, 0);
    const totalFood = sessions.reduce((s, x) => s + x.food, 0);
    const wins = sessions.filter((x) => isWin(x.net)).length;
    const winRate = sessions.length > 0 ? Math.round((100 * wins) / sessions.length) : 0;
    const bestSingleNet = sessions.reduce((b, x) => Math.max(b, x.net), -Infinity);
    const worstEntry = sessions.reduce(
      (worst, x) => (x.net < worst.net ? x : worst),
      sessions[0],
    );

    // Build running trends in one pass.
    const netTrend: number[] = [];
    const winRateTrend: number[] = [];
    const volumeTrend: number[] = [];
    const foodTrend: number[] = [];
    const worstTrend: number[] = [];
    const sessionCountTrend: number[] = [];
    const swingTrend: number[] = [];
    let runningNet = 0;
    let runningWins = 0;
    let runningVolume = 0;
    let runningFood = 0;
    let runningWorst = Infinity;
    let runningBest = -Infinity;
    sessions.forEach((s, idx) => {
      runningNet += s.net;
      if (isWin(s.net)) runningWins += 1;
      runningVolume += s.buyIn;
      runningFood += s.food;
      runningWorst = Math.min(runningWorst, s.net);
      runningBest = Math.max(runningBest, s.net);
      netTrend.push(Number(runningNet.toFixed(2)));
      winRateTrend.push(Math.round((100 * runningWins) / (idx + 1)));
      volumeTrend.push(Number(runningVolume.toFixed(2)));
      foodTrend.push(Number(runningFood.toFixed(2)));
      worstTrend.push(Number(runningWorst.toFixed(2)));
      sessionCountTrend.push(idx + 1);
      swingTrend.push(Number((runningBest - runningWorst).toFixed(2)));
    });

    return {
      name,
      netLifetime: Number(netLifetime.toFixed(2)),
      totalBuyIn: Number(totalBuyIn.toFixed(2)),
      totalFood: Number(totalFood.toFixed(2)),
      sessions: sessions.length,
      winRate,
      bestSingleNet: Number(bestSingleNet.toFixed(2)),
      worstSingleNet: Number(worstEntry.net.toFixed(2)),
      worstSingleDate: worstEntry.date,
      swing: Number((bestSingleNet - worstEntry.net).toFixed(2)),
      netTrend: padTrend(netTrend),
      winRateTrend: padTrend(winRateTrend),
      volumeTrend: padTrend(volumeTrend),
      foodTrend: padTrend(foodTrend),
      worstTrend: padTrend(worstTrend),
      sessionCountTrend: padTrend(sessionCountTrend),
      swingTrend: padTrend(swingTrend),
    };
  });
}

function topBy(
  rows: PlayerLifetimeStats[],
  pick: (p: PlayerLifetimeStats) => number,
  tieBreak?: (p: PlayerLifetimeStats) => number,
): { leader: PlayerLifetimeStats; runnerUp: PlayerLifetimeStats | null; tied: boolean } {
  if (rows.length === 0) {
    throw new Error("topBy: no players to rank — historicalGames is empty");
  }
  const sorted = [...rows].sort((a, b) => {
    const diff = pick(b) - pick(a);
    if (diff !== 0 || !tieBreak) return diff;
    return tieBreak(b) - tieBreak(a);
  });
  const leader = sorted[0];
  const runnerUp = sorted[1] ?? null;
  const tied = runnerUp ? pick(runnerUp) === pick(leader) : false;
  return { leader, runnerUp, tied };
}

const formatSigned = (n: number) => formatCurrency(n, true);

export function computeMetrics(lifetimeStats: PlayerLifetimeStats[]): MetricCard[] {
  if (lifetimeStats.length === 0) return [];

  // Money Printer — biggest lifetime net.
  const overall = topBy(lifetimeStats, (p) => p.netLifetime);
  // The Shark — highest win rate, break ties by lifetime net. Only players
  // with MIN_SESSIONS_FOR_RATE_AWARDS+ sessions qualify (same rule as the
  // leaderboard), so one lucky night can't top it at 100%. If nobody
  // qualifies yet the card is dropped.
  const sharkPool = lifetimeStats.filter((p) => p.sessions >= MIN_SESSIONS_FOR_RATE_AWARDS);
  const shark = sharkPool.length > 0
    ? topBy(sharkPool, (p) => p.winRate, (p) => p.netLifetime)
    : null;
  // The Whale — most chips pushed across the table (sum of buy-ins).
  const whale = topBy(lifetimeStats, (p) => p.totalBuyIn);
  // The Tank — worst single-night beating. Pick by lowest single-session net;
  // sort ASCENDING here, so flip the picker sign.
  const tank = topBy(lifetimeStats, (p) => -p.worstSingleNet);
  // The Vacuum — most food eaten.
  const vacuum = topBy(lifetimeStats, (p) => p.totalFood);
  // The Grinder — most sessions played.
  const grinder = topBy(lifetimeStats, (p) => p.sessions);
  // The Maniac — biggest swing between best and worst nights.
  const maniac = topBy(lifetimeStats, (p) => p.swing);

  const overUnderText = (delta: number, suffix: string) =>
    `${formatSigned(delta)} ${suffix}`;

  return [
    {
      id: 1, title: "Money Printer", subtext: "Biggest lifetime profit. The Bank of England would like a word.",
      categorySlug: "overall-leader",
      player: overall.leader.name,
      value: formatSigned(overall.leader.netLifetime),
      icon: Trophy, valColor: "text-[#39FF14]",
      themeColor: "text-yellow-400", themeRgb: "250,204,21",
      runnerUp: overall.runnerUp
        ? { name: overall.runnerUp.name, value: formatSigned(overall.runnerUp.netLifetime) }
        : { name: "—", value: "—" },
      lead: overall.runnerUp
        ? overUnderText(overall.leader.netLifetime - overall.runnerUp.netLifetime, "ahead")
        : "no challengers",
      trend: overall.leader.netTrend,
      trendPositive: overall.leader.netLifetime >= 0,
    },
    ...(shark
      ? [{
          id: 2, title: "Probably Cheating", subtext: "Highest share of nights finished up. Statistically suspicious.",
          categorySlug: "the-shark",
          player: shark.leader.name,
          value: `${shark.leader.winRate}%`,
          icon: Swords, valColor: "text-[#39FF14]",
          themeColor: "text-[#39FF14]", themeRgb: "57,255,20",
          runnerUp: shark.runnerUp
            ? { name: shark.runnerUp.name, value: `${shark.runnerUp.winRate}%` }
            : { name: "—", value: "—" },
          lead: shark.tied
            ? `tied — ${shark.leader.name} biggest profit`
            : shark.runnerUp
              ? `+${shark.leader.winRate - shark.runnerUp.winRate}% over runner-up`
              : "no challengers",
          trend: shark.leader.winRateTrend,
          trendPositive: true,
        } satisfies MetricCard]
      : []),
    {
      id: 3, title: "Mortgage Material", subtext: "Most money bought in, all time. The bank manager is sweating.",
      categorySlug: "the-whale",
      player: whale.leader.name,
      value: formatCurrency(whale.leader.totalBuyIn),
      icon: CircleDollarSign, valColor: "text-cyan-400",
      themeColor: "text-cyan-400", themeRgb: "34,211,238",
      runnerUp: whale.runnerUp
        ? { name: whale.runnerUp.name, value: formatCurrency(whale.runnerUp.totalBuyIn) }
        : { name: "—", value: "—" },
      lead: whale.runnerUp
        ? `+${formatCurrency(whale.leader.totalBuyIn - whale.runnerUp.totalBuyIn)} over runner-up`
        : "no challengers",
      trend: whale.leader.volumeTrend,
      trendPositive: true,
    },
    {
      id: 4, title: "The Pit", subtext: "Worst loss in a single night. We don't talk about that night.",
      categorySlug: "the-tank",
      player: tank.leader.name,
      value: formatSigned(tank.leader.worstSingleNet),
      icon: Anchor, valColor: "text-red-400",
      themeColor: "text-red-400", themeRgb: "248,113,113",
      runnerUp: tank.runnerUp
        ? { name: tank.runnerUp.name, value: formatSigned(tank.runnerUp.worstSingleNet) }
        : { name: "—", value: "—" },
      lead: `${tank.leader.worstSingleDate} session`,
      trend: tank.leader.worstTrend,
      trendPositive: false,
    },
    {
      id: 5, title: "Food Gremlin", subtext: "Most spent on food, all time. Here for the pizza, stayed for the pizza.",
      categorySlug: "the-vacuum",
      player: vacuum.leader.name,
      value: formatCurrency(vacuum.leader.totalFood),
      icon: Pizza, valColor: "text-orange-400",
      themeColor: "text-orange-400", themeRgb: "251,146,60",
      runnerUp: vacuum.runnerUp
        ? { name: vacuum.runnerUp.name, value: formatCurrency(vacuum.runnerUp.totalFood) }
        : { name: "—", value: "—" },
      lead: vacuum.runnerUp
        ? `+${formatCurrency(vacuum.leader.totalFood - vacuum.runnerUp.totalFood)} over runner-up`
        : "no challengers",
      trend: vacuum.leader.foodTrend,
      trendPositive: true,
    },
    {
      id: 6, title: "Part of the Furniture", subtext: "Most nights played. We've started forwarding their post here.",
      categorySlug: "the-grinder",
      player: grinder.leader.name,
      value: `${grinder.leader.sessions} Session${grinder.leader.sessions === 1 ? "" : "s"}`,
      icon: Timer, valColor: "text-blue-400",
      themeColor: "text-blue-400", themeRgb: "96,165,250",
      runnerUp: grinder.runnerUp
        ? { name: grinder.runnerUp.name, value: String(grinder.runnerUp.sessions) }
        : { name: "—", value: "—" },
      lead: grinder.tied
        ? `tied with ${lifetimeStats
            .filter((p) => p.sessions === grinder.leader.sessions && p.name !== grinder.leader.name)
            .map((p) => p.name)
            .slice(0, 2)
            .join(" & ") || "—"}`
        : grinder.runnerUp
          ? `+${grinder.leader.sessions - grinder.runnerUp.sessions} over runner-up`
          : "no challengers",
      trend: grinder.leader.sessionCountTrend,
      trendPositive: true,
    },
    {
      id: 7, title: "Cardiac Episode", subtext: "Biggest gap between best and worst night. Someone fetch the defibrillator.",
      categorySlug: "the-maniac",
      player: maniac.leader.name,
      value: `${formatCurrency(maniac.leader.swing)} Swing`,
      icon: Zap, valColor: "text-purple-400",
      themeColor: "text-purple-400", themeRgb: "192,132,252",
      runnerUp: maniac.runnerUp
        ? { name: maniac.runnerUp.name, value: formatCurrency(maniac.runnerUp.swing) }
        : { name: "—", value: "—" },
      lead: `${formatSigned(maniac.leader.worstSingleNet)} to ${formatSigned(maniac.leader.bestSingleNet)}`,
      trend: maniac.leader.swingTrend,
      trendPositive: true,
    },
  ];
}
