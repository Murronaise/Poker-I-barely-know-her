// The Hand Helper's chance to win: deal the cards nobody can see at random,
// thousands of times, and count how often you end up with the best hand.
//
// It all happens on the player's own phone. Nothing is stored or sent.
//
// evaluate5 in poker-hand.ts builds and sorts lists, which is fine for one hand
// but too slow for the couple of million needed here. `scoreFive` is the same
// ranking done with bits, and the tests hold the two together.

import { cardKey, combinations, HandCategory, unseenCards, type Card, type Suit, type Variant } from "./poker-hand";

/** A card as two bit masks: its rank (bit 0 is a two, bit 12 an ace) and its suit. */
type Quick = { rank: number; suit: number };

const SUIT_BIT: Record<Suit, number> = { s: 1, h: 2, d: 4, c: 8 };
const quick = (card: Card): Quick => ({ rank: 1 << (card.rank - 2), suit: SUIT_BIT[card.suit] });

/** A score is the type of hand times this, plus the tie-break, so a better type always wins. */
const TYPE = 2 ** 26;
/** Lifts the ranks that matter most (the pair, the three) above the odd cards. */
const FIRST = 2 ** 13;

const typeOf = (score: number): HandCategory => Math.floor(score / TYPE);

/** Where a straight's top card sits (3 is a five, 12 an ace), or -1. Expects five different ranks. */
function straightTop(ranks: number): number {
  if (ranks === 0b1000000001111) return 3; // ace to five, where the ace is low
  const lowest = ranks & -ranks;
  return ranks === lowest * 31 ? 35 - Math.clz32(lowest) : -1;
}

function scoreFive(a: Quick, b: Quick, c: Quick, d: Quick, e: Quick): number {
  // Which ranks turn up at least once, twice, three and four times.
  let ones = a.rank | b.rank;
  let twos = a.rank & b.rank;
  let threes = twos & c.rank;
  twos |= ones & c.rank;
  ones |= c.rank;
  let fours = threes & d.rank;
  threes |= twos & d.rank;
  twos |= ones & d.rank;
  ones |= d.rank;
  fours |= threes & e.rank;
  threes |= twos & e.rank;
  twos |= ones & e.rank;
  ones |= e.rank;

  if (fours) return 7 * TYPE + fours * FIRST + (ones ^ fours);
  if (threes && threes !== twos) return 6 * TYPE + threes * FIRST + (twos ^ threes);
  if (threes) return 3 * TYPE + threes * FIRST + (ones ^ threes);
  if (twos) return ((twos & (twos - 1)) !== 0 ? 2 : 1) * TYPE + twos * FIRST + (ones ^ twos);
  const top = straightTop(ones);
  if ((a.suit & b.suit & c.suit & d.suit & e.suit) !== 0) return top >= 0 ? 8 * TYPE + top : 5 * TYPE + ones;
  return top >= 0 ? 4 * TYPE + top : ones;
}

const OWN_PAIRS = combinations([0, 1, 2, 3], 2);
const BOARD_THREES: Record<number, number[][]> = {
  3: combinations([0, 1, 2], 3),
  4: combinations([0, 1, 2, 3], 3),
  5: combinations([0, 1, 2, 3, 4], 3),
};
const ANY_FIVE: Record<number, number[][]> = {
  5: combinations([0, 1, 2, 3, 4], 5),
  6: combinations([0, 1, 2, 3, 4, 5], 5),
  7: combinations([0, 1, 2, 3, 4, 5, 6], 5),
};

/** Omaha: exactly two of your own four, and three from the table. Hold'em: any five. */
function scoreBest(variant: Variant, hole: Quick[], board: Quick[]): number {
  let best = -1;
  if (variant === "omaha") {
    for (const [i, j] of OWN_PAIRS) {
      for (const [x, y, z] of BOARD_THREES[board.length]) {
        const score = scoreFive(hole[i], hole[j], board[x], board[y], board[z]);
        if (score > best) best = score;
      }
    }
    return best;
  }
  const all = [...hole, ...board];
  for (const [v, w, x, y, z] of ANY_FIVE[all.length]) {
    const score = scoreFive(all[v], all[w], all[x], all[y], all[z]);
    if (score > best) best = score;
  }
  return best;
}

/** Bigger is better, and equal means a split pot. Needs at least three cards on the table. */
export function scoreHand(variant: Variant, hole: Card[], board: Card[]): number {
  return scoreBest(variant, hole.map(quick), board.map(quick));
}

/** The type of hand a score from scoreHand is. */
export const scoreType = typeOf;

/** As many as one pack can deal four cards each, with your four and the table's five. */
export const MAX_OPPONENTS = 10;

export type HandChance = { category: HandCategory; chance: number };

export type Odds = {
  /** How many deals this is based on. */
  deals: number;
  /** Chance of winning, 0 to 1. A split pot counts as your share of it. */
  win: number;
  /** What at least one opponent may already be ahead with, likeliest first. Empty before the flop. */
  ahead: HandChance[];
  /** Chance that at least one opponent is ahead right now. 0 before the flop. */
  behind: number;
  /** Better types of hand you could finish with, likeliest first. Empty on the river. */
  improve: HandChance[];
};

/**
 * "35%". It comes from thousands of pretend deals, and winning none of them isn't
 * the same as having no chance, so only say 0 or 100 when that's `certain`.
 */
export function chanceText(chance: number, certain = false): string {
  if (!certain && chance < 0.01) return "<1%";
  if (!certain && chance > 0.99) return ">99%";
  return `${Math.round(chance * 100)}%`;
}

export type OddsInput = { variant: Variant; hole: Card[]; board: Card[]; opponents: number };

/** Random numbers that come out in the same order every time for the same seed (mulberry32). */
export function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One number for a set of cards, whatever order they went in. */
function seedFor({ hole, board }: OddsInput): number {
  const text = [hole, board].map((row) => row.map(cardKey).sort().join()).join("/");
  let seed = 0;
  for (const letter of text) seed = (Math.imul(seed, 31) + letter.charCodeAt(0)) | 0;
  return seed;
}

/**
 * Starts a run. Call `deal` as often as you like: each call adds more deals and
 * returns the answer so far, so a slow phone can do a few hundred at a time and
 * stop as soon as the cards change. The same cards always get the same answer:
 * a number that shifted each time you looked would seem broken.
 */
export function startOdds(
  input: OddsInput,
  random: () => number = seeded(seedFor(input)),
): { deal: (count: number) => Odds } {
  const { variant, hole, board, opponents } = input;
  const size = hole.length;
  const mine = hole.map(quick);
  const table = board.map(quick);
  const unseen = unseenCards([hole, board]).map(quick);
  const toCome = 5 - board.length;
  const needed = toCome + opponents * size;
  const now = board.length >= 3 ? scoreBest(variant, mine, table) : null;

  const aheadCount = new Array<number>(9).fill(0);
  const improveCount = new Array<number>(9).fill(0);
  let deals = 0;
  let won = 0;
  let behind = 0;

  const dealOnce = () => {
    // Shuffle only as far as this deal needs. Every card comes out of `unseen`
    // once, so nobody can be dealt a card you can see, or the same one twice.
    for (let i = 0; i < needed; i++) {
      const j = i + Math.floor(random() * (unseen.length - i));
      const card = unseen[i];
      unseen[i] = unseen[j];
      unseen[j] = card;
    }
    const river = toCome > 0 ? [...table, ...unseen.slice(0, toCome)] : table;
    const me = toCome === 0 && now !== null ? now : scoreBest(variant, mine, river);

    let best = -1;
    let sharing = 0;
    let aheadTypes = 0;
    for (let p = 0; p < opponents; p++) {
      const from = toCome + p * size;
      const theirs = unseen.slice(from, from + size);
      const end = scoreBest(variant, theirs, river);
      if (end > best) {
        best = end;
        sharing = 1;
      } else if (end === best) sharing++;
      if (now !== null) {
        const early = toCome === 0 ? end : scoreBest(variant, theirs, table);
        if (early > now) aheadTypes |= 1 << typeOf(early);
      }
    }

    deals++;
    if (me > best) won++;
    else if (me === best) won += 1 / (sharing + 1);
    if (aheadTypes) behind++;
    for (let type = 0; type < 9; type++) if (aheadTypes & (1 << type)) aheadCount[type]++;
    if (toCome > 0 && typeOf(me) > (now === null ? HandCategory.HighCard : typeOf(now))) improveCount[typeOf(me)]++;
  };

  const chances = (counts: number[]): HandChance[] =>
    counts
      .map((n, category) => ({ category: category as HandCategory, chance: n / deals }))
      .filter((c) => c.chance > 0)
      .sort((a, b) => b.chance - a.chance);

  return {
    deal(count) {
      for (let i = 0; i < count; i++) dealOnce();
      return {
        deals,
        win: deals > 0 ? won / deals : 0,
        ahead: chances(aheadCount),
        behind: deals > 0 ? behind / deals : 0,
        improve: chances(improveCount),
      };
    },
  };
}
