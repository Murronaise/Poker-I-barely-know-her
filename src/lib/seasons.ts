import { type HistoricalGame } from "./historical-games";
import { gameDateKey } from "./format";
import { isWin } from "./win-rule";

// ---------------------------------------------------------------------------
// Seasons
// ---------------------------------------------------------------------------
// A season is a calendar quarter ("2026-Q4") or a whole calendar year
// ("2026"). Nothing is stored: every season is derived from the effective
// games list (game-store.ts) by game date, so adding or editing a game
// re-scores the seasons automatically.
//
// "Net" is poker net only (cash-out minus buy-in); food is settled separately
// and never counts toward a season, same as the leaderboards.

/** Nights a player needs in a season before they can be its champion. */
export const MIN_NIGHTS_FOR_CHAMPION = 2;

/** A sliver either side of zero counts as breaking even, not a win/loss. */
const EPS = 0.005;

export type SeasonKind = "quarter" | "year";

export type Season = {
  /** "2026-Q4" for a quarter, "2026" for a year. Used in URLs. */
  id: string;
  kind: SeasonKind;
  year: number;
  /** 1..4 for quarters, null for a whole year. */
  quarter: 1 | 2 | 3 | 4 | null;
  /** The one label used everywhere: "Q4 2026" / "2026". */
  label: string;
  /** Months covered: "Oct–Dec" for a quarter, null for a whole year. */
  months: string | null;
  /** First day, "YYYY-MM-DD". */
  start: string;
  /** Last day (inclusive), "YYYY-MM-DD". */
  end: string;
};

export type SeasonStanding = {
  rank: number;
  player: string;
  net: number;
  nights: number;
  /** Nights finished in profit. */
  wins: number;
  /** Best single night in the season (can be negative). */
  bestNight: number;
  /** Played enough nights to be champion (MIN_NIGHTS_FOR_CHAMPION). */
  eligible: boolean;
};

export type SeasonResult = {
  season: Season;
  /** Games played in the season. */
  gameCount: number;
  standings: SeasonStanding[];
  /** Winner (finished) or current leader (in progress); null if nobody qualifies. */
  champion: SeasonStanding | null;
  /** Past its last day. A finished season's champion is final. */
  finished: boolean;
};

const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
const pad = (n: number) => n.toString().padStart(2, "0");

function quarterSeason(year: number, quarter: 1 | 2 | 3 | 4): Season {
  const startMonth = (quarter - 1) * 3 + 1;
  const endMonth = startMonth + 2;
  const lastDay = new Date(Date.UTC(year, endMonth, 0)).getUTCDate();
  return {
    id: `${year}-Q${quarter}`,
    kind: "quarter",
    year,
    quarter,
    label: `Q${quarter} ${year}`,
    months: `${MONTH_ABBR[startMonth - 1]}–${MONTH_ABBR[endMonth - 1]}`,
    start: `${year}-${pad(startMonth)}-01`,
    end: `${year}-${pad(endMonth)}-${pad(lastDay)}`,
  };
}

function yearSeason(year: number): Season {
  return {
    id: String(year),
    kind: "year",
    year,
    quarter: null,
    label: String(year),
    months: null,
    start: `${year}-01-01`,
    end: `${year}-12-31`,
  };
}

/** Parse "2026" or "2026-Q4" (any case) into a season, or null. */
export function parseSeasonId(input: string | null | undefined): Season | null {
  if (!input) return null;
  const m = /^(\d{4})(?:-q([1-4]))?$/i.exec(input.trim());
  if (!m) return null;
  const year = Number(m[1]);
  if (year < 2000 || year > 2100) return null;
  return m[2] ? quarterSeason(year, Number(m[2]) as 1 | 2 | 3 | 4) : yearSeason(year);
}

/**
 * Parse a quarterly wrap URL's two segments — "2026", "q4" (any case) — into
 * a Season, or null. Used by `/recap/[year]/[quarter]` and its matching
 * share-image route, so both agree on exactly one URL shape.
 */
export function parseQuarterRouteParams(yearParam: string, quarterParam: string): Season | null {
  const m = /^q([1-4])$/i.exec(quarterParam.trim());
  if (!m) return null;
  return parseSeasonId(`${yearParam}-Q${m[1]}`);
}

/** Season for a game's "YYYY-MM-DD" key, as year + quarter, or null. */
function seasonKeysOf(dateKey: string): { year: number; quarter: 1 | 2 | 3 | 4 } | null {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(dateKey);
  if (!m) return null;
  return { year: Number(m[1]), quarter: (Math.floor((Number(m[2]) - 1) / 3) + 1) as 1 | 2 | 3 | 4 };
}

function gameKey(g: HistoricalGame): string {
  return gameDateKey(g.playedAt ?? g.date) || gameDateKey(g.date);
}

/** The season ids ("2026", "2026-Q4") of the calendar day `now` (London time). */
export function currentSeasonIds(now: Date): { year: string; quarter: string } {
  const keys = seasonKeysOf(gameDateKey(now));
  if (!keys) return { year: "", quarter: "" };
  return { year: String(keys.year), quarter: `${keys.year}-Q${keys.quarter}` };
}

/** True once the whole last day of the season is in the past. */
export function isSeasonFinished(season: Season, now: Date): boolean {
  const today = gameDateKey(now);
  return today !== "" && today > season.end;
}

/** Games inside a season, in the order given. */
export function gamesInSeason(games: HistoricalGame[], season: Season): HistoricalGame[] {
  return games.filter((g) => {
    if (!g) return false;
    const key = gameKey(g);
    return key !== "" && key >= season.start && key <= season.end;
  });
}

/**
 * Every season that has at least one game: for each year (newest first) the
 * year itself followed by its quarters, newest first.
 */
export function listSeasons(games: HistoricalGame[]): Season[] {
  const quarters = new Set<string>();
  for (const g of games) {
    if (!g) continue;
    const keys = seasonKeysOf(gameKey(g));
    if (keys) quarters.add(`${keys.year}-${keys.quarter}`);
  }
  const years = [...new Set([...quarters].map((q) => Number(q.slice(0, 4))))].sort((a, b) => b - a);
  const out: Season[] = [];
  for (const year of years) {
    out.push(yearSeason(year));
    for (const q of [4, 3, 2, 1] as const) {
      if (quarters.has(`${year}-${q}`)) out.push(quarterSeason(year, q));
    }
  }
  return out;
}

type Acc = { player: string; latest: string; net: number; nights: number; wins: number; bestNight: number };

/**
 * Standings for a season: net profit first; ties go to fewer nights played,
 * then the better best night, then name. Rank is the position in that order.
 */
export function seasonStandings(games: HistoricalGame[], season: Season): SeasonStanding[] {
  const byPlayer = new Map<string, Acc>();
  for (const g of gamesInSeason(games, season)) {
    const key = gameKey(g);
    for (const p of g.players ?? []) {
      if (!p || !p.name) continue;
      const net = (p.cashOut ?? 0) - (p.buyIn ?? 0);
      const lower = p.name.toLowerCase();
      let a = byPlayer.get(lower);
      if (!a) {
        a = { player: p.name, latest: key, net: 0, nights: 0, wins: 0, bestNight: net };
        byPlayer.set(lower, a);
      }
      // Show the casing from the most recent game.
      if (key >= a.latest) {
        a.latest = key;
        a.player = p.name;
      }
      a.net += net;
      a.nights += 1;
      if (isWin(net)) a.wins += 1;
      a.bestNight = Math.max(a.bestNight, net);
    }
  }
  return [...byPlayer.values()]
    .sort(
      (a, b) =>
        Math.abs(b.net - a.net) > EPS
          ? b.net - a.net
          : a.nights - b.nights ||
            b.bestNight - a.bestNight ||
            a.player.localeCompare(b.player),
    )
    .map((a, i) => ({
      rank: i + 1,
      player: a.player,
      net: a.net,
      nights: a.nights,
      wins: a.wins,
      bestNight: a.bestNight,
      eligible: a.nights >= MIN_NIGHTS_FOR_CHAMPION,
    }));
}

/**
 * The champion of a set of standings: the top-ranked player who played at
 * least MIN_NIGHTS_FOR_CHAMPION nights and finished in profit. Null if
 * nobody qualifies. For a season still in progress this is the leader.
 */
export function seasonChampion(standings: SeasonStanding[]): SeasonStanding | null {
  return standings.find((s) => s.eligible && s.net > EPS) ?? null;
}

/** Standings, champion and finished flag for one season. */
export function computeSeason(games: HistoricalGame[], season: Season, now: Date): SeasonResult {
  const standings = seasonStandings(games, season);
  return {
    season,
    gameCount: gamesInSeason(games, season).length,
    standings,
    champion: seasonChampion(standings),
    finished: isSeasonFinished(season, now),
  };
}

/** Results for every season that has games (same order as listSeasons). */
export function computeAllSeasons(games: HistoricalGame[], now: Date): SeasonResult[] {
  return listSeasons(games).map((s) => computeSeason(games, s, now));
}

export type SeasonTrophy = {
  season: Season;
  net: number;
  nights: number;
};

/** Finished seasons (quarters and years) that `player` won, newest first. */
export function playerTrophies(games: HistoricalGame[], player: string, now: Date): SeasonTrophy[] {
  const lower = player.toLowerCase();
  const out: SeasonTrophy[] = [];
  for (const r of computeAllSeasons(games, now)) {
    if (!r.finished || !r.champion) continue;
    if (r.champion.player.toLowerCase() !== lower) continue;
    out.push({ season: r.season, net: r.champion.net, nights: r.champion.nights });
  }
  return out;
}

/** A season's champion row with the season it belongs to, for display. */
export type SeasonChampionEntry = {
  id: string;
  label: string;
  months: string | null;
  kind: SeasonKind;
  finished: boolean;
  /** Null when no one qualified. */
  champion: { player: string; net: number; nights: number } | null;
};

/** Year champion plus the year's quarter champions (quarters with games only). */
export function yearChampions(
  games: HistoricalGame[],
  year: number,
  now: Date,
): { year: SeasonChampionEntry; quarters: SeasonChampionEntry[] } {
  const toEntry = (r: SeasonResult): SeasonChampionEntry => ({
    id: r.season.id,
    label: r.season.label,
    months: r.season.months,
    kind: r.season.kind,
    finished: r.finished,
    champion: r.champion
      ? { player: r.champion.player, net: r.champion.net, nights: r.champion.nights }
      : null,
  });
  const results = computeAllSeasons(games, now).filter((r) => r.season.year === year);
  const yearResult =
    results.find((r) => r.season.kind === "year") ?? computeSeason(games, yearSeason(year), now);
  const quarters = results
    .filter((r) => r.season.kind === "quarter")
    .sort((a, b) => (a.season.quarter ?? 0) - (b.season.quarter ?? 0))
    .map(toEntry);
  return { year: toEntry(yearResult), quarters };
}
