import { pointsNightDate, pointsYear, type PointsNight } from "./points-night";
import { gamesInYear, yearStandings } from "./awards";
import { gameDateKey, ordinal, parseGameDate } from "./format";
import { rankTable } from "./guests";
import type { HistoricalGame } from "./historical-games";
import { formatMoney } from "./money";
import { yearChampions } from "./seasons";
import { isLoss, isWin } from "./win-rule";
import { nameList } from "./winner-words";

// Everything the year's story (/recap/<year>/story) shows, worked out from the games list: one question at a time,
// and only the ones this group's nights can answer. Pure: no I/O. The order of the players comes from awards.ts, so the
// story, the podium picture and the recap page always agree.

export type QuestionId = "pots" | "points" | "turnout" | "food" | "worst" | "streak" | "best" | "wins" | "you" | "second" | "top";

export type StoryQuestion = {
  id: QuestionId;
  ask: string;
  /** What it's called on the last page. */
  label: string;
  /** Whose photo, and whose name in big letters. More than one when they're level. */
  names: string[];
  answer: string;
  line: string;
  /** The night it happened, to open it. */
  night?: string;
  /** A chip for each: filled in, or missed. */
  chips?: boolean[];
  /** Every pot of the year, oldest first. */
  pots?: number[];
};

export type StoryYou = {
  name: string;
  net: number;
  /** "1 Mar" */
  from: string;
  to: string;
  /** The running total after each night they played. */
  running: number[];
  question: StoryQuestion;
};

export type RecapStory = {
  year: number;
  /** False while there are still nights to come. */
  over: boolean;
  nights: number;
  totalPot: number;
  /** Best net first. */
  players: string[];
  /** Years with a night in them, newest first. */
  years: number[];
  questions: StoryQuestion[];
  /** "How did you do?" for everyone who played: whose it is isn't known until the page is open. */
  yours: StoryYou[];
};

/** Past this many level, there's no answer worth giving. */
const MOST_LEVEL = 3;

/** "4 Dec": the year is already on screen. */
export function shortGameDate(date: string): string {
  const d = parseGameDate(date);
  return d ? `${d.day} ${d.monthShort}` : date;
}

const pence = (n: number) => Math.round(n * 100);
const pounds = (n: number) => formatMoney(n, { short: true });
const net = (n: number) => formatMoney(n, { signed: true, short: true });
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Everybody level at the top of a score. */
function topOf<T>(list: readonly T[], score: (t: T) => number): T[] {
  const most = Math.max(...list.map(score));
  return list.filter((t) => score(t) === most);
}

/** Photos by lower-case name, as the story's pictures look them up. */
export const photosOf = (avatarMap: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(avatarMap).map(([name, url]) => [name.toLowerCase(), url]));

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

  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const rows = games.flatMap((g) => g.players.map((p) => ({ game: g, name: standings.find((s) => same(s.name, p.name))?.name ?? p.name, net: p.cashOut - p.buyIn, food: p.food || 0 })));
  const winners = games.map((g) => {
    const table = rankTable(g);
    return table.filter((p) => isWin(p.net) && pence(p.net) === pence(table[0].net)).map((p) => p.name.toLowerCase());
  });
  const people = standings.map((s) => {
    const mine = rows.filter((r) => r.name === s.name);
    let run = 0;
    let streak = 0;
    for (const r of mine) streak = Math.max(streak, (run = isWin(r.net) ? run + 1 : 0));
    return {
      ...s,
      mine,
      streak,
      food: mine.reduce((t, r) => t + pence(r.food), 0),
      up: mine.filter((r) => isWin(r.net)).length,
      won: winners.filter((w) => w.includes(s.name.toLowerCase())).length,
    };
  });

  const over = gameDateKey(now) > `${year}-12-31`;
  const totalPot = games.reduce((t, g) => t + (g.totalPot || 0), 0);
  const questions: StoryQuestion[] = [];
  const add = (q: StoryQuestion | false) => q && q.names.length <= MOST_LEVEL && questions.push(q);
  /** One night that stands out. Level ones on different nights have no one night to open. */
  const oneNight = (found: typeof rows, more: (g: HistoricalGame) => string) => {
    const only = found.every((r) => r.game === found[0].game) ? found[0].game : null;
    return {
      names: [...new Set(found.map((r) => r.name))],
      answer: net(found[0].net),
      line: only ? `${shortGameDate(only.date)}${more(only)}` : `On ${nameList([...new Set(found.map((r) => shortGameDate(r.game.date)))])}.`,
      night: only?.id,
    };
  };

  if (totalPot > 0) {
    const biggest = topOf(games, (g) => pence(g.totalPot || 0))[0];
    add({
      id: "pots",
      ask: "How much went through the pots?",
      label: "The pots",
      names: [],
      answer: pounds(totalPot),
      line: games.length === 1 ? `All on ${shortGameDate(biggest.date)}.` : `Over ${count(games.length, "night")}. The biggest pot was ${pounds(biggest.totalPot)}, on ${shortGameDate(biggest.date)}.`,
      night: biggest.id,
      pots: games.map((g) => g.totalPot || 0),
    });
  }

  const points = pointsYear(pointsNights.filter((n) => pointsNightDate(n).startsWith(`${year}-`)));
  if (points) {
    add({
      id: "points",
      ask: "Who won the most points nights?",
      label: "Points nights",
      names: points.best,
      answer: count(points.wins, "night"),
      line: points.nights === 1 ? "There was only the one." : `Out of ${points.nights}, all for pride.`,
      chips: Array.from({ length: points.nights }, (_, i) => i < points.wins),
    });
  }

  if (games.length > 1) {
    const most = topOf(people, (p) => p.nights.length);
    const n = most[0].nights.length;
    add(n > 1 && {
      id: "turnout",
      ask: "Who hardly missed one?",
      label: "Hardly missed one",
      names: most.map((p) => p.name),
      answer: count(n, "night"),
      line: n === games.length ? "Every single one." : `There were ${games.length}. Nobody turned up more.`,
      chips: most.length === 1 ? games.map((g) => most[0].mine.some((r) => r.game === g)) : games.map((_, i) => i < n),
    });
  }

  const fed = topOf(people, (p) => p.food);
  add(
    fed[0].food > 0 && {
      id: "food",
      ask: "Who ate the most?",
      label: "Ate the most",
      names: fed.map((p) => p.name),
      answer: pounds(fed[0].food / 100),
      line: "On food alone.",
    },
  );

  const worst = topOf(rows, (r) => -pence(r.net));
  add(isLoss(worst[0].net) && { id: "worst", ask: "Who had the worst night?", label: "Worst night", ...oneNight(worst, () => ". Ouch.") });

  const hot = topOf(people, (p) => p.streak);
  add(
    hot[0].streak > 1 && {
      id: "streak",
      ask: "Who had the longest hot streak?",
      label: "Hot streak",
      names: hot.map((p) => p.name),
      answer: `${hot[0].streak} in a row`,
      line: "Finished up every one of those nights.",
      chips: Array<boolean>(hot[0].streak).fill(true),
    },
  );

  const best = topOf(rows, (r) => pence(r.net));
  add(isWin(best[0].net) && { id: "best", ask: "What was the best single night?", label: "Best night", ...oneNight(best, (g) => `, from a ${pounds(g.totalPot)} pot.`) });

  const firsts = topOf(people, (p) => p.won);
  const next = topOf(people.filter((p) => p.won < firsts[0].won), (p) => p.won);
  add(
    games.length > 1 && (firsts[0].won > 1 || (firsts.length === 1 && firsts[0].won > 0)) && {
      id: "wins",
      ask: "Who won the most nights?",
      label: "Most nights won",
      names: firsts.map((p) => p.name),
      answer: count(firsts[0].won, "night"),
      line: `Out of ${games.length}.${next.length === 1 && next[0].won > 0 ? ` ${next[0].name} was next with ${next[0].won}.` : ""}`,
    },
  );

  const tops = topOf(people, (p) => pence(p.net));
  if (isWin(tops[0].net)) {
    const rest = people.filter((p) => !tops.includes(p));
    if (tops.length === 1 && rest.length > 0) {
      const second = topOf(rest, (p) => pence(p.net));
      add({
        id: "second",
        ask: over ? "Who came second?" : "Who is second?",
        label: "Second",
        names: second.map((p) => p.name),
        answer: net(second[0].net),
        line: `${pounds(tops[0].net - second[0].net)} behind first place.`,
      });
    }
    // Champion has its own rule (a night or two isn't enough), so it's only called that when it's the same person.
    const champion = over && tops.length === 1 && yearChampions(allGames, year, now).year.champion;
    const crowned = !!champion && same(champion.player, tops[0].name);
    add({
      id: "top",
      ask: crowned ? "Who is the champion?" : over ? "Who finished on top?" : "Who is out in front?",
      label: crowned ? "Champion" : over ? "On top" : "In front",
      names: tops.map((p) => p.name),
      answer: net(tops[0].net),
      line: tops.length > 1 ? `Level, and ahead of everybody else in ${year}.` : over ? `Won more than anybody else in ${year}.` : `More than anybody else in ${year}, so far.`,
    });
  }

  return {
    year,
    over,
    nights: games.length,
    totalPot,
    players: people.map((p) => p.name),
    years: [...new Set(allGames.map((g) => Number(gameDateKey(g.playedAt ?? g.date).slice(0, 4))))].filter(Boolean).sort((a, b) => b - a),
    questions,
    yours: people.map((p) => {
      let total = 0;
      const place = 1 + people.filter((o) => pence(o.net) > pence(p.net)).length;
      return {
        name: p.name,
        net: p.net,
        from: shortGameDate(p.nights[0].date),
        to: shortGameDate(p.nights.at(-1)!.date),
        running: p.nights.map((n) => (total += n.net)),
        question: {
          id: "you",
          ask: "How did you do?",
          label: "You",
          names: [p.name],
          answer: net(p.net),
          line: `${ordinal(place)} of ${people.length}. You ${p.won ? `won ${count(p.won, "night")} and ` : ""}finished up ${Math.round((p.up / p.nights.length) * 100)}% of the time.`,
        },
      };
    }),
  };
}

/** The questions for whoever's watching, with theirs just before the top two. */
export function questionsFor(story: RecapStory, me: string | undefined): StoryQuestion[] {
  const mine = me && story.yours.find((y) => y.name.toLowerCase() === me.toLowerCase())?.question;
  if (!mine) return story.questions;
  const end = story.questions.findIndex((q) => q.id === "second" || q.id === "top");
  const at = end < 0 ? story.questions.length : end;
  return [...story.questions.slice(0, at), mine, ...story.questions.slice(at)];
}
