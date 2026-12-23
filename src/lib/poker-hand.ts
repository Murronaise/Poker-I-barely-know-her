// Standalone, client-side poker hand evaluator for the live-game hand helper
// (HH1). No Supabase, no network — pure functions over plain Card values so
// this is easy to unit-test in isolation from any UI.
//
// The one rule that's easy to get wrong: Omaha requires EXACTLY 2 of the
// player's 4 hole cards plus EXACTLY 3 of the board's cards. It is NOT
// "best 5 of however many cards you have" the way Hold'em is — see
// `bestOmahaHand` and the Omaha-specific tests in poker-hand.test.ts.

export type Suit = "s" | "h" | "d" | "c";

/** 2–14, where 14 is Ace (and also doubles as the low end of a wheel straight). */
export type Rank = number;

export interface Card {
  rank: Rank;
  suit: Suit;
}

export const SUITS: Suit[] = ["s", "h", "d", "c"];

const RANK_CHARS: Record<number, string> = {
  11: "J",
  12: "Q",
  13: "K",
  14: "A",
};

export function rankLabel(rank: Rank): string {
  return RANK_CHARS[rank] ?? String(rank);
}

const SUIT_SYMBOLS: Record<Suit, string> = { s: "♠", h: "♥", d: "♦", c: "♣" };
export function suitSymbol(suit: Suit): string {
  return SUIT_SYMBOLS[suit];
}

export function cardKey(card: Card): string {
  return `${card.rank}${card.suit}`;
}

export function fullDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (let rank = 2; rank <= 14; rank++) deck.push({ rank, suit });
  }
  return deck;
}

/** Cards from `deck` not present (by rank+suit) in any of `used`. */
export function unseenCards(used: Card[][]): Card[] {
  const seen = new Set(used.flat().map(cardKey));
  return fullDeck().filter((c) => !seen.has(cardKey(c)));
}

export enum HandCategory {
  HighCard = 0,
  Pair = 1,
  TwoPair = 2,
  ThreeOfAKind = 3,
  Straight = 4,
  Flush = 5,
  FullHouse = 6,
  FourOfAKind = 7,
  StraightFlush = 8,
}

const CATEGORY_NAMES: Record<HandCategory, string> = {
  [HandCategory.HighCard]: "High Card",
  [HandCategory.Pair]: "Pair",
  [HandCategory.TwoPair]: "Two Pair",
  [HandCategory.ThreeOfAKind]: "Three of a Kind",
  [HandCategory.Straight]: "Straight",
  [HandCategory.Flush]: "Flush",
  [HandCategory.FullHouse]: "Full House",
  [HandCategory.FourOfAKind]: "Four of a Kind",
  [HandCategory.StraightFlush]: "Straight Flush",
};

export function categoryName(category: HandCategory): string {
  return CATEGORY_NAMES[category];
}

export interface HandValue {
  category: HandCategory;
  /** Descending significance; only ever compared between values of the same category. */
  tiebreak: number[];
  cards: Card[];
}

/** -1 if a < b, 0 if equal, 1 if a > b. */
export function compareHandValues(a: HandValue, b: HandValue): number {
  if (a.category !== b.category) return a.category < b.category ? -1 : 1;
  const len = Math.max(a.tiebreak.length, b.tiebreak.length);
  for (let i = 0; i < len; i++) {
    const av = a.tiebreak[i] ?? 0;
    const bv = b.tiebreak[i] ?? 0;
    if (av !== bv) return av < bv ? -1 : 1;
  }
  return 0;
}

function straightHighCard(distinctRanksDesc: number[]): number | null {
  if (distinctRanksDesc.length !== 5) return null;
  // Wheel: A-2-3-4-5, where the Ace plays low and the straight's high card is 5.
  if (
    distinctRanksDesc[0] === 14 &&
    distinctRanksDesc[1] === 5 &&
    distinctRanksDesc[2] === 4 &&
    distinctRanksDesc[3] === 3 &&
    distinctRanksDesc[4] === 2
  ) {
    return 5; // wheel: 5-high straight
  }
  if (distinctRanksDesc[0] - distinctRanksDesc[4] === 4) {
    return distinctRanksDesc[0];
  }
  return null;
}

/** Evaluate exactly 5 cards into a comparable HandValue. */
export function evaluate5(cards: Card[]): HandValue {
  if (cards.length !== 5) {
    throw new Error(`evaluate5 requires exactly 5 cards, got ${cards.length}`);
  }
  const isFlush = cards.every((c) => c.suit === cards[0].suit);
  const ranksDesc = [...cards.map((c) => c.rank)].sort((a, b) => b - a);
  const distinctDesc = [...new Set(ranksDesc)].sort((a, b) => b - a);
  const straightHigh = straightHighCard(distinctDesc);

  const counts = new Map<number, number>();
  for (const r of ranksDesc) counts.set(r, (counts.get(r) ?? 0) + 1);
  // Groups sorted by count desc, then rank desc — e.g. quads before the kicker,
  // trips before a higher pair that didn't make the full house, etc.
  const groups = [...counts.entries()]
    .map(([rank, count]) => ({ rank, count }))
    .sort((a, b) => (b.count !== a.count ? b.count - a.count : b.rank - a.rank));

  if (isFlush && straightHigh) {
    return { category: HandCategory.StraightFlush, tiebreak: [straightHigh], cards };
  }
  if (groups[0].count === 4) {
    const kicker = groups[1].rank;
    return { category: HandCategory.FourOfAKind, tiebreak: [groups[0].rank, kicker], cards };
  }
  if (groups[0].count === 3 && groups[1]?.count === 2) {
    return { category: HandCategory.FullHouse, tiebreak: [groups[0].rank, groups[1].rank], cards };
  }
  if (isFlush) {
    return { category: HandCategory.Flush, tiebreak: ranksDesc, cards };
  }
  if (straightHigh) {
    return { category: HandCategory.Straight, tiebreak: [straightHigh], cards };
  }
  if (groups[0].count === 3) {
    const kickers = groups.slice(1).map((g) => g.rank);
    return { category: HandCategory.ThreeOfAKind, tiebreak: [groups[0].rank, ...kickers], cards };
  }
  if (groups[0].count === 2 && groups[1]?.count === 2) {
    const [hi, lo] = [groups[0].rank, groups[1].rank].sort((a, b) => b - a);
    const kicker = groups[2].rank;
    return { category: HandCategory.TwoPair, tiebreak: [hi, lo, kicker], cards };
  }
  if (groups[0].count === 2) {
    const kickers = groups.slice(1).map((g) => g.rank);
    return { category: HandCategory.Pair, tiebreak: [groups[0].rank, ...kickers], cards };
  }
  return { category: HandCategory.HighCard, tiebreak: ranksDesc, cards };
}

/** All k-combinations of `items`, order-preserving. */
export function combinations<T>(items: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (items.length < k) return [];
  const [first, ...rest] = items;
  const withFirst = combinations(rest, k - 1).map((c) => [first, ...c]);
  const withoutFirst = combinations(rest, k);
  return [...withFirst, ...withoutFirst];
}

function bestOfCombos(fiveCardCombos: Card[][]): HandValue {
  if (fiveCardCombos.length === 0) {
    throw new Error("no 5-card combinations to evaluate");
  }
  let best = evaluate5(fiveCardCombos[0]);
  for (let i = 1; i < fiveCardCombos.length; i++) {
    const v = evaluate5(fiveCardCombos[i]);
    if (compareHandValues(v, best) > 0) best = v;
  }
  return best;
}

/**
 * Hold'em (and any "best 5 of N" game): best 5-card hand from any combination
 * of hole + board cards. Needs at least 5 cards total (so at least a 3-card
 * board) to produce a result.
 */
export function bestHoldemHand(holeCards: Card[], board: Card[]): HandValue {
  const all = [...holeCards, ...board];
  if (all.length < 5) {
    throw new Error(`need at least 5 cards to evaluate a hand, got ${all.length}`);
  }
  return bestOfCombos(combinations(all, 5));
}

/**
 * Omaha: best 5-card hand using EXACTLY 2 of the (usually 4) hole cards and
 * EXACTLY 3 of the board cards — never more or fewer of either. This is the
 * rule that's different from Hold'em, and the most common Omaha-evaluator
 * bug is skipping it and reusing `bestHoldemHand`'s "best 5 of everything"
 * logic instead.
 */
export function bestOmahaHand(holeCards: Card[], board: Card[]): HandValue {
  if (board.length < 3) {
    throw new Error(`need at least 3 board cards to evaluate an Omaha hand, got ${board.length}`);
  }
  const holePairs = combinations(holeCards, 2);
  const boardTriples = combinations(board, 3);
  const fiveCardCombos: Card[][] = [];
  for (const pair of holePairs) {
    for (const triple of boardTriples) {
      fiveCardCombos.push([...pair, ...triple]);
    }
  }
  return bestOfCombos(fiveCardCombos);
}

export type Variant = "holdem" | "omaha";

export function bestHand(variant: Variant, holeCards: Card[], board: Card[]): HandValue {
  return variant === "omaha" ? bestOmahaHand(holeCards, board) : bestHoldemHand(holeCards, board);
}

/** "Fives" / "Kings" / "Sixes" (the one irregular plural) — shared by describeHand and the threat descriptions below. */
export function pluralRank(rank: Rank): string {
  const label = rankLabel(rank);
  return label === "6" ? "Sixes" : `${label}s`;
}

const RANK_WORDS = [
  "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "jack", "queen", "king", "ace",
];

/** "king", "seven" */
export function rankWord(rank: Rank): string {
  return RANK_WORDS[rank - 2];
}

/** "Straight, king high" / "Two pair, queens and fives": how you'd say it at the table. */
export function describeHand(value: HandValue): string {
  const [first, second] = value.tiebreak;
  const one = rankWord(first);
  const many = (rank: Rank) => (rank === 6 ? "sixes" : `${rankWord(rank)}s`);
  switch (value.category) {
    case HandCategory.StraightFlush:
      return first === 14 ? "Royal flush" : `Straight flush, ${one} high`;
    case HandCategory.FourOfAKind:
      return `Four ${many(first)}`;
    case HandCategory.FullHouse:
      return `Full house, ${many(first)} over ${many(second)}`;
    case HandCategory.Flush:
      return `Flush, ${one} high`;
    case HandCategory.Straight:
      return `Straight, ${one} high`;
    case HandCategory.ThreeOfAKind:
      return `Three ${many(first)}`;
    case HandCategory.TwoPair:
      return `Two pair, ${many(first)} and ${many(second)}`;
    case HandCategory.Pair:
      return `Pair of ${many(first)}`;
    default:
      return `${one[0].toUpperCase()}${one.slice(1)} high`;
  }
}

/**
 * The five cards, split into the ones that make the hand and the ones that only
 * fill it up to five: a pair has three of those, a straight has none. Singles run
 * from low to high, so a straight reads in order and ace-to-five starts with its ace.
 * Cards of the same rank stay as they came: your own before the table's.
 */
export function handParts(value: HandValue): { made: Card[]; spare: Card[] } {
  const aceIsLow =
    (value.category === HandCategory.Straight || value.category === HandCategory.StraightFlush) &&
    value.tiebreak[0] === 5;
  const height = (c: Card) => (aceIsLow && c.rank === 14 ? 1 : c.rank);
  const upwards = [...value.cards].sort((a, b) => height(a) - height(b));
  switch (value.category) {
    case HandCategory.Straight:
    case HandCategory.Flush:
    case HandCategory.StraightFlush:
      return { made: upwards, spare: [] };
    case HandCategory.HighCard:
      return { made: upwards.slice(4), spare: upwards.slice(0, 4) };
    default: {
      const howMany = (c: Card) => value.cards.filter((x) => x.rank === c.rank).length;
      return {
        // The three before the pair, and the bigger pair before the smaller.
        made: upwards.filter((c) => howMany(c) > 1).sort((a, b) => howMany(b) - howMany(a) || b.rank - a.rank),
        spare: upwards.filter((c) => howMany(c) === 1),
      };
    }
  }
}

/** The five cards as you'd lay them out: what makes the hand first, then the rest. */
export function layOut(value: HandValue): Card[] {
  const { made, spare } = handParts(value);
  return [...made, ...spare];
}

export interface OmahaTrap {
  /** The hand it looks like you have, but don't. */
  category: HandCategory;
  /** How many of your own cards that hand would use: anything but the two Omaha insists on. */
  ownCards: number;
}

/**
 * The classic Omaha mistake: four hearts on the table and one in your hand looks
 * like a flush, but a hand must use exactly two of your own cards. Null unless the
 * best five of ALL the cards is a better type of hand than the one you really have.
 */
export function omahaTrap(holeCards: Card[], board: Card[]): OmahaTrap | null {
  if (holeCards.length < 4 || board.length < 3) return null;
  const looksLike = bestHoldemHand(holeCards, board);
  if (looksLike.category <= bestOmahaHand(holeCards, board).category) return null;
  const own = new Set(holeCards.map(cardKey));
  return {
    category: looksLike.category,
    ownCards: looksLike.cards.filter((c) => own.has(cardKey(c))).length,
  };
}

export interface DrawOuts {
  category: HandCategory;
  label: string;
  outs: number;
  cards: Card[];
}

export interface OutsResult {
  current: HandValue;
  draws: DrawOuts[];
}

/**
 * For each unseen card, simulate it landing on the board and re-check whether
 * the best hand improves (reaches a higher category). Only meaningful with a
 * 3- or 4-card board (flop/turn) — with 5 the hand is already final.
 */
export function computeOuts(variant: Variant, holeCards: Card[], board: Card[]): OutsResult {
  if (board.length !== 3 && board.length !== 4) {
    throw new Error(`outs only apply at the flop or turn, got a ${board.length}-card board`);
  }
  const current = bestHand(variant, holeCards, board);
  const unseen = unseenCards([holeCards, board]);
  const byCategory = new Map<HandCategory, Card[]>();
  for (const card of unseen) {
    const next = bestHand(variant, holeCards, [...board, card]);
    if (compareHandValues(next, current) > 0) {
      const list = byCategory.get(next.category) ?? [];
      list.push(card);
      byCategory.set(next.category, list);
    }
  }
  const draws = [...byCategory.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([category, cards]) => ({
      category,
      label: categoryName(category),
      outs: cards.length,
      cards,
    }));
  return { current, draws };
}

const SUIT_NAMES: Record<Suit, string> = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" };

/** A card shown in a threat's example — `rank`/`suit` is `null` where that part doesn't matter ("any 9", "any two hearts"). */
export interface ThreatCardSlot {
  rank: Rank | null;
  suit: Suit | null;
}

export interface ThreatInfo {
  category: HandCategory;
  label: string;
  reason: string;
  /** A rough, count-based tier — not a true probability — so the UI doesn't overclaim precision it doesn't have. */
  likelihood: "possible" | "rare";
  cards: ThreatCardSlot[];
}

export interface BoardThreats {
  current: HandValue;
  /** The best category anyone's two unseen cards could currently make on this board (the "nuts"). */
  ceiling: HandCategory;
  /** Hand categories that beat `current` and are actually reachable on this board, ascending. */
  threats: ThreatInfo[];
}

const RARE_AT_OR_BELOW = 3;

// "8" and "Ace" are the only rank labels that need "an" instead of "a".
const NEEDS_AN = new Set(["8", "A"]);
function withArticle(label: string): string {
  return `${NEEDS_AN.has(label) ? "an" : "a"} ${label}`;
}

interface ThreatContext {
  variant: Variant;
  board: Card[];
  current: HandValue;
  unseen: Card[];
}

function describeThreat(category: HandCategory, qualifying: Card[][], ctx: ThreatContext): ThreatInfo {
  const label = categoryName(category);
  const likelihood: ThreatInfo["likelihood"] = qualifying.length <= RARE_AT_OR_BELOW ? "rare" : "possible";

  if (qualifying.length === 1) {
    const [a, b] = qualifying[0];
    const reason =
      a.rank === b.rank
        ? `Both remaining ${pluralRank(a.rank)}`
        : `${rankLabel(a.rank)}${suitSymbol(a.suit)} with ${rankLabel(b.rank)}${suitSymbol(b.suit)}`;
    return { category, label, reason, likelihood, cards: [a, b] };
  }

  // "Anyone holding a <rank>" (or "any two <suit>") needs TWO things to both
  // hold, not just one:
  //  - Grounding: the rank/suit must actually be what every REAL qualifying
  //    combo in this bucket has in common — otherwise a rank that merely
  //    guarantees SOME improvement (e.g. a King always makes at least a pair
  //    here) gets credited to a bucket it never actually lands in (a King
  //    always escalates past "High Card" into "Pair", so it has no business
  //    describing the High Card threat even though "holding a King" is a
  //    true, if irrelevant, statement).
  //  - Exhaustiveness: EVERY unseen card of that rank/suit must still reach
  //    this category and beat the current hand no matter what the OTHER hole
  //    card turns out to be — not just the combos we already know qualify.
  //    A lone 8 alongside a board pair of 8s is this trap: it only completes
  //    a BIGGER full house when the second card also happens to pair
  //    something, so "anyone holding an 8" would wrongly include an 8 paired
  //    with a dead card that only makes trips.
  const reachesThisThreat = (combo: Card[]) => {
    const value = bestHand(ctx.variant, combo, ctx.board);
    return value.category >= category && compareHandValues(value, ctx.current) > 0;
  };

  const commonRank = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2].find((r) => {
    const isGrounded = qualifying.every((combo) => combo.some((card) => card.rank === r));
    if (!isGrounded) return false;
    const rCards = ctx.unseen.filter((card) => card.rank === r);
    return rCards.every((rCard) =>
      ctx.unseen.every((other) => cardKey(other) === cardKey(rCard) || reachesThisThreat([rCard, other])),
    );
  });
  if (commonRank !== undefined) {
    return {
      category,
      label,
      reason: `Anyone holding ${withArticle(rankLabel(commonRank))}`,
      likelihood,
      cards: [{ rank: commonRank, suit: null }],
    };
  }

  const commonSuit = SUITS.find((s) => {
    const isGrounded = qualifying.every((combo) => combo.every((card) => card.suit === s));
    if (!isGrounded) return false;
    const sCards = ctx.unseen.filter((card) => card.suit === s);
    return sCards.every((card) => sCards.every((other) => other === card || reachesThisThreat([card, other])));
  });
  if (commonSuit !== undefined) {
    return {
      category,
      label,
      reason: `Any two ${SUIT_NAMES[commonSuit]}`,
      likelihood,
      cards: [
        { rank: null, suit: commonSuit },
        { rank: null, suit: commonSuit },
      ],
    };
  }

  // No single rank or suit covers every qualifying combo (e.g. full house can
  // arrive via several unrelated pocket pairs) — show one real example rather
  // than overclaim a pattern that isn't actually there.
  const [a, b] = qualifying[0];
  return {
    category,
    label,
    reason: `e.g. ${withArticle(rankLabel(a.rank))} with ${withArticle(rankLabel(b.rank))}`,
    likelihood,
    cards: [a, b],
  };
}

/**
 * What beats `holeCards` right now, checked against this board's actual
 * texture rather than the abstract hand-category ladder. Models "an
 * opponent" as any 2 unseen cards — correct for Hold'em, and a reasonable
 * stand-in for Omaha too, since Omaha only ever uses 2 of an opponent's
 * hole cards at showdown anyway.
 *
 * Grouped by hand CATEGORY for the strength meter's 9-tier ladder, but a
 * combo only counts as a threat if it's strictly better than the current
 * hand — including a bigger hand of the SAME category (a bigger full
 * house, a bigger two pair, etc.), not just a different, higher category.
 */
export function boardThreats(variant: Variant, holeCards: Card[], board: Card[]): BoardThreats {
  const current = bestHand(variant, holeCards, board);
  const unseen = unseenCards([holeCards, board]);
  const byCategory = new Map<HandCategory, Card[][]>();
  let ceiling = current.category;
  for (const combo of combinations(unseen, 2)) {
    const value = bestHand(variant, combo, board);
    if (value.category > ceiling) ceiling = value.category;
    if (compareHandValues(value, current) > 0) {
      const list = byCategory.get(value.category) ?? [];
      list.push(combo);
      byCategory.set(value.category, list);
    }
  }
  const threatCtx: ThreatContext = { variant, board, current, unseen };
  const threats = [...byCategory.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([category, qualifying]) => describeThreat(category, qualifying, threatCtx));
  return { current, ceiling, threats };
}
