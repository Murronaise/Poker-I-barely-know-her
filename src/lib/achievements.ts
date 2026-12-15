// Achievement definitions + evaluator. Pure derivation from a player's
// session history — no Supabase calls, no schema, no admin tooling. Adding
// a new badge is just appending to ACHIEVEMENTS below.
//
// Every rule returns either { unlocked: true, unlockedAt: "<game.date>" } or
// { unlocked: false } plus a `progress` 0..1 number for "you're 60% there"
// hints on locked badges.

import { historicalGames, type HistoricalGame } from "./historical-games";
import { gameDateKey } from "./format";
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
  description: string;
  /** lucide-react icon name as a string key; we resolve at render time. */
  iconKey:
    | "Trophy" | "Swords" | "Flame" | "Coins" | "Wallet" | "Timer"
    | "Skull" | "Pizza" | "TrendingUp" | "TrendingDown" | "Star"
    | "Award" | "Sparkles" | "Crown" | "Zap" | "Target" | "Medal";
  /** Tailwind colour token for the badge body (text + bg accent). */
  theme: "green" | "cyan" | "yellow" | "orange" | "red" | "purple" | "blue";
};

export type EvaluatedAchievement = Achievement & {
  unlocked: boolean;
  /** Display date of the unlocking session, e.g. "1 May 2026". */
  unlockedAt: string | null;
  /** Sortable "YYYY-MM-DD" for `unlockedAt` — sort on this, not the label. */
  unlockedAtKey: string | null;
  /** 0..1 fraction toward unlock, for locked-badge hints. */
  progress: number;
};

// Each rule receives the player's chronological session list (oldest first)
// and returns { unlocked, unlockedAt, progress }.
type Eval = (
  sessions: PlayerSession[],
) => { unlocked: boolean; unlockedAt: string | null; progress: number };

const evalFirstBlood: Eval = (s) => {
  if (s.length === 0) return { unlocked: false, unlockedAt: null, progress: 0 };
  const first = s[0];
  return isWin(first.net)
    ? { unlocked: true, unlockedAt: first.date, progress: 1 }
    : { unlocked: false, unlockedAt: null, progress: 0 };
};

function runStreak(sessions: PlayerSession[], length: number): { unlocked: boolean; unlockedAt: string | null; progress: number } {
  let run = 0;
  let best = 0;
  let unlockedAt: string | null = null;
  for (const sess of sessions) {
    if (isWin(sess.net)) {
      run += 1;
      if (run > best) best = run;
      if (run === length && !unlockedAt) unlockedAt = sess.date;
    } else {
      run = 0;
    }
  }
  return {
    unlocked: best >= length,
    unlockedAt,
    progress: Math.min(1, best / length),
  };
}

const evalHatTrick: Eval = (s) => runStreak(s, 3);
const evalFiveTimer: Eval = (s) => runStreak(s, 5);

const evalBigSpender: Eval = (s) => {
  const hit = s.find((x) => x.buyIn >= 50);
  return {
    unlocked: Boolean(hit),
    unlockedAt: hit?.date ?? null,
    progress: Math.min(1, (Math.max(0, ...s.map((x) => x.buyIn)) || 0) / 50),
  };
};

const evalHighRoller: Eval = (s) => {
  let running = 0;
  let hitAt: string | null = null;
  for (const sess of s) {
    running += sess.buyIn;
    if (running >= 500 && !hitAt) hitAt = sess.date;
  }
  return {
    unlocked: running >= 500,
    unlockedAt: hitAt,
    progress: Math.min(1, running / 500),
  };
};

const evalIronStomach: Eval = (s) => ({
  unlocked: s.length >= 10,
  unlockedAt: s[9]?.date ?? null,
  progress: Math.min(1, s.length / 10),
});

const evalCenturion: Eval = (s) => ({
  unlocked: s.length >= 25,
  unlockedAt: s[24]?.date ?? null,
  progress: Math.min(1, s.length / 25),
});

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
  if (hit) return { unlocked: true, unlockedAt: hit.date, progress: 1 };
  return { unlocked: false, unlockedAt: null, progress: s.length < 5 ? s.length / 5 : 0 };
};

const evalComebackKid: Eval = (s) => {
  if (s.length < 5) {
    return { unlocked: false, unlockedAt: null, progress: Math.min(1, s.length / 5) };
  }
  // Must have LOST the first session; a break-even start doesn't count.
  if (!isLoss(s[0].net)) return { unlocked: false, unlockedAt: null, progress: 0 };
  const hit = firstSessionInTheBlack(s, 5);
  return hit
    ? { unlocked: true, unlockedAt: hit.date, progress: 1 }
    : { unlocked: false, unlockedAt: null, progress: 0 };
};

const evalFoodie: Eval = (s) => {
  let running = 0;
  let hitAt: string | null = null;
  for (const sess of s) {
    running += sess.food;
    if (running >= 50 && !hitAt) hitAt = sess.date;
  }
  return {
    unlocked: running >= 50,
    unlockedAt: hitAt,
    progress: Math.min(1, running / 50),
  };
};

function loseStreak(sessions: PlayerSession[], length: number): { unlocked: boolean; unlockedAt: string | null; progress: number } {
  let run = 0;
  let best = 0;
  let unlockedAt: string | null = null;
  for (const sess of sessions) {
    if (isLoss(sess.net)) {
      run += 1;
      if (run > best) best = run;
      if (run === length && !unlockedAt) unlockedAt = sess.date;
    } else {
      run = 0;
    }
  }
  return {
    unlocked: best >= length,
    unlockedAt,
    progress: Math.min(1, best / length),
  };
}

const evalTank: Eval = (s) => loseStreak(s, 3);

const evalGrandSlam: Eval = (s) => {
  const hit = s.find((x) => x.net >= 100);
  return {
    unlocked: Boolean(hit),
    unlockedAt: hit?.date ?? null,
    progress: Math.min(1, (Math.max(0, ...s.map((x) => x.net)) || 0) / 100),
  };
};

const evalBadBeat: Eval = (s) => {
  const hit = s.find((x) => x.net <= -50);
  const worst = Math.min(0, ...s.map((x) => x.net));
  return {
    unlocked: Boolean(hit),
    unlockedAt: hit?.date ?? null,
    progress: Math.min(1, worst / -50),
  };
};

const evalDeathMarch: Eval = (s) => loseStreak(s, 5);

const evalTheRegular: Eval = (s) => ({
  unlocked: s.length >= 50,
  unlockedAt: s[49]?.date ?? null,
  progress: Math.min(1, s.length / 50),
});

const evalDinnersOnMe: Eval = (s) => {
  const hit = s.find((x) => x.food > 0 && x.food > x.buyIn);
  const ratios = s.filter((x) => x.buyIn > 0).map((x) => x.food / x.buyIn);
  const bestRatio = ratios.length ? Math.max(...ratios) : 0;
  return {
    unlocked: Boolean(hit),
    unlockedAt: hit?.date ?? null,
    progress: hit ? 1 : Math.min(1, bestRatio),
  };
};

const evalSteadyHand: Eval = (s) => {
  let count = 0;
  let unlockedAt: string | null = null;
  for (const sess of s) {
    if (Math.abs(sess.net) <= 1) {
      count += 1;
      if (count === 3 && !unlockedAt) unlockedAt = sess.date;
    }
  }
  return {
    unlocked: count >= 3,
    unlockedAt,
    progress: Math.min(1, count / 3),
  };
};

const evalTheWhale: Eval = (s) => {
  let running = 0;
  let hitAt: string | null = null;
  for (const sess of s) {
    running += sess.buyIn;
    if (running >= 1000 && !hitAt) hitAt = sess.date;
  }
  return {
    unlocked: running >= 1000,
    unlockedAt: hitAt,
    progress: Math.min(1, running / 1000),
  };
};

const evalMarathonMan: Eval = (s) => ({
  unlocked: s.length >= 100,
  unlockedAt: s[99]?.date ?? null,
  progress: Math.min(1, s.length / 100),
});

const evalCleanSweep: Eval = (s) => {
  const byYear = new Map<string, PlayerSession[]>();
  for (const sess of s) {
    if (!sess.dateKey) continue;
    const year = sess.dateKey.slice(0, 4);
    const list = byYear.get(year);
    if (list) list.push(sess);
    else byYear.set(year, [sess]);
  }
  // s is oldest-first, so years appear in chronological order here too.
  let unlockedAt: string | null = null;
  let bestRatio = 0;
  for (const yearSessions of byYear.values()) {
    const wins = yearSessions.filter((x) => isWin(x.net)).length;
    const ratio = wins / yearSessions.length;
    if (ratio > bestRatio) bestRatio = ratio;
    if (!unlockedAt && yearSessions.length >= 3 && wins === yearSessions.length) {
      unlockedAt = yearSessions[yearSessions.length - 1].date;
    }
  }
  return {
    unlocked: unlockedAt !== null,
    unlockedAt,
    progress: Math.min(1, bestRatio),
  };
};

const evalThePhilanthropist: Eval = (s) => {
  let running = 0;
  let hitAt: string | null = null;
  for (const sess of s) {
    running += sess.food;
    if (running >= 200 && !hitAt) hitAt = sess.date;
  }
  return {
    unlocked: running >= 200,
    unlockedAt: hitAt,
    progress: Math.min(1, running / 200),
  };
};

const ACHIEVEMENTS: (Achievement & { evaluate: Eval })[] = [
  {
    id: "first-blood",
    name: "First Blood",
    description: "Win your first ever session.",
    iconKey: "Trophy",
    theme: "yellow",
    evaluate: evalFirstBlood,
  },
  {
    id: "hat-trick",
    name: "Hat Trick",
    description: "Win three sessions in a row.",
    iconKey: "Flame",
    theme: "orange",
    evaluate: evalHatTrick,
  },
  {
    id: "five-timer",
    name: "Five-Timer",
    description: "Win five sessions in a row.",
    iconKey: "Sparkles",
    theme: "purple",
    evaluate: evalFiveTimer,
  },
  {
    id: "big-spender",
    name: "Big Spender",
    description: "Buy in for £50 or more in a single session.",
    iconKey: "Coins",
    theme: "cyan",
    evaluate: evalBigSpender,
  },
  {
    id: "high-roller",
    name: "High Roller",
    description: "Push £500 of buy-ins across the table over your career.",
    iconKey: "Wallet",
    theme: "cyan",
    evaluate: evalHighRoller,
  },
  {
    id: "iron-stomach",
    name: "Iron Stomach",
    description: "Play 10 tracked sessions.",
    iconKey: "Timer",
    theme: "blue",
    evaluate: evalIronStomach,
  },
  {
    id: "centurion",
    name: "Centurion",
    description: "Play 25 tracked sessions.",
    iconKey: "Crown",
    theme: "yellow",
    evaluate: evalCenturion,
  },
  {
    id: "in-the-black",
    name: "In The Black",
    description: "Get your lifetime total above £0 after 5+ sessions. Once earned, it stays.",
    iconKey: "TrendingUp",
    theme: "green",
    evaluate: evalInTheBlack,
  },
  {
    id: "comeback-kid",
    name: "Comeback Kid",
    description: "Lose your first session, then get your lifetime total above £0 after 5+ sessions.",
    iconKey: "Award",
    theme: "purple",
    evaluate: evalComebackKid,
  },
  {
    id: "foodie",
    name: "Foodie",
    description: "Eat £50 worth of game-night food over your career.",
    iconKey: "Pizza",
    theme: "orange",
    evaluate: evalFoodie,
  },
  {
    id: "the-tank",
    name: "The Tank",
    description: "Lose three sessions in a row.",
    iconKey: "Skull",
    theme: "red",
    evaluate: evalTank,
  },
  {
    id: "grand-slam",
    name: "Grand Slam",
    description: "Net £100 or more in a single session.",
    iconKey: "Zap",
    theme: "yellow",
    evaluate: evalGrandSlam,
  },
  {
    id: "bad-beat",
    name: "Bad Beat",
    description: "Net £50 or worse in a single session.",
    iconKey: "TrendingDown",
    theme: "red",
    evaluate: evalBadBeat,
  },
  {
    id: "death-march",
    name: "Death March",
    description: "Lose five sessions in a row.",
    iconKey: "Skull",
    theme: "purple",
    evaluate: evalDeathMarch,
  },
  {
    id: "the-regular",
    name: "The Regular",
    description: "Play 50 tracked sessions.",
    iconKey: "Swords",
    theme: "blue",
    evaluate: evalTheRegular,
  },
  {
    id: "dinners-on-me",
    name: "Dinner's On Me",
    description: "Spend more on food than you bought in for, in a single session.",
    iconKey: "Pizza",
    theme: "yellow",
    evaluate: evalDinnersOnMe,
  },
  {
    id: "steady-hand",
    name: "Steady Hand",
    description: "Finish within £1 of break-even in three separate sessions.",
    iconKey: "Target",
    theme: "cyan",
    evaluate: evalSteadyHand,
  },
  {
    id: "the-whale",
    name: "The Whale",
    description: "Push £1,000 of buy-ins across the table over your career.",
    iconKey: "Wallet",
    theme: "blue",
    evaluate: evalTheWhale,
  },
  {
    id: "marathon-man",
    name: "Marathon Man",
    description: "Play 100 tracked sessions.",
    iconKey: "Crown",
    theme: "orange",
    evaluate: evalMarathonMan,
  },
  {
    id: "clean-sweep",
    name: "Clean Sweep",
    description: "Win every session you played in a calendar year (3+ sessions).",
    iconKey: "Medal",
    theme: "green",
    evaluate: evalCleanSweep,
  },
  {
    id: "the-philanthropist",
    name: "The Philanthropist",
    description: "Spend £200 on game-night food over your career.",
    iconKey: "Star",
    theme: "purple",
    evaluate: evalThePhilanthropist,
  },
];

/**
 * Build the chronological sessions list for a player (oldest first) and
 * run every rule against it. Returns the full set so the UI can render
 * locked badges too.
 */
export function evaluatePlayerAchievements(
  playerName: string,
  games: HistoricalGame[] = historicalGames,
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
      net: me.cashOut - me.buyIn,
    });
  }
  // Don't trust the caller's order for streak rules: sort oldest first by
  // real date (stable, so same-day sessions keep their incoming order).
  sessions.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const keyByDate = new Map(sessions.map((s) => [s.date, s.dateKey]));

  return ACHIEVEMENTS.map(({ evaluate, ...meta }) => {
    const result = evaluate(sessions);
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
      const { id, name: title, description, iconKey, theme } = a;
      out.push({ player: name, achievement: { id, name: title, description, iconKey, theme } });
    }
  }
  return out;
}
