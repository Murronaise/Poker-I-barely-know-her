// The cards on the How It Works page. Nothing here states an answer: they're
// worked out by the app's own hand code, so the page can't disagree with the
// Hand Helper. hands.test.ts checks the words match what the code says.

import {
  bestHoldemHand,
  bestOmahaHand,
  describeHand,
  HandCategory,
  type Card,
  type Suit,
} from "@/lib/poker-hand";

const PICTURES: Record<string, number> = { J: 11, Q: 12, K: 13, A: 14 };

/** "10d Ks" is the ten of diamonds and the king of spades. */
export function cards(codes: string): Card[] {
  return codes.split(" ").map((code) => {
    const rank = code.slice(0, -1);
    return { rank: PICTURES[rank] ?? Number(rank), suit: code.slice(-1) as Suit };
  });
}

export type Question = { own: Card[]; table: Card[]; ask: string; about: HandCategory; why: string };

export const QUESTIONS: Question[] = [
  {
    own: cards("Ah Ks Qd 7c"),
    table: cards("9h Jh 5h 2h 10s"),
    ask: "Have you got a flush?",
    about: HandCategory.Flush,
    why: "There are four hearts on the table but only one in your hand, and you need two. What you’ve really got is a straight, king high.",
  },
  {
    own: cards("Qs 8s 4d 4c"),
    table: cards("Ks 10s 3s 7h 2d"),
    ask: "Have you got a flush?",
    about: HandCategory.Flush,
    why: "Two spades of yours and three from the table. That’s a flush, king high.",
  },
  {
    own: cards("10d 10s 4c 6h"),
    table: cards("10c 4h 2d Kc 9s"),
    ask: "Have you got a full house?",
    about: HandCategory.FullHouse,
    why: "That would take three of your own cards. What you’ve really got is three tens.",
  },
  {
    own: cards("As 9s 9d 3h"),
    table: cards("9h Kc Kd 5s 2h"),
    ask: "Have you got a full house?",
    about: HandCategory.FullHouse,
    why: "Your two nines, plus the nine and both kings. A full house, nines over kings.",
  },
];

/** The answer, the five cards that make the hand, and (when it's no) the five it's easy to think you have. */
export function answerTo({ own, table, about }: Question) {
  const best = bestOmahaHand(own, table);
  const yes = best.category === about;
  return { yes, best: best.cards, tempting: yes ? null : bestHoldemHand(own, table).cards };
}

/** What the Hand Helper is showing in the "Your phone" picture. */
export const HELPER = { own: cards("10d 10s 4c 6h"), table: cards("10c 4h 2d") };
export const helperSays = describeHand(bestOmahaHand(HELPER.own, HELPER.table));

/** Best first. */
export const RANKS: { name: string; is: string; category: HandCategory; cards: Card[] }[] = [
  { name: "Straight flush", is: "Five in a row, one suit", category: HandCategory.StraightFlush, cards: cards("9s 8s 7s 6s 5s") },
  { name: "Four of a kind", is: "All four the same", category: HandCategory.FourOfAKind, cards: cards("Qs Qh Qd Qc 4h") },
  { name: "Full house", is: "Three and a pair", category: HandCategory.FullHouse, cards: cards("8s 8h 8d Kc Ks") },
  { name: "Flush", is: "Five of one suit", category: HandCategory.Flush, cards: cards("Ad Jd 8d 5d 2d") },
  { name: "Straight", is: "Five in a row", category: HandCategory.Straight, cards: cards("10c 9d 8s 7h 6c") },
  { name: "Three of a kind", is: "Three the same", category: HandCategory.ThreeOfAKind, cards: cards("7s 7h 7d Kc 2s") },
  { name: "Two pair", is: "Two lots of two", category: HandCategory.TwoPair, cards: cards("Js Jd 5h 5c As") },
  { name: "Pair", is: "Two the same", category: HandCategory.Pair, cards: cards("Ah Ac 10s 6d 3c") },
  { name: "High card", is: "Nothing matches", category: HandCategory.HighCard, cards: cards("Kd Js 8h 6c 2d") },
];
