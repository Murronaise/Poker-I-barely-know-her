// Badges and the rules for earning them. Pure derivation from a player's own
// nights: no Supabase calls, no schema, no admin tooling. Adding a badge is just
// appending to ACHIEVEMENTS below, with a picture of its own.

import { symbolHere } from "@/lib/groups/settings";
import type { HistoricalGame } from "./historical-games";
import { gameDateKey } from "./format";
import { namesPreview } from "./names";
import type { Neon } from "./neon";
import type { PictureName } from "./pictures";
import { isWin, isLoss } from "./win-rule";

type PlayerSession = {
  id: string;
  /** Display date, surfaced as `unlockedAt`. */
  date: string;
  /** "YYYY-MM-DD" (or "" if unknown) — what sessions are ordered by. */
  dateKey: string;
  buyIn: number;
  cashOut: number;
  food: number;
  /** poker net = cashOut − buyIn. Food settles separately. */
  net: number;
};

export type Achievement = {
  id: string;
  name: string;
  /** How to earn it. */
  description: string;
  picture: PictureName;
  colour: Neon;
};

/** What a rule says about one player. */
type Verdict = {
  unlocked: boolean;
  /** Display date of the night that earned it, e.g. "1 May 2026". */
  unlockedAt: string | null;
  /** 0..1 toward a badge that isn't earned yet. */
  progress: number;
  /** The same in words, "7 of 10 nights". Null when there's nothing to show yet. */
  soFar: string | null;
};

export type EvaluatedAchievement = Achievement &
  Verdict & {
    /** Sortable "YYYY-MM-DD" for `unlockedAt` — sort on this, not the label. */
    unlockedAtKey: string | null;
  };

// Each rule receives the player's chronological session list (oldest first),
// and the year it is now.
type Eval = (sessions: PlayerSession[], thisYear: string) => Verdict;

/** For the two badges that depend on how a player's first ever night went. */
const MISSED = "Missed it";

// Adding up pounds and pence can leave a total a hair under £50 when it's £50 exactly.
const toThePenny = (n: number) => Math.round(n * 100) / 100;

// Always rounded down, so it never says "£50 of £50" for a badge that's 1p short.
const pounds = (n: number) => `${symbolHere()}${Math.floor(n).toLocaleString("en-GB")}`;

const toward = (done: number, target: number, soFar: string) => ({
  progress: Math.min(1, done / target),
  soFar: done >= 1 ? soFar : null,
});
const nightsToward = (done: number, target: number) => toward(done, target, `${done} of ${target} nights`);
const moneyToward = (done: number, target: number) => toward(done, target, `${pounds(done)} of ${pounds(target)}`);

// ---- Rules several badges share ----

/** Play this many nights. */
const nightsPlayed =
  (target: number): Eval =>
  (s) => ({
    unlocked: s.length >= target,
    unlockedAt: s[target - 1]?.date ?? null,
    ...nightsToward(s.length, target),
  });

/** Win (or lose) this many nights in a row. */
const inARow =
  (ok: (net: number) => boolean, target: number): Eval =>
  (s) => {
    let run = 0;
    let best = 0;
    let unlockedAt: string | null = null;
    for (const night of s) {
      run = ok(night.net) ? run + 1 : 0;
      best = Math.max(best, run);
      if (run === target && !unlockedAt) unlockedAt = night.date;
    }
    return {
      unlocked: best >= target,
      unlockedAt,
      ...toward(best, target, `${best} of ${target} in a row`),
    };
  };

/** Reach this many pounds over every night added up. */
const inTotal =
  (amount: (night: PlayerSession) => number, target: number): Eval =>
  (s) => {
    let total = 0;
    let unlockedAt: string | null = null;
    for (const night of s) {
      total = toThePenny(total + amount(night));
      if (total >= target && !unlockedAt) unlockedAt = night.date;
    }
    return { unlocked: total >= target, unlockedAt, ...moneyToward(total, target) };
  };

/** Reach this many pounds on a single night. */
const inOneNight =
  (amount: (night: PlayerSession) => number, target: number): Eval =>
  (s) => {
    const hit = s.find((night) => amount(night) >= target);
    return {
      unlocked: Boolean(hit),
      unlockedAt: hit?.date ?? null,
      ...moneyToward(Math.max(0, ...s.map(amount)), target),
    };
  };

// ---- Rules of their own ----

const evalFirstBlood: Eval = (s) => {
  const won = s.length > 0 && isWin(s[0].net);
  return {
    unlocked: won,
    unlockedAt: won ? s[0].date : null,
    progress: won ? 1 : 0,
    soFar: s.length > 0 ? MISSED : null,
  };
};

/**
 * The first session (at least the `minSessions`-th) at which the player's
 * running lifetime total was above £0, or null if it never was. Badges that
 * use this stay earned: once the total has been up, later bad nights can't
 * take the badge away, and the unlock date is the night that tipped it, not
 * simply the latest game.
 */
function firstSessionInTheBlack(
  sessions: PlayerSession[],
  minSessions: number,
): PlayerSession | null {
  let running = 0;
  for (let i = 0; i < sessions.length; i++) {
    running += sessions[i].net;
    if (i + 1 >= minSessions && isWin(running)) return sessions[i];
  }
  return null;
}

const evalInTheBlack: Eval = (s) => {
  const hit = firstSessionInTheBlack(s, 5);
  if (hit) return { unlocked: true, unlockedAt: hit.date, progress: 1, soFar: null };
  if (s.length < 5) return { unlocked: false, unlockedAt: null, ...nightsToward(s.length, 5) };
  const down = toThePenny(-s.reduce((total, night) => total + night.net, 0));
  return {
    unlocked: false,
    unlockedAt: null,
    progress: 0,
    soFar: `${pounds(Math.max(1, Math.ceil(down)))} to go`,
  };
};

// The same climb, for someone who LOST their first night. A break-even start doesn't count.
const evalLateBloomer: Eval = (s, thisYear) =>
  s.length > 0 && !isLoss(s[0].net)
    ? { unlocked: false, unlockedAt: null, progress: 0, soFar: MISSED }
    : evalInTheBlack(s, thisYear);

const evalDinnersOnMe: Eval = (s) => {
  const hit = s.find((x) => x.food > 0 && x.food > x.buyIn);
  // The night that came closest: the most food for every pound bought in.
  const share = (x: PlayerSession) => x.food / x.buyIn;
  const closest = s
    .filter((x) => x.buyIn > 0)
    .reduce<PlayerSession | null>((best, x) => (best && share(best) >= share(x) ? best : x), null);
  return {
    unlocked: Boolean(hit),
    unlockedAt: hit?.date ?? null,
    progress: hit ? 1 : closest ? Math.min(1, share(closest)) : 0,
    soFar: closest && closest.food >= 1 ? `${pounds(closest.food)} food, ${pounds(closest.buyIn)} poker` : null,
  };
};

const evalSteadyHand: Eval = (s) => {
  const even = s.filter((night) => Math.abs(night.net) <= 1);
  return {
    unlocked: even.length >= 3,
    unlockedAt: even[2]?.date ?? null,
    ...nightsToward(even.length, 3),
  };
};

const evalCleanSweep: Eval = (s, thisYear) => {
  const byYear = new Map<string, PlayerSession[]>();
  for (const sess of s) {
    if (!sess.dateKey) continue;
    const year = sess.dateKey.slice(0, 4);
    const list = byYear.get(year);
    if (list) list.push(sess);
    else byYear.set(year, [sess]);
  }
  // s is oldest-first, so years appear in chronological order here too.
  const years = [...byYear.values()];
  const perfect = (nights: PlayerSession[]) => nights.every((x) => isWin(x.net));
  const swept = years.find((nights) => nights.length >= 3 && perfect(nights));
  if (swept) return { unlocked: true, unlockedAt: swept[swept.length - 1].date, progress: 1, soFar: null };
  // A year that's over can't be swept any more, so only this one's nights count.
  const nights = byYear.get(thisYear) ?? [];
  return { unlocked: false, unlockedAt: null, ...nightsToward(perfect(nights) ? nights.length : 0, 3) };
};

// Ids never change: alerts and celebrations already sent are remembered by them.
// That's why some don't match the name, which can change.
const ACHIEVEMENTS: (Achievement & { evaluate: Eval })[] = [
  {
    id: "first-blood",
    name: "First Blood",
    description: "Win the very first night you play.",
    picture: "duel",
    colour: "yellow",
    evaluate: evalFirstBlood,
  },
  {
    id: "hat-trick",
    name: "Hat Trick",
    description: "Win three nights in a row.",
    picture: "rabbit",
    colour: "orange",
    evaluate: inARow(isWin, 3),
  },
  {
    id: "five-timer",
    name: "High Five",
    description: "Win five nights in a row.",
    picture: "highfive",
    colour: "purple",
    evaluate: inARow(isWin, 5),
  },
  {
    id: "big-spender",
    name: "Big Spender",
    get description() {
      return `Buy in for ${symbolHere()}50 or more in one night.`;
    },
    picture: "bubbly",
    colour: "cyan",
    evaluate: inOneNight((night) => night.buyIn, 50),
  },
  {
    id: "high-roller",
    name: "High Roller",
    get description() {
      return `Buy in for ${symbolHere()}500 in total.`;
    },
    picture: "skate",
    colour: "cyan",
    evaluate: inTotal((night) => night.buyIn, 500),
  },
  {
    id: "iron-stomach",
    name: "Double Figures",
    description: "Play 10 nights.",
    picture: "balloons",
    colour: "blue",
    evaluate: nightsPlayed(10),
  },
  {
    id: "centurion",
    name: "Silver Jubilee",
    description: "Play 25 nights.",
    picture: "cake",
    colour: "cyan",
    evaluate: nightsPlayed(25),
  },
  {
    id: "in-the-black",
    name: "In The Black",
    description: "Be in profit overall after 5 nights or more.",
    picture: "piggy",
    colour: "green",
    evaluate: evalInTheBlack,
  },
  {
    id: "comeback-kid",
    name: "Late Bloomer",
    description: "Lose your first night, then be in profit after 5 or more.",
    picture: "cactus",
    colour: "purple",
    evaluate: evalLateBloomer,
  },
  {
    id: "foodie",
    name: "Foodie",
    get description() {
      return `Eat ${symbolHere()}50 of game\u2011night food in total.`;
    },
    picture: "burger",
    colour: "orange",
    evaluate: inTotal((night) => night.food, 50),
  },
  {
    id: "the-tank",
    name: "The Tank",
    description: "Lose three nights in a row.",
    picture: "fishtank",
    colour: "red",
    evaluate: inARow(isLoss, 3),
  },
  {
    id: "grand-slam",
    name: "Ton Up",
    get description() {
      return `Finish one night ${symbolHere()}100 or more up.`;
    },
    picture: "ton",
    colour: "yellow",
    evaluate: inOneNight((night) => night.net, 100),
  },
  {
    id: "bad-beat",
    name: "Bad Beat",
    get description() {
      return `Finish one night ${symbolHere()}50 or more down.`;
    },
    picture: "beetroot",
    colour: "red",
    evaluate: inOneNight((night) => -night.net, 50),
  },
  {
    id: "death-march",
    name: "Long Walk Home",
    description: "Lose five nights in a row.",
    picture: "boots",
    colour: "purple",
    evaluate: inARow(isLoss, 5),
  },
  {
    id: "the-regular",
    name: "The Regular",
    description: "Play 50 nights.",
    picture: "pint",
    colour: "yellow",
    evaluate: nightsPlayed(50),
  },
  {
    id: "dinners-on-me",
    name: "Dinner's On Me",
    description: "Spend more on food than on poker in one night.",
    picture: "shirt",
    colour: "yellow",
    evaluate: evalDinnersOnMe,
  },
  {
    id: "steady-hand",
    name: "Steady Hand",
    get description() {
      return `Finish within ${symbolHere()}1 of even, three times.`;
    },
    picture: "scales",
    colour: "cyan",
    evaluate: evalSteadyHand,
  },
  {
    id: "the-whale",
    name: "The Whale",
    get description() {
      return `Buy in for ${symbolHere()}1,000 in total.`;
    },
    picture: "whale",
    colour: "blue",
    evaluate: inTotal((night) => night.buyIn, 1000),
  },
  {
    id: "marathon-man",
    name: "Centurion",
    description: "Play 100 nights.",
    picture: "centurion",
    colour: "orange",
    evaluate: nightsPlayed(100),
  },
  {
    id: "clean-sweep",
    name: "Clean Sweep",
    description: "Win three or more nights in a year, and never slip up.",
    picture: "broom",
    colour: "green",
    evaluate: evalCleanSweep,
  },
  {
    id: "the-philanthropist",
    name: "Frequent Fryer",
    get description() {
      return `Eat ${symbolHere()}200 of game\u2011night food in total.`;
    },
    picture: "fryer",
    colour: "purple",
    evaluate: inTotal((night) => night.food, 200),
  },
];

/**
 * Build the chronological sessions list for a player (oldest first) and
 * run every rule against it. Returns the full set so the UI can render
 * locked badges too. `now` only matters to how close a badge is, never to
 * whether it's been earned.
 */
export function evaluatePlayerAchievements(
  playerName: string,
  games: HistoricalGame[],
  now: Date = new Date(),
): EvaluatedAchievement[] {
  const lower = playerName.toLowerCase();
  const sessions: PlayerSession[] = [];
  // games is most-recent-first; reverse so the rules see oldest first.
  for (const g of [...games].reverse()) {
    const me = g.players.find((p) => p.name.toLowerCase() === lower);
    if (!me) continue;
    sessions.push({
      id: g.id,
      date: g.date,
      dateKey: gameDateKey(g.playedAt ?? g.date),
      buyIn: me.buyIn,
      cashOut: me.cashOut,
      food: me.food,
      net: toThePenny(me.cashOut - me.buyIn),
    });
  }
  // Don't trust the caller's order for streak rules: sort oldest first by
  // real date (stable, so same-day sessions keep their incoming order).
  sessions.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const keyByDate = new Map(sessions.map((s) => [s.date, s.dateKey]));
  const thisYear = String(now.getFullYear());

  return ACHIEVEMENTS.map(({ evaluate, ...meta }) => {
    const result = evaluate(sessions, thisYear);
    const unlockedAtKey = result.unlockedAt ? keyByDate.get(result.unlockedAt) || null : null;
    return { ...meta, ...result, unlockedAtKey };
  });
}

export type NewlyEarned = {
  /** Player name as written in the latest game. */
  player: string;
  achievement: Achievement;
};

/** Ids of the achievements `playerName` has earned across `games`. */
export function earnedAchievementIds(
  playerName: string,
  games: HistoricalGame[],
): Set<string> {
  return new Set(
    evaluatePlayerAchievements(playerName, games)
      .filter((a) => a.unlocked)
      .map((a) => a.id),
  );
}

/** The order they stand in: earned ones first, newest first, then the closest to being earned. */
export function cabinetOrder(badges: EvaluatedAchievement[]): EvaluatedAchievement[] {
  const place = (b: EvaluatedAchievement) => (b.unlocked ? 0 : b.soFar === MISSED ? 2 : 1);
  return [...badges].sort(
    (a, b) =>
      place(a) - place(b) ||
      (b.unlockedAtKey ?? "").localeCompare(a.unlockedAtKey ?? "") ||
      b.progress - a.progress,
  );
}

/** Everyone who has earned a badge, first to earn it first. `games` is most-recent-first. */
export function achievementHolders(id: string, games: HistoricalGame[]): string[] {
  const names = new Map<string, string>();
  for (const { name } of games.flatMap((g) => g.players)) {
    if (!names.has(name.toLowerCase())) names.set(name.toLowerCase(), name);
  }
  return [...names.values()]
    .flatMap((name) => {
      const badge = evaluatePlayerAchievements(name, games).find((a) => a.id === id);
      return badge?.unlocked ? [{ name, key: badge.unlockedAtKey ?? "" }] : [];
    })
    .sort((a, b) => a.key.localeCompare(b.key) || a.name.localeCompare(b.name))
    .map((x) => x.name);
}

/** "Toby has it too", or "Connor, Harry and 4 others have it too". `earned`: does the player whose page it is? */
export function whoElseHasIt(others: string[], earned: boolean): string {
  if (others.length === 0) return earned ? "Nobody else has it yet" : "Nobody has it yet";
  const names = namesPreview(others, others.length > 3 ? 2 : 3);
  return `${names} ${others.length === 1 ? "has" : "have"} it${earned ? " too" : ""}`;
}

/**
 * Achievements unlocked by the game(s) present in `gamesAfter` but not in
 * `gamesBefore` (matched by id) — i.e. "what did the latest game earn".
 * Only players who played in those new games can unlock anything. Both lists
 * use the same most-recent-first convention as evaluatePlayerAchievements.
 */
export function newlyEarned(
  gamesBefore: HistoricalGame[],
  gamesAfter: HistoricalGame[],
): NewlyEarned[] {
  const beforeIds = new Set(gamesBefore.map((g) => g.id));
  const added = gamesAfter.filter((g) => !beforeIds.has(g.id));
  const players = new Map<string, string>();
  for (const g of added) {
    for (const p of g.players) {
      if (!players.has(p.name.toLowerCase())) players.set(p.name.toLowerCase(), p.name);
    }
  }
  const out: NewlyEarned[] = [];
  for (const name of players.values()) {
    const had = earnedAchievementIds(name, gamesBefore);
    for (const a of evaluatePlayerAchievements(name, gamesAfter)) {
      if (!a.unlocked || had.has(a.id)) continue;
      const { id, name: title, description, picture, colour } = a;
      out.push({ player: name, achievement: { id, name: title, description, picture, colour } });
    }
  }
  return out;
}
