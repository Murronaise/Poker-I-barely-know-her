import { type HistoricalGame } from "./historical-games";
import { formatCurrency } from "./format";
import { isWin, isLoss } from "./win-rule";

export type LeaderboardRow = {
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
  /**
   * True when the metric is a gain/loss (profit, ROI…), so a positive value
   * gets a "+" prefix. Counts and totals (sessions, buy-ins) are unsigned.
   */
  signed?: boolean;
  rows: LeaderboardRow[];
};

/**
 * Rate-based awards (win rate, ROI, consistency, average) only consider
 * players with at least this many sessions, so one lucky night can't top
 * "Probably Cheating" at 100%. The dashboard card in src/app/page.tsx
 * should use the same threshold.
 */
export const MIN_SESSIONS_FOR_RATE_AWARDS = 3;

/** "Purple Patch" looks at each player's last this-many sessions. */
export const FORM_WINDOW = 5;

export const leaderboardCategoryOrder: string[] = [
  "overall-leader",
  "the-shark",
  "the-jackpot",
  "the-hedge-fund",
  "the-bread-winner",
  "the-heater",
  "the-in-form",
  "the-lazarus",
  "the-rock",
  "the-whale",
  "the-tank",
  "the-cursed",
  "the-vacuum",
  "the-grinder",
  "the-maniac",
];

/** A sliver either side of zero counts as breaking even, not a win/loss. */
const EPS = 0.005;

type Session = { net: number; buyIn: number; food: number };

function longestRun(sessions: Session[], pred: (s: Session) => boolean): number {
  let best = 0;
  let cur = 0;
  for (const s of sessions) {
    cur = pred(s) ? cur + 1 : 0;
    best = Math.max(best, cur);
  }
  return best;
}

// Stats are computed from the effective games list (game-store.ts), which is
// most-recent-first. "Net" everywhere is poker net only (cash-out minus
// buy-in) — food is settled separately to the food payer (see local-store.ts
// FOOD_PAYER) and never folded into a player's headline numbers.
export function computeLeaderboardCategories(games: HistoricalGame[] = []): Record<string, LeaderboardCategory> {
  const safeGames = games ?? [];
  const byPlayer = new Map<string, Session[]>();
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

    const n = sessions.length;
    const netLifetime = sessions.reduce((sum, s) => sum + s.net, 0);
    const totalBuyIn = sessions.reduce((sum, s) => sum + s.buyIn, 0);
    const totalFood = sessions.reduce((sum, s) => sum + s.food, 0);
    const winSessions = sessions.filter((s) => isWin(s.net)).length;
    const winRate = n > 0 ? (winSessions / n) * 100 : 0;

    const worstNet = sessions.reduce((worst, s) => Math.min(worst, s.net), sessions[0]?.net ?? 0);
    const bestNet = sessions.reduce((best, s) => Math.max(best, s.net), sessions[0]?.net ?? 0);
    const lastSessionNet = sessions[n - 1]?.net ?? 0;

    const avgNet = n > 0 ? netLifetime / n : 0;
    const stdDev =
      n > 0 ? Math.sqrt(sessions.reduce((sum, s) => sum + (s.net - avgNet) ** 2, 0) / n) : 0;
    const roi = totalBuyIn > 0 ? (netLifetime / totalBuyIn) * 100 : 0;

    // Biggest comeback: the largest climb in running lifetime net from a
    // point where the player was down overall to any later point. Players
    // who were never in the red score £0.
    let running = 0;
    let trough = 0;
    let comeback = 0;
    for (const s of sessions) {
      running += s.net;
      if (trough < -EPS) comeback = Math.max(comeback, running - trough);
      trough = Math.min(trough, running);
    }

    const formNet = sessions.slice(-FORM_WINDOW).reduce((sum, s) => sum + s.net, 0);

    return {
      name: displayName,
      netLifetime,
      totalBuyIn,
      totalFood,
      sessions: n,
      winRate,
      worstSingleNet: worstNet,
      bestSingleNet: bestNet,
      swing: bestNet - worstNet,
      lastSessionNet,
      avgNet,
      stdDev,
      roi,
      comeback,
      formNet,
      winStreak: longestRun(sessions, (s) => isWin(s.net)),
      lossStreak: longestRun(sessions, (s) => isLoss(s.net)),
    };
  });
  type PlayerStat = (typeof playerStats)[number];

  const winRateLabel = (p: PlayerStat) => `${Math.round(p.winRate)}%`;
  const pct = (v: number) => `${v > 0 ? "+" : v < 0 ? "-" : ""}${Math.abs(Math.round(v))}%`;
  const plural = (v: number, word: string) => `${v} ${word}${v === 1 ? "" : "s"}`;
  const rankBy = (
    pool: PlayerStat[],
    compare: (a: PlayerStat, b: PlayerStat) => number,
    value: (p: PlayerStat) => string,
    extra?: (p: PlayerStat) => Partial<LeaderboardRow>,
  ): LeaderboardRow[] =>
    // Name is the final tie-break so equal players always come out in the
    // same order — the end-game position diff relies on that.
    [...pool]
      .sort((a, b) => compare(a, b) || a.name.localeCompare(b.name))
      .map((p, idx) => ({
        rank: idx + 1,
        player: p.name,
        value: value(p),
        winRate: winRateLabel(p),
        sessions: p.sessions,
        positive: p.netLifetime >= 0,
        ...extra?.(p),
      }));
  const rated = playerStats.filter((p) => p.sessions >= MIN_SESSIONS_FOR_RATE_AWARDS);
  const desc = (f: (p: PlayerStat) => number) => (a: PlayerStat, b: PlayerStat) => f(b) - f(a);
  const asc = (f: (p: PlayerStat) => number) => (a: PlayerStat, b: PlayerStat) => f(a) - f(b);

  // 1. The Rich List (overall-leader). Whoever tops it holds the Money Printer award.
  const overallLeaderRows = rankBy(
    playerStats,
    desc((p) => p.netLifetime),
    (p) => formatCurrency(p.netLifetime, true),
    (p) => ({
      trendDirection: p.lastSessionNet > EPS ? "up" : p.lastSessionNet < -EPS ? "down" : "flat",
    }),
  );

  // 2. Probably Cheating (the-shark). Rate-based, so only players with
  // enough sessions qualify; if nobody does yet, the board is empty and the
  // page renders no board.
  const sharkRows = rankBy(
    rated,
    (a, b) => {
      const diff = b.winRate - a.winRate;
      if (Math.abs(diff) > 0.001) return diff;
      return b.netLifetime - a.netLifetime;
    },
    winRateLabel,
  );

  // 3. Mortgage Material (the-whale)
  const whaleRows = rankBy(playerStats, desc((p) => p.totalBuyIn), (p) => formatCurrency(p.totalBuyIn));

  // 4. The Pit (the-tank) — lowest single-session net first
  const tankRows = rankBy(playerStats, asc((p) => p.worstSingleNet), (p) => formatCurrency(p.worstSingleNet, true));

  // 5. Food Gremlin (the-vacuum)
  const vacuumRows = rankBy(playerStats, desc((p) => p.totalFood), (p) => formatCurrency(p.totalFood));

  // 6. Part of the Furniture (the-grinder)
  const grinderRows = rankBy(playerStats, desc((p) => p.sessions), (p) => String(p.sessions));

  // 7. Cardiac Episode (the-maniac)
  const maniacRows = rankBy(playerStats, desc((p) => p.swing), (p) => formatCurrency(p.swing));

  // 8. Jackpot Night — best single-session net
  const jackpotRows = rankBy(playerStats, desc((p) => p.bestSingleNet), (p) => formatCurrency(p.bestSingleNet, true));

  // 9. Hedge Fund — lifetime return on money bought in
  const hedgeRows = rankBy(rated, desc((p) => p.roi), (p) => pct(p.roi));

  // 10. Bread Winner — average net per session
  const breadRows = rankBy(rated, desc((p) => p.avgNet), (p) => formatCurrency(p.avgNet, true));

  // 11. On a Heater — longest run of winning sessions (ties → more profit)
  const heaterRows = rankBy(
    playerStats.filter((p) => p.winStreak > 0),
    (a, b) => b.winStreak - a.winStreak || b.netLifetime - a.netLifetime,
    (p) => plural(p.winStreak, "night"),
  );

  // 12. Purple Patch — net over each player's last FORM_WINDOW sessions
  const formRows = rankBy(playerStats, desc((p) => p.formNet), (p) => formatCurrency(p.formNet, true));

  // 13. Lazarus — biggest climb back from a lifetime low
  const lazarusRows = rankBy(playerStats.filter((p) => p.comeback > EPS), desc((p) => p.comeback), (p) => formatCurrency(p.comeback, true));

  // 14. Ice in the Veins — smallest spread of results (std dev of session nets)
  const rockRows = rankBy(rated, asc((p) => p.stdDev), (p) => `±${formatCurrency(p.stdDev)}`);

  // 15. Walked Under a Ladder — longest run of losing sessions (ties → bigger lifetime loss)
  const cursedRows = rankBy(
    playerStats.filter((p) => p.lossStreak > 0),
    (a, b) => b.lossStreak - a.lossStreak || a.netLifetime - b.netLifetime,
    (p) => plural(p.lossStreak, "night"),
  );

  const minNote = `Minimum ${MIN_SESSIONS_FOR_RATE_AWARDS} sessions.`;
  const cats: LeaderboardCategory[] = [
    { slug: "overall-leader", title: "The Rich List", subtitle: "Total profit, top to bottom. Whoever's number one is the Money Printer.", metricLabel: "Profit", signed: true, rows: overallLeaderRows },
    { slug: "the-shark", title: "Probably Cheating", subtitle: `Highest share of nights finished up. Statistically suspicious. ${minNote}`, metricLabel: "Win Rate", rows: sharkRows },
    { slug: "the-jackpot", title: "Jackpot Night", subtitle: "Biggest profit in a single night. Still hasn't bought a round.", metricLabel: "Best Night", signed: true, rows: jackpotRows },
    { slug: "the-hedge-fund", title: "Hedge Fund", subtitle: `Best return on every pound bought in. Should be running our pensions. ${minNote}`, metricLabel: "ROI", signed: true, rows: hedgeRows },
    { slug: "the-bread-winner", title: "Bread Winner", subtitle: `Highest average profit per night. Puts food on the table — usually ours. ${minNote}`, metricLabel: "Avg / Night", signed: true, rows: breadRows },
    { slug: "the-heater", title: "On a Heater", subtitle: "Longest run of winning nights in a row. Someone check the deck.", metricLabel: "Win Streak", rows: heaterRows },
    { slug: "the-in-form", title: "Purple Patch", subtitle: `Profit over each player's last ${FORM_WINDOW} sessions. Past glories don't count here.`, metricLabel: `Last ${FORM_WINDOW}`, signed: true, rows: formRows },
    { slug: "the-lazarus", title: "Lazarus", subtitle: "Biggest climb back from their lowest point. Rose from the dead, wallet first.", metricLabel: "Comeback", signed: true, rows: lazarusRows },
    { slug: "the-rock", title: "Ice in the Veins", subtitle: `Smallest swings night to night. Results flatter than a pint left out overnight. ${minNote}`, metricLabel: "Spread", rows: rockRows },
    { slug: "the-whale", title: "Mortgage Material", subtitle: "Most money bought in, all time. The bank manager is sweating.", metricLabel: "Total Invested", rows: whaleRows },
    { slug: "the-tank", title: "The Pit", subtitle: "Worst loss in a single night. We don't talk about that night.", metricLabel: "Worst Loss", signed: true, rows: tankRows },
    { slug: "the-cursed", title: "Walked Under a Ladder", subtitle: "Longest run of losing nights in a row. Has tried turning their chair round.", metricLabel: "Loss Streak", rows: cursedRows },
    { slug: "the-vacuum", title: "Food Gremlin", subtitle: "Most spent on food, all time. Here for the pizza, stayed for the pizza.", metricLabel: "Food Spend", rows: vacuumRows },
    { slug: "the-grinder", title: "Part of the Furniture", subtitle: "Most nights played. We've started forwarding their post here.", metricLabel: "Sessions", rows: grinderRows },
    { slug: "the-maniac", title: "Cardiac Episode", subtitle: "Biggest gap between best and worst night. Someone fetch the defibrillator.", metricLabel: "Max Swing", rows: maniacRows },
  ];
  return Object.fromEntries(cats.map((c) => [c.slug, c]));
}

// ---------------------------------------------------------------------------
// Position changes caused by one game
// ---------------------------------------------------------------------------

export type PositionChange = {
  player: string;
  /** Rank before the game, or null if the player wasn't on this board yet. */
  before: number | null;
  after: number;
  /** Places gained (positive) or lost (negative); 0 if unchanged or new. */
  delta: number;
  value: string;
  /** True for players who played in the game. */
  played: boolean;
};

export type CategoryPositionChanges = {
  slug: string;
  title: string;
  metricLabel: string;
  signed?: boolean;
  changes: PositionChange[];
};

/**
 * Rankings on every leaderboard before and after `game`, diffed per player.
 * `games` is the effective games list (newest first); any copy of `game`
 * already in it is ignored, so this gives the same answer whether or not
 * the game has finished saving yet. `game` is treated as the newest game.
 */
export function computeLeaderboardPositionChanges(
  games: HistoricalGame[],
  game: HistoricalGame,
): CategoryPositionChanges[] {
  const others = games.filter((g) => g && g.id !== game.id);
  const before = computeLeaderboardCategories(others);
  const after = computeLeaderboardCategories([game, ...others]);
  const playedSet = new Set(game.players.map((p) => p.name.toLowerCase()));

  return leaderboardCategoryOrder
    .map((slug) => after[slug])
    .filter((c): c is LeaderboardCategory => Boolean(c) && c.rows.length > 0)
    .map((c) => {
      const prev = new Map(
        (before[c.slug]?.rows ?? []).map((r) => [r.player.toLowerCase(), r.rank]),
      );
      return {
        slug: c.slug,
        title: c.title,
        metricLabel: c.metricLabel,
        signed: c.signed,
        changes: c.rows.map((r) => {
          const b = prev.get(r.player.toLowerCase()) ?? null;
          return {
            player: r.player,
            before: b,
            after: r.rank,
            delta: b === null ? 0 : b - r.rank,
            value: r.value,
            played: playedSet.has(r.player.toLowerCase()),
          };
        }),
      };
    });
}

export type HeadlineMove = { slug: string; board: string; change: PositionChange };

/**
 * The climbs worth shouting about after a game: taking a top spot first, then
 * the biggest jumps. One per player, so a big night for one person doesn't
 * fill the list. Ties go to the earlier board.
 */
export function headlineMoves(boards: readonly CategoryPositionChanges[], limit = 4): HeadlineMove[] {
  const climbs = boards.flatMap((b) =>
    b.changes.filter((c) => c.played && c.delta > 0).map((change) => ({ slug: b.slug, board: b.title, change })),
  );
  climbs.sort(
    (a, b) => Number(b.change.after === 1) - Number(a.change.after === 1) || b.change.delta - a.change.delta,
  );
  const seen = new Set<string>();
  return climbs.filter(({ change }) => !seen.has(change.player) && seen.add(change.player)).slice(0, limit);
}
