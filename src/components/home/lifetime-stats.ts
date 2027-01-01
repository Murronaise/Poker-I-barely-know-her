import { type HistoricalGame } from "@/lib/historical-games";
import { ordinal } from "@/lib/format";
import { formatMoney } from "@/lib/money";
import { padSparklineTrend } from "@/lib/sparkline";
import { isWin } from "@/lib/win-rule";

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

const pence = (pounds: number) => Math.round(pounds * 100);

/** "2nd of 9, £15.61 behind Toby": where they stand all time, and who's next to catch (or who's chasing). */
export function standing(name: string, everyone: PlayerLifetimeStats[]): string | null {
  const me = everyone.find((s) => s.name === name);
  if (!me) return null;
  const others = everyone.filter((s) => s !== me);
  if (!others.length) return null;
  const gap = (s: PlayerLifetimeStats) => pence(s.netLifetime) - pence(me.netLifetime);
  const ahead = others.filter((s) => gap(s) > 0);
  const place = `${ordinal(ahead.length + 1)} of ${everyone.length}`;
  const level = others.find((s) => gap(s) === 0);
  if (level) return `${place}, level with ${level.name}`;
  const next = (ahead.length ? ahead : others).reduce((a, b) => (Math.abs(gap(b)) < Math.abs(gap(a)) ? b : a));
  return `${place}, ${formatMoney(Math.abs(gap(next)) / 100)} ${ahead.length ? "behind" : "clear of"} ${next.name}`;
}
