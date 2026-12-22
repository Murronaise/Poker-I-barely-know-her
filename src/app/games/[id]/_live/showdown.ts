// "Who wins?": which cards have been turned over, who has the best hand and why.
// Kept apart from the screen (WhoWinsSheet.tsx) so it can be tested.
//
// Only ever cards everyone at the table can already see. Held in memory by the
// live table, and never saved: the one thing that can be is a hand the host
// picks as Hand of the Night (src/lib/hand-of-the-night.ts).

import {
  bestHand,
  cardKey,
  compareHandValues,
  describeHand,
  omahaTrap,
  rankWord,
  type Card,
  type HandValue,
  type OmahaTrap,
  type Variant,
} from "@/lib/poker-hand";
import { theirHand, type NightHand } from "@/lib/hand-of-the-night";
import { cardsIn, HOLE_CARDS } from "./handHelper";

type Row = (Card | null)[];

/** The table's five cards. Anything else is a player's name. */
export const TABLE = "";

/** One space for a card: whose row it's in, and which one along. */
export type Spot = { row: string; index: number };

export interface ShownCards {
  name: string;
  cards: Row;
  /** They only turned some of them over, and that's all we're getting. */
  done: boolean;
}

export interface ShowdownState {
  variant: Variant;
  board: Row;
  hands: ShownCards[];
  /** Spaces in the order they were filled, for Undo. */
  order: Spot[];
  /** The row being filled in, so its next space comes up first. */
  filling: string;
}

const emptyRow = (size: number): Row => Array.from({ length: size }, () => null);

/** The group plays Omaha, so that's where it starts. */
export function createShowdown(variant: Variant = "omaha"): ShowdownState {
  return { variant, board: emptyRow(5), hands: [], order: [], filling: TABLE };
}

const handOf = (s: ShowdownState, name: string) => s.hands.find((h) => h.name === name);
const rowOf = (s: ShowdownState, row: string): Row => (row === TABLE ? s.board : (handOf(s, row)?.cards ?? []));

export const cardAt = (s: ShowdownState, spot: Spot): Card | null => rowOf(s, spot.row)[spot.index] ?? null;

export const sameSpot = (a: Spot | null, b: Spot | null): boolean =>
  a !== null && b !== null && a.row === b.row && a.index === b.index;

/** The row you're on first, then the table, then anyone whose cards aren't all in. */
export function nextSpot(s: ShowdownState): Spot | null {
  for (const row of [s.filling, TABLE, ...s.hands.map((h) => h.name)]) {
    if (handOf(s, row)?.done) continue;
    const index = rowOf(s, row).indexOf(null);
    if (index >= 0) return { row, index };
  }
  return null;
}

/** Someone's showing. A name tapped by mistake goes again as soon as you tap another. */
export function addHand(s: ShowdownState, name: string): ShowdownState {
  const others = s.hands.filter((h) => h.name !== name && cardsIn(h.cards).length > 0);
  const hand = { name, cards: emptyRow(HOLE_CARDS[s.variant]), done: false };
  return { ...s, hands: [...others, hand], filling: name };
}

function put(s: ShowdownState, spot: Spot, card: Card | null): ShowdownState {
  const cards = [...rowOf(s, spot.row)];
  cards[spot.index] = card;
  if (spot.row === TABLE) return { ...s, board: cards, filling: TABLE };
  const hands = s.hands.map((h) => (h.name === spot.row ? { ...h, cards, done: false } : h));
  return { ...s, hands, filling: spot.row };
}

export function placeCard(s: ShowdownState, spot: Spot, card: Card): ShowdownState {
  const next = put(s, spot, card);
  return cardAt(s, spot) ? next : { ...next, order: [...s.order, spot] };
}

export function removeCard(s: ShowdownState, spot: Spot): ShowdownState {
  return { ...put(s, spot, null), order: s.order.filter((o) => !sameSpot(o, spot)) };
}

/** Takes back the last card, or the last name if none of their cards are in. */
export function undoLast(s: ShowdownState): ShowdownState {
  const newest = s.hands.at(-1);
  if (newest && cardsIn(newest.cards).length === 0) {
    return { ...s, hands: s.hands.slice(0, -1), filling: TABLE };
  }
  const last = s.order.at(-1);
  return last ? removeCard(s, last) : s;
}

/** They've only turned some of their cards over. Two is enough for a hand. */
export function onlyThese(s: ShowdownState, name: string): ShowdownState {
  return { ...s, hands: s.hands.map((h) => (h.name === name ? { ...h, done: true } : h)) };
}

/** Omaha or Hold'em, for as long as nobody's cards are in. */
export const canSwitch = (s: ShowdownState): boolean => s.hands.every((h) => cardsIn(h.cards).length === 0);

export function switchVariant(s: ShowdownState): ShowdownState {
  const variant: Variant = s.variant === "omaha" ? "holdem" : "omaha";
  return { ...s, variant, hands: s.hands.map((h) => ({ ...h, cards: emptyRow(HOLE_CARDS[variant]) })) };
}

/** Everything already typed into the Hand Helper for this row, if it's all still free to use. */
export function fillRow(s: ShowdownState, row: string, cards: Card[]): ShowdownState {
  return cards.reduce((next, card, index) => placeCard(next, { row, index }, card), s);
}

/** Cards that can't be picked for this space because they're in another one. */
export function takenKeys(s: ShowdownState, spot: Spot | null): Set<string> {
  const here = spot && cardAt(s, spot);
  return new Set(
    [s.board, ...s.hands.map((h) => h.cards)]
      .flatMap(cardsIn)
      .map(cardKey)
      .filter((key) => !here || key !== cardKey(here)),
  );
}

/** "Flop, card 1 of 3" / "Turn" / "Kai's card 2 of 4" */
export function describeSpot(s: ShowdownState, { row, index }: Spot): string {
  if (row !== TABLE) return `${row}'s card ${index + 1} of ${HOLE_CARDS[s.variant]}`;
  return index < 3 ? `Flop, card ${index + 1} of 3` : index === 3 ? "Turn" : "River";
}

/** A suit's cards stay open until this changes. */
export function stageOf(spot: Spot | null): string | null {
  if (!spot) return null;
  if (spot.row !== TABLE) return spot.row;
  return spot.index < 3 ? "flop" : spot.index === 3 ? "turn" : "river";
}

// ---- The answer --------------------------------------------------------------

export interface Shown {
  name: string;
  value: HandValue;
  /** The hand they think has won it, but isn't one: the classic Omaha argument. */
  trap: OmahaTrap | null;
}

export interface Verdict {
  /** Everyone whose cards are all in, in the order they were added. */
  shown: Shown[];
  /** The best of them, or several if the pot's split. Empty while someone's cards are half in. */
  winners: Shown[];
  /** The best hand that lost. */
  runnerUp: Shown | null;
  /** All five table cards are out, so nothing can change it. */
  final: boolean;
}

export const cardsLeft = (hand: ShownCards): number => (hand.done ? 0 : hand.cards.filter((c) => c === null).length);

const best = (hands: Shown[]): Shown[] =>
  hands.filter((h) => hands.every((other) => compareHandValues(h.value, other.value) >= 0));

export function judge(s: ShowdownState): Verdict {
  const board = cardsIn(s.board);
  const final = board.length === 5;
  const started = s.hands.filter((h) => cardsIn(h.cards).length > 0);
  const shown =
    board.length < 3
      ? []
      : started
          .filter((h) => cardsLeft(h) === 0 && cardsIn(h.cards).length >= 2)
          .map((h): Shown => {
            const own = cardsIn(h.cards);
            const trap = s.variant === "omaha" ? omahaTrap(own, board) : null;
            return { name: h.name, value: bestHand(s.variant, own, board), trap };
          });
  const plain = (h: Shown): Shown => ({ ...h, trap: null });
  if (shown.length === 0 || shown.length < started.length) {
    return { shown: shown.map(plain), winners: [], runnerUp: null, final };
  }
  const winners = best(shown);
  const runnerUp = best(shown.filter((h) => !winners.includes(h)))[0] ?? null;
  // Only worth explaining to someone who'd have taken the pot with it.
  const argues = (h: Shown) =>
    shown.length === 1 ||
    ((h !== winners[0] || winners.length > 1) && h.trap !== null && h.trap.category >= winners[0].value.category);
  return { shown: shown.map((h) => (argues(h) ? h : plain(h))), winners, runnerUp, final };
}

const list = (names: string[]) =>
  names.length < 2 ? names.join() : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/** "Kai wins" / "Kai's ahead" / "Kai and Toby split it". Just the name if nobody else has shown. */
export function headline({ shown, winners, final }: Verdict): string {
  const names = list(winners.map((w) => w.name));
  if (shown.length < 2) return names;
  if (winners.length > 1) return final ? `${names} split it` : `${names} are level`;
  return final ? `${names} wins` : `${names}'s ahead`;
}

/** What decided it, once the winning hand has been named. */
export function reason({ winners, runnerUp }: Verdict): string | null {
  const [winner] = winners;
  if (!winner || !runnerUp) return null;
  if (describeHand(winner.value) !== describeHand(runnerUp.value)) {
    return `Beats ${theirHand(runnerUp.name, runnerUp.value)}.`;
  }
  // The same hand by name, so it came down to the next card along.
  const at = winner.value.tiebreak.findIndex((rank, i) => rank !== runnerUp.value.tiebreak[i]);
  const card = (h: Shown) => `${h.name}'s ${rankWord(h.value.tiebreak[at])}`;
  const same = `${runnerUp.name} has the same`;
  return winners.length > 1 ? `${same}, but a lower card with it.` : `${same}, but ${card(winner)} beats ${card(runnerUp)}.`;
}

/**
 * The winning hand, ready to be kept as Hand of the Night. Null if the pot's
 * split, or if two or more are showing and a card still to come could change it.
 */
export function nightHandFrom(s: ShowdownState, { shown, winners, runnerUp, final }: Verdict): NightHand | null {
  if (winners.length !== 1 || (shown.length > 1 && !final)) return null;
  const { name, value } = winners[0];
  const onTable = new Set(cardsIn(s.board).map(cardKey));
  return {
    player: name,
    own: value.cards.filter((c) => !onTable.has(cardKey(c))),
    table: value.cards.filter((c) => onTable.has(cardKey(c))),
    beat: runnerUp && theirHand(runnerUp.name, runnerUp.value),
  };
}
