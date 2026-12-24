import { pointsNightDate, pointsYear, type PointsNight } from "./points-night";
import { gamesInYear, computeAwards, yearStandings, type Award, type AwardId } from "./awards";
import { gameDateKey, parseGameDate } from "./format";
import type { HistoricalGame } from "./historical-games";
import { isWin } from "./win-rule";

// Everything the tap-through recap (/recap/<year>/story) shows, worked out from
// the games list. Pure: no I/O. The awards themselves come from awards.ts, so
// the story and the full recap page always agree.

/** Lightest first, so the story builds up to the year's Biggest Winner. */
const STORY_ORDER: AwardId[] = [
  "most-rebuys",
  "felt-collector",
  "iron-man",
  "luckiest-night",
  "comeback-kid",
  "most-improved",
  "season-champion",
  "biggest-winner",
];

export type StoryResult = { net: number; date: string };

export type StoryPlayer = {
  name: string;
  /** 1 = best net of the year. */
  rank: number;
  net: number;
  nights: number;
  /** Nights finished in profit. */
  ahead: number;
  best: StoryResult;
  worst: StoryResult;
};

export type RecapStory = {
  year: number;
  /** False while the year still has months to go: "2027 so far". */
  wrapped: boolean;
  totalPot: number;
  totalFood: number;
  /** Oldest first. */
  nights: { date: string; pot: number }[];
  biggestPot: { date: string; pot: number };
  /** Null when nobody finished up (or down) all year. */
  bestNight: (StoryResult & { player: string }) | null;
  worstNight: (StoryResult & { player: string }) | null;
  awards: Award[];
  /** Null when there weren't any points nights. */
  points: { nights: number; wins: number; best: string[] } | null;
  /** Best net first. */
  players: StoryPlayer[];
};

/** "4 Dec": the year is already on screen. */
export function shortGameDate(date: string): string {
  const d = parseGameDate(date);
  return d ? `${d.day} ${d.monthShort}` : date;
}

/** Null when nobody played that year. */
export function buildRecapStory(
  allGames: HistoricalGame[],
  year: number,
  now: Date,
  pointsNights: readonly PointsNight[] = [],
): RecapStory | null {
  const games = gamesInYear(allGames, year);
  const standings = yearStandings(allGames, year);
  if (games.length === 0 || standings.length === 0) return null;

  const nights = games.map((g) => ({ date: shortGameDate(g.date), pot: g.totalPot || 0 }));

  const players = standings.map((s, i): StoryPlayer => {
    const results = s.nights.map((n) => ({ net: n.net, date: shortGameDate(n.date) }));
    return {
      name: s.name,
      rank: i + 1,
      net: s.net,
      nights: results.length,
      ahead: results.filter((n) => isWin(n.net)).length,
      best: results.reduce((a, b) => (b.net > a.net ? b : a)),
      worst: results.reduce((a, b) => (b.net < a.net ? b : a)),
    };
  });

  const top = players.reduce((a, b) => (b.best.net > a.best.net ? b : a));
  const bottom = players.reduce((a, b) => (b.worst.net < a.worst.net ? b : a));

  const awards = computeAwards(allGames, year, now).awards;

  return {
    year,
    // From December the year is as good as done, which is when Home starts
    // offering this year's recap.
    wrapped: gameDateKey(now) >= `${year}-12-01`,
    totalPot: nights.reduce((t, n) => t + n.pot, 0),
    totalFood: games.reduce((t, g) => t + g.players.reduce((s, p) => s + (p.food || 0), 0), 0),
    nights,
    biggestPot: nights.reduce((a, b) => (b.pot > a.pot ? b : a)),
    bestNight: top.best.net > 0 ? { ...top.best, player: top.name } : null,
    worstNight: bottom.worst.net < 0 ? { ...bottom.worst, player: bottom.name } : null,
    awards: [...awards].sort((a, b) => STORY_ORDER.indexOf(a.id) - STORY_ORDER.indexOf(b.id)),
    points: pointsYear(pointsNights.filter((n) => pointsNightDate(n).startsWith(`${year}-`))),
    players,
  };
}
