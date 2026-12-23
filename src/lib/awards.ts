import { type HistoricalGame } from "./historical-games";
import { formatCurrency, gameDateKey } from "./format";
import { computeSeason, gamesInSeason, parseSeasonId, type Season, type SeasonStanding } from "./seasons";
import { isWin } from "./win-rule";

// ---------------------------------------------------------------------------
// End-of-year awards night
// ---------------------------------------------------------------------------
// Pure: every award is derived from the effective games list (game-store.ts),
// the same source as the recap page and the seasons. Nothing is stored.
//
// "Net" is poker net only (cash-out minus buy-in); food never counts.
//
// Rebuys and busts are not logged for finished games (game_players only has
// total buy-in and cash-out), so they are estimated from the money:
// - a night's "standard buy-in" is the most common buy-in among its players
//   (ties go to the smaller amount);
// - a player's rebuys that night = ceil((buyIn - standard) / standard) when
//   buyIn is more than the standard (a partial top-up counts as one);
// - a "bust" (for Bust of the Year) is a night finished with nothing left
//   (cash-out under 1p).
//
// Tie-breaks are documented on computeAwards; the final fallback is always
// the player's name, A-Z, so the result is fully deterministic.

export type AwardId =
  | "biggest-winner"
  | "most-improved"
  | "most-rebuys"
  | "luckiest-night"
  | "iron-man"
  | "season-champion"
  | "comeback-kid"
  | "felt-collector"
  | "quarter-champion";

/** The raw numbers behind an award, for drawing it (the recap story). */
export type AwardFigure =
  | { kind: "lead"; net: number; runnerUp: { player: string; net: number } | null }
  | { kind: "night"; buyIn: number; cashOut: number }
  | { kind: "halves"; first: number; second: number }
  | { kind: "count"; on: number; of: number }
  | { kind: "rebuys"; count: number }
  | { kind: "climb"; low: number; final: number };

export type Award = {
  id: AwardId;
  /** "Biggest Winner" */
  title: string;
  /** Display name with the casing from the player's latest game. */
  player: string;
  /** Headline stat, already formatted: "+£182.40", "7 nights", "5 rebuys". */
  stat: string;
  /** Smaller supporting detail: "across 7 nights", "on 5 Dec 2026". */
  detail: string;
  /** Short witty line, UK English. */
  quip: string;
  /** Raw number behind `stat`, handy for tests and sorting. */
  value: number;
  figure: AwardFigure;
};

export type AwardsNight = {
  year: number;
  /** Games in the year. */
  gameCount: number;
  /** Awards in presentation order; an award nobody qualifies for is left out. */
  awards: Award[];
};

const EPS = 0.005;
const MIN_NIGHTS_IMPROVED = 4;

type Night = {
  key: string;
  /** Position of the game in the input list (stable ordering for same-day games). */
  order: number;
  gameDate: string;
  net: number;
  buyIn: number;
  cashOut: number;
  rebuys: number;
  topUp: number;
};

type Player = { lower: string; name: string; latestKey: string; latestOrder: number; nights: Night[] };

const clean = (n: number) => (Math.abs(n) < EPS ? 0 : n);

function gameKey(g: HistoricalGame): string {
  return gameDateKey(g.playedAt ?? g.date) || gameDateKey(g.date);
}

/** Most common buy-in (> 0) among a game's players; ties go to the smaller. 0 if none. */
export function standardBuyIn(game: HistoricalGame): number {
  const counts = new Map<number, number>();
  for (const p of game.players ?? []) {
    const b = p?.buyIn ?? 0;
    if (b > 0) counts.set(b, (counts.get(b) ?? 0) + 1);
  }
  let best = 0;
  let bestCount = 0;
  for (const [amount, count] of counts) {
    if (count > bestCount || (count === bestCount && amount < best)) {
      best = amount;
      bestCount = count;
    }
  }
  return best;
}

/** Estimated rebuys for one buy-in against the night's standard buy-in. */
export function rebuysFor(buyIn: number, standard: number): number {
  if (standard <= 0 || buyIn <= standard + EPS) return 0;
  return Math.ceil((buyIn - standard) / standard - 1e-9);
}

/** Estimated rebuys per player of a game, in the same order as `game.players`. */
export function estimateRebuys(game: HistoricalGame): number[] {
  const standard = standardBuyIn(game);
  return (game.players ?? []).map((p) => rebuysFor(p?.buyIn ?? 0, standard));
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function pick(options: string[], name: string): string {
  return options[hash(name.toLowerCase()) % options.length];
}

const QUIPS: Record<AwardId, string[]> = {
  "biggest-winner": [
    "Other people's money has never looked so comfortable in a pocket.",
    "Pays for the pizza and still goes home up.",
    "Suspiciously good, and we are keeping an eye on them.",
  ],
  "season-champion": [
    "Wears the belt, even to bed.",
    "Q4 belongs to them. The rest of us are just visiting.",
  ],
  "luckiest-night": [
    "The cards fell in their favour and stayed there.",
    "One night, one very kind deck.",
  ],
  "most-improved": [
    "Started the year a caterpillar. Look at them now.",
    "Learned from the early losses, which is more than can be said for some.",
    "A glow-up worthy of a film montage.",
  ],
  "iron-man": [
    "Never misses a night. The chair has taken their shape.",
    "Attendance record intact, snacks presumably also.",
    "Never misses a night, and never creases under pressure.",
  ],
  "most-rebuys": [
    "Believes in the product enough to keep investing in it.",
    "Generous to the prize pot, bless them.",
    "Heavy is the head that keeps reaching for its wallet.",
  ],
  "comeback-kid": [
    "Dug a hole, then climbed out of it with style.",
    "Was on the ropes. Now won't stop going on about it.",
  ],
  "felt-collector": [
    "Has seen the bottom of the stack more often than anyone, and keeps coming back.",
    "Gave the felt a lot of attention this year.",
    "Set in stone, unlike their chip stack.",
  ],
  // Separate from "season-champion" (the yearly night's Q4-specific award)
  // so its quip pool never references "Q4" for a champion of some other
  // quarter — see computeQuarterAwards.
  "quarter-champion": [
    "Wears the belt, even to bed.",
    "This quarter belongs to them. The rest of us are just visiting.",
  ],
};

type Candidate = { p: Player; value: number; tie: number[] };

/**
 * Best candidate: higher `value` first, then each `tie` entry in turn (higher
 * wins), then name A-Z. Values within EPS count as equal.
 */
function best(cands: Candidate[]): Candidate | null {
  if (cands.length === 0) return null;
  return [...cands].sort((a, b) => {
    if (Math.abs(a.value - b.value) > EPS) return b.value - a.value;
    for (let i = 0; i < a.tie.length; i++) {
      if (Math.abs(a.tie[i] - b.tie[i]) > EPS) return b.tie[i] - a.tie[i];
    }
    return a.p.name.localeCompare(b.p.name);
  })[0];
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const sum = (xs: Night[], f: (n: Night) => number) => xs.reduce((t, n) => t + f(n), 0);
const netOf = (pl: Player) => clean(sum(pl.nights, (n) => n.net));

function makeAward(id: AwardId, title: string, player: string, stat: string, detail: string, value: number, figure: AwardFigure): Award {
  return { id, title, player, stat, detail, quip: pick(QUIPS[id], player), value, figure };
}

/** Best net first; ties go to fewer nights, then name A-Z (so the top of the
 *  table is always the Biggest Winner). */
function byNet(all: Player[]): Player[] {
  return [...all].sort((a, b) => {
    const d = netOf(b) - netOf(a);
    if (Math.abs(d) > EPS) return d;
    return a.nights.length - b.nights.length || a.name.localeCompare(b.name);
  });
}

/** A winner's margin over the next best of `rows` (best first). */
function leadFigure(net: number, winner: string, rows: { player: string; net: number }[]): AwardFigure {
  const next = rows.find((r) => r.player.toLowerCase() !== winner.toLowerCase());
  return { kind: "lead", net, runnerUp: next ? { player: next.player, net: clean(next.net) } : null };
}

/** Same, for a season: only players who could have been champion count. */
function seasonLeadFigure(champion: SeasonStanding, standings: SeasonStanding[]): AwardFigure {
  return leadFigure(champion.net, champion.player, standings.filter((s) => s.eligible));
}

export type YearStanding = {
  name: string;
  net: number;
  /** Oldest first. */
  nights: { date: string; net: number }[];
};

function yearGamesOf(games: HistoricalGame[], year: number): HistoricalGame[] {
  return (games ?? []).filter((g) => g && gameKey(g).startsWith(`${year}-`));
}

/** The year's games, oldest first. */
export function gamesInYear(games: HistoricalGame[], year: number): HistoricalGame[] {
  return yearGamesOf(games, year).sort((a, b) => gameKey(a).localeCompare(gameKey(b)));
}

/** Everyone who played in `year`, best net first. */
export function yearStandings(games: HistoricalGame[], year: number): YearStanding[] {
  return byNet(buildPlayers(yearGamesOf(games, year))).map((p) => ({
    name: p.name,
    net: netOf(p),
    nights: p.nights.map((n) => ({ date: n.gameDate, net: n.net })),
  }));
}

/**
 * Builds each player's per-night record from an already-filtered, in-order
 * list of games (a calendar year for `computeAwards`, a quarter's date
 * range for `computeQuarterAwards`). `order` is this list's own index, which
 * is enough: every tie-break below only ever compares nights within the
 * same player/filtered set, never against the full unfiltered games list.
 */
function buildPlayers(games: HistoricalGame[]): Player[] {
  const players = new Map<string, Player>();
  games.forEach((g, order) => {
    if (!g) return;
    const key = gameKey(g);
    if (!key) return;
    const standard = standardBuyIn(g);
    for (const p of g.players ?? []) {
      if (!p || !p.name) continue;
      const buyIn = p.buyIn ?? 0;
      const cashOut = p.cashOut ?? 0;
      const rebuys = rebuysFor(buyIn, standard);
      const night: Night = {
        key,
        order,
        gameDate: g.date,
        net: clean(cashOut - buyIn),
        buyIn,
        cashOut,
        rebuys,
        topUp: rebuys > 0 ? buyIn - standard : 0,
      };
      const lower = p.name.toLowerCase();
      let pl = players.get(lower);
      if (!pl) {
        pl = { lower, name: p.name, latestKey: key, latestOrder: order, nights: [] };
        players.set(lower, pl);
      }
      if (key > pl.latestKey || (key === pl.latestKey && order >= pl.latestOrder)) {
        pl.latestKey = key;
        pl.latestOrder = order;
        pl.name = p.name;
      }
      pl.nights.push(night);
    }
  });
  const all = [...players.values()];
  for (const pl of all) pl.nights.sort((a, b) => a.key.localeCompare(b.key) || a.order - b.order);
  return all;
}

/** Biggest Winner: most net profit; ties go to fewer nights, then name A-Z.
 *  Shared by the yearly Awards Night and the quarterly wrap. */
function biggestWinnerAward(all: Player[]): Award | null {
  const w = best(all.filter((p) => netOf(p) > 0).map((p) => ({ p, value: netOf(p), tie: [-p.nights.length] })));
  if (!w) return null;
  return makeAward("biggest-winner", "Biggest Winner", w.p.name, formatCurrency(w.value, true),
    `across ${plural(w.p.nights.length, "night", "nights")}`, w.value,
    leadFigure(w.value, w.p.name, byNet(all).map((p) => ({ player: p.name, net: netOf(p) }))));
}

/** Luckiest Night: biggest single-night net; ties go to the earlier game,
 *  then more nights, then name A-Z. Shared by the yearly Awards Night and
 *  the quarterly wrap. */
function luckiestNightAward(all: Player[]): Award | null {
  type L = { p: Player; n: Night };
  const cands: L[] = [];
  for (const p of all) for (const n of p.nights) if (isWin(n.net)) cands.push({ p, n });
  cands.sort((a, b) =>
    Math.abs(a.n.net - b.n.net) > EPS ? b.n.net - a.n.net
      : a.n.key.localeCompare(b.n.key) || a.n.order - b.n.order || a.p.name.localeCompare(b.p.name));
  const w = cands[0];
  if (!w) return null;
  return makeAward("luckiest-night", "Luckiest Night", w.p.name, formatCurrency(w.n.net, true), w.n.gameDate, w.n.net,
    { kind: "night", buyIn: w.n.buyIn, cashOut: w.n.cashOut });
}

/** Rebuy Royalty: most estimated rebuys; ties go to more money topped up,
 *  then name A-Z. Shared by the yearly Awards Night and the quarterly wrap. */
function rebuyRoyaltyAward(all: Player[]): Award | null {
  const cands = all
    .map((p) => ({ p, value: sum(p.nights, (n) => n.rebuys), tie: [sum(p.nights, (n) => n.topUp)] }))
    .filter((c) => c.value >= 1);
  const w = best(cands);
  if (!w) return null;
  return makeAward("most-rebuys", "Rebuy Royalty", w.p.name, plural(w.value, "rebuy", "rebuys"),
    `${formatCurrency(w.tie[0])} topped up`, w.value, { kind: "rebuys", count: w.value });
}

/**
 * All awards for `year`. `now` decides whether the Q4 champion is final
 * ("Q4 2026 Champion") or still the leader ("Q4 2026 Leader").
 *
 * Tie-breaks (then name A-Z): Biggest Winner - fewer nights; Luckiest Night -
 * earlier game, then more nights; Most Improved - more nights; Iron Man -
 * higher net; Rebuy Royalty - more money topped up; Comeback Kid - bigger
 * final net; Bust of the Year - fewer nights (higher bust rate).
 */
export function computeAwards(games: HistoricalGame[], year: number, now: Date): AwardsNight {
  const yearGames = yearGamesOf(games, year);
  const all = buildPlayers(yearGames);

  const awards: Award[] = [];
  const add = (...args: Parameters<typeof makeAward>) => awards.push(makeAward(...args));

  // 1. Biggest Winner
  {
    const w = biggestWinnerAward(all);
    if (w) awards.push(w);
  }

  // 2. Season champion (Q4)
  {
    const season = parseSeasonId(`${year}-Q4`);
    if (season) {
      const r = computeSeason(games, season, now);
      if (r.champion) {
        add("season-champion", `Q4 ${year} ${r.finished ? "Champion" : "Leader"}`, r.champion.player,
          formatCurrency(r.champion.net, true),
          `${plural(r.champion.nights, "night", "nights")} in ${season.months ?? "Oct–Dec"}`, r.champion.net,
          seasonLeadFigure(r.champion, r.standings));
      }
    }
  }

  // 3. Luckiest Night
  {
    const w = luckiestNightAward(all);
    if (w) awards.push(w);
  }

  // 4. Most Improved
  {
    const cands: (Candidate & { first: number; second: number })[] = [];
    for (const p of all) {
      const n = p.nights.length;
      if (n < MIN_NIGHTS_IMPROVED) continue;
      const half = Math.floor(n / 2);
      const first = sum(p.nights.slice(0, half), (x) => x.net) / half;
      const second = sum(p.nights.slice(half), (x) => x.net) / (n - half);
      const value = second - first;
      if (value > EPS) cands.push({ p, value, tie: [n], first, second });
    }
    const w = best(cands) as (Candidate & { first: number; second: number }) | null;
    if (w) {
      add("most-improved", "Most Improved", w.p.name, `${formatCurrency(w.value, true)} a night`,
        `from ${formatCurrency(w.first, true)} to ${formatCurrency(w.second, true)}`, w.value,
        { kind: "halves", first: w.first, second: w.second });
    }
  }

  // 5. Iron Man
  {
    const w = best(all.map((p) => ({ p, value: p.nights.length, tie: [netOf(p)] })));
    if (w) add("iron-man", "Iron Man", w.p.name, plural(w.value, "night", "nights"), `out of ${yearGames.length}`, w.value,
      { kind: "count", on: w.value, of: yearGames.length });
  }

  // 6. Rebuy Royalty
  {
    const w = rebuyRoyaltyAward(all);
    if (w) awards.push(w);
  }

  // 7. Comeback Kid
  {
    const cands: (Candidate & { low: number; final: number })[] = [];
    for (const p of all) {
      let run = 0;
      let low = 0;
      for (const n of p.nights) {
        run += n.net;
        if (run < low) low = run;
      }
      const final = clean(run);
      const value = final - low;
      if (low < -EPS && value > EPS) cands.push({ p, value, tie: [final], low, final });
    }
    const w = best(cands) as (Candidate & { low: number; final: number }) | null;
    if (w) {
      add("comeback-kid", "Comeback Kid", w.p.name, `${formatCurrency(w.value, true)} climb`,
        `from ${formatCurrency(w.low, true)} to ${formatCurrency(w.final, true)}`, w.value,
        { kind: "climb", low: w.low, final: w.final });
    }
  }

  // 8. Bust of the Year
  {
    const cands = all
      .map((p) => ({ p, value: p.nights.filter((n) => n.cashOut < 0.01).length, tie: [-p.nights.length] }))
      .filter((c) => c.value >= 1);
    const w = best(cands);
    if (w) {
      add("felt-collector", "Bust of the Year", w.p.name, plural(w.value, "bust", "busts"),
        `out of ${plural(w.p.nights.length, "night", "nights")}`, w.value,
        { kind: "count", on: w.value, of: w.p.nights.length });
    }
  }

  return { year, gameCount: yearGames.length, awards };
}

// ---------------------------------------------------------------------------
// Quarterly "Season Wrap" (backlog F10)
// ---------------------------------------------------------------------------

export type QuarterAwardsNight = {
  season: Season;
  /** Games in the quarter. */
  gameCount: number;
  /**
   * Awards in presentation order. The hero "Quarter Champion" award is
   * always first when present (so AwardsNight.tsx's existing `i === 0` hero
   * styling picks it up with no component change). An award nobody
   * qualifies for is left out, same as the yearly night.
   */
  awards: Award[];
};

/**
 * A condensed awards set for one quarter — backlog F10's "season wrap".
 * Reuses `computeAwards`'s exact scoring/tie-break logic for three of its
 * categories (via the shared `buildPlayers`/`biggestWinnerAward`/
 * `luckiestNightAward`/`rebuyRoyaltyAward` helpers above), re-scoped from a
 * calendar year to one quarter's date range via `seasons.ts`'s own
 * `gamesInSeason` slicing, instead of a parallel code path.
 *
 * Deliberately a smaller set than the yearly Awards Night's 8 categories:
 * - **Most Improved** (needs `MIN_NIGHTS_IMPROVED` nights split into two
 *   comparable halves) and **Iron Man** (attendance is a much less
 *   interesting signal over 3 months than a full year — see the backlog's
 *   own note) are dropped as not meaningful over a quarter's sample size.
 * - **Comeback Kid** and **Bust of the Year** are dropped to keep a Nice-tier
 *   feature's category count tight, matching the approved mockup (hero +
 *   3 — Biggest Winner, Luckiest Night, Rebuy Royalty).
 * - **Season Champion** becomes the hero **Quarter Champion** award,
 *   computed via `seasons.ts`'s own `computeSeason` (the exact same
 *   champion/eligibility rules — `MIN_NIGHTS_FOR_CHAMPION`, net > 0 — the
 *   Season Race widget and the yearly recap's quarter-champions row already
 *   use) rather than re-derived here, since it needs no rebuy/night-level
 *   detail the way the other three do.
 *
 * Callers must only call this for a *finished* quarter (`isSeasonFinished`)
 * — an in-progress quarter's "Quarter Champion" is a leaderboard, not a wrap.
 */
export function computeQuarterAwards(games: HistoricalGame[], season: Season, now: Date): QuarterAwardsNight {
  const seasonGames = gamesInSeason(games, season);
  const all = buildPlayers(seasonGames);
  const awards: Award[] = [];

  // Hero: Quarter Champion.
  const { champion, standings } = computeSeason(games, season, now);
  if (champion) {
    awards.push(
      makeAward(
        "quarter-champion",
        "Quarter Champion",
        champion.player,
        formatCurrency(champion.net, true),
        `${plural(champion.nights, "night", "nights")} in ${season.months ?? season.label}`,
        champion.net,
        seasonLeadFigure(champion, standings),
      ),
    );
  }

  const biggestWinner = biggestWinnerAward(all);
  if (biggestWinner) awards.push(biggestWinner);

  const luckiestNight = luckiestNightAward(all);
  if (luckiestNight) awards.push(luckiestNight);

  const rebuyRoyalty = rebuyRoyaltyAward(all);
  if (rebuyRoyalty) awards.push(rebuyRoyalty);

  return { season, gameCount: seasonGames.length, awards };
}
