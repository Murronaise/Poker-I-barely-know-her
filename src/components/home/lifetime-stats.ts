import { type HistoricalGame } from "@/lib/historical-games";
import { formatCurrency } from "@/lib/format";
import { padSparklineTrend } from "@/lib/sparkline";
import { isWin } from "@/lib/win-rule";
import { computeLeaderboardCategories } from "@/lib/leaderboard-data";
import { AWARDS, type AwardSlug } from "@/lib/award-list";
import type { PictureName } from "@/lib/pictures";

export type MetricCard = {
  id: number;
  title: string;
  subtext: string;
  /** Slug into /leaderboards?category=<slug>. Kept explicit so we can rename
   *  the displayed title without breaking the link. */
  categorySlug: string;
  player: string;
  value: string;
  picture: PictureName;
  valColor: string;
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
  wins: number;
  winRate: number;          // 0..100, rounded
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
  // arrays read left → right oldest → newest). Names are grouped
  // case-insensitively and shown in their latest casing, like the boards.
  const casing = new Map<string, string>();
  [...games].reverse().forEach((g) => {
    g.players.forEach((p) => {
      const net = p.cashOut - p.buyIn;
      const key = p.name.toLowerCase();
      casing.set(key, p.name);
      if (!byName.has(key)) byName.set(key, []);
      byName.get(key)!.push({ date: g.date, net, buyIn: p.buyIn, food: p.food });
    });
  });

  return [...byName.entries()].map(([key, sessions]): PlayerLifetimeStats => {
    const name = casing.get(key)!;
    const netLifetime = sessions.reduce((s, x) => s + x.net, 0);
    const totalBuyIn = sessions.reduce((s, x) => s + x.buyIn, 0);
    const totalFood = sessions.reduce((s, x) => s + x.food, 0);
    const wins = sessions.filter((x) => isWin(x.net)).length;
    const winRate = sessions.length > 0 ? Math.round((wins / sessions.length) * 100) : 0;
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
      wins,
      winRate,
      bestSingleNet: Number(bestSingleNet.toFixed(2)),
      worstSingleNet: Number(worstEntry.net.toFixed(2)),
      worstSingleDate: worstEntry.date,
      swing: Number((bestSingleNet - worstEntry.net).toFixed(2)),
      netTrend: padSparklineTrend(netTrend),
      winRateTrend: padSparklineTrend(winRateTrend),
      volumeTrend: padSparklineTrend(volumeTrend),
      foodTrend: padSparklineTrend(foodTrend),
      worstTrend: padSparklineTrend(worstTrend),
      sessionCountTrend: padSparklineTrend(sessionCountTrend),
      swingTrend: padSparklineTrend(swingTrend),
    };
  });
}

const formatSigned = (n: number) => formatCurrency(n, true);

/**
 * Leader and runner-up of each card, in the order of the leaderboard the card
 * links to (src/lib/leaderboard-data.ts), so the two can't disagree.
 * `games` must be the same list `lifetimeStats` was built from.
 */
export function computeMetrics(
  lifetimeStats: PlayerLifetimeStats[],
  games: HistoricalGame[],
): MetricCard[] {
  if (lifetimeStats.length === 0) return [];

  const boards = computeLeaderboardCategories(games);
  const byName = new Map(lifetimeStats.map((p) => [p.name.toLowerCase(), p]));
  const top = (slug: string) => {
    const [leader, runnerUp = null] = boards[slug].rows
      .slice(0, 2)
      .map((r) => byName.get(r.player.toLowerCase())!);
    return { leader, runnerUp };
  };

  // Money Printer — biggest lifetime net.
  const overall = top("overall-leader");
  // Probably Cheating — highest win rate. The board is empty until someone has played
  // enough sessions, and then the card is dropped.
  const shark = boards["the-shark"].rows.length > 0 ? top("the-shark") : null;
  // Level on the exact win rate, not the rounded one shown.
  const sharkTied = Boolean(
    shark?.runnerUp &&
      shark.leader.wins * shark.runnerUp.sessions === shark.runnerUp.wins * shark.leader.sessions,
  );
  // Second Mortgage — most chips pushed across the table (sum of buy-ins).
  const whale = top("the-whale");
  // Rock Bottom — worst single-night beating.
  const tank = top("the-tank");
  // Food Gremlin — most food eaten.
  const vacuum = top("the-vacuum");
  // Part of the Furniture — most nights played.
  const grinder = top("the-grinder");
  const grinderTied = grinder.runnerUp?.sessions === grinder.leader.sessions;
  // Cardiac Episode — biggest swing between best and worst nights.
  const maniac = top("the-maniac");

  const nights = (n: number) => `${n} night${n === 1 ? "" : "s"}`;
  /** An award's name, words, picture and colour, from the shared list. */
  const award = (slug: AwardSlug) => ({
    title: AWARDS[slug].title,
    subtext: AWARDS[slug].line,
    categorySlug: slug,
    picture: AWARDS[slug].picture,
    themeRgb: AWARDS[slug].rgb,
  });

  return [
    {
      id: 1, ...award("overall-leader"),
      player: overall.leader.name,
      value: formatSigned(overall.leader.netLifetime),
      valColor: "text-[#39FF14]",
      runnerUp: overall.runnerUp
        ? { name: overall.runnerUp.name, value: formatSigned(overall.runnerUp.netLifetime) }
        : { name: "—", value: "—" },
      lead: overall.runnerUp
        ? `${formatCurrency(overall.leader.netLifetime - overall.runnerUp.netLifetime)} ahead`
        : "no challengers",
      trend: overall.leader.netTrend,
      trendPositive: overall.leader.netLifetime >= 0,
    },
    ...(shark
      ? [{
          id: 2, ...award("the-shark"),
          player: shark.leader.name,
          value: `${shark.leader.winRate}%`,
          valColor: "text-[#39FF14]",
          runnerUp: shark.runnerUp
            ? { name: shark.runnerUp.name, value: `${shark.runnerUp.winRate}%` }
            : { name: "—", value: "—" },
          lead: sharkTied
            ? `tied, but ${shark.leader.name}'s won more`
            : shark.runnerUp
              ? `${shark.leader.winRate - shark.runnerUp.winRate || "<1"}% ahead`
              : "no challengers",
          trend: shark.leader.winRateTrend,
          trendPositive: true,
        } satisfies MetricCard]
      : []),
    {
      id: 3, ...award("the-whale"),
      player: whale.leader.name,
      value: formatCurrency(whale.leader.totalBuyIn),
      valColor: "text-cyan-400",
      runnerUp: whale.runnerUp
        ? { name: whale.runnerUp.name, value: formatCurrency(whale.runnerUp.totalBuyIn) }
        : { name: "—", value: "—" },
      lead: whale.runnerUp
        ? `${formatCurrency(whale.leader.totalBuyIn - whale.runnerUp.totalBuyIn)} ahead`
        : "no challengers",
      trend: whale.leader.volumeTrend,
      trendPositive: true,
    },
    {
      id: 4, ...award("the-tank"),
      player: tank.leader.name,
      value: formatSigned(tank.leader.worstSingleNet),
      valColor: "text-red-400",
      runnerUp: tank.runnerUp
        ? { name: tank.runnerUp.name, value: formatSigned(tank.runnerUp.worstSingleNet) }
        : { name: "—", value: "—" },
      lead: `on ${tank.leader.worstSingleDate}`,
      trend: tank.leader.worstTrend,
      trendPositive: false,
    },
    {
      id: 5, ...award("the-vacuum"),
      player: vacuum.leader.name,
      value: formatCurrency(vacuum.leader.totalFood),
      valColor: "text-orange-400",
      runnerUp: vacuum.runnerUp
        ? { name: vacuum.runnerUp.name, value: formatCurrency(vacuum.runnerUp.totalFood) }
        : { name: "—", value: "—" },
      lead: vacuum.runnerUp
        ? `${formatCurrency(vacuum.leader.totalFood - vacuum.runnerUp.totalFood)} ahead`
        : "no challengers",
      trend: vacuum.leader.foodTrend,
      trendPositive: true,
    },
    {
      id: 6, ...award("the-grinder"),
      player: grinder.leader.name,
      value: `${grinder.leader.sessions} Night${grinder.leader.sessions === 1 ? "" : "s"}`,
      valColor: "text-blue-400",
      runnerUp: grinder.runnerUp
        ? { name: grinder.runnerUp.name, value: String(grinder.runnerUp.sessions) }
        : { name: "—", value: "—" },
      lead: grinderTied
        ? `tied with ${lifetimeStats
            .filter((p) => p.sessions === grinder.leader.sessions && p.name !== grinder.leader.name)
            .map((p) => p.name)
            .slice(0, 2)
            .join(" & ") || "—"}`
        : grinder.runnerUp
          ? `${nights(grinder.leader.sessions - grinder.runnerUp.sessions)} ahead`
          : "no challengers",
      trend: grinder.leader.sessionCountTrend,
      trendPositive: true,
    },
    {
      id: 7, ...award("the-maniac"),
      player: maniac.leader.name,
      value: `${formatCurrency(maniac.leader.swing)} Swing`,
      valColor: "text-purple-400",
      runnerUp: maniac.runnerUp
        ? { name: maniac.runnerUp.name, value: formatCurrency(maniac.runnerUp.swing) }
        : { name: "—", value: "—" },
      lead: `${formatSigned(maniac.leader.worstSingleNet)} to ${formatSigned(maniac.leader.bestSingleNet)}`,
      trend: maniac.leader.swingTrend,
      trendPositive: true,
    },
  ];
}
