// Which card is in which space of the Hand Helper, and which space comes next.
// Kept apart from the screen (HandHelperSheet.tsx) so it can be tested.
//
// Toby's rule: a player's own cards never leave their phone. This is only ever
// held in memory by the page that opens the sheet. Never save it or send it.

import { cardKey, type Card, type Variant } from "@/lib/poker-hand";
import { MAX_OPPONENTS } from "@/lib/poker-odds";

export type Space = { row: "hole" | "board"; index: number };

type Row = (Card | null)[];

export interface HandHelperState {
  variant: Variant;
  /** One space per card, so any card can be changed or taken out without moving the rest. */
  hole: Row;
  board: Row;
  /** Your third and fourth cards while Hold'em is showing, so tapping the switch by mistake loses nothing. */
  aside: Row;
  /** You've slid your own cards about, so leave them as you put them. */
  arranged: boolean;
  /** Spaces in the order they were filled, for Undo. */
  order: Space[];
  /** Other players in the hand. Null means everyone still at the table. */
  opponents: number | null;
  /** Your cards and the answer are turned face down. */
  covered: boolean;
}

export const HOLE_CARDS: Record<Variant, number> = { omaha: 4, holdem: 2 };

const emptyRow = (size: number): Row => Array.from({ length: size }, () => null);

/** The group plays Omaha, so that's where it starts. */
export function createHandHelperDraft(): HandHelperState {
  return {
    variant: "omaha",
    hole: emptyRow(4),
    board: emptyRow(5),
    aside: [],
    arranged: false,
    order: [],
    opponents: null,
    covered: false,
  };
}

/** Clears the cards. Keeps the game being played, the cover, and the number of others if it's been set: ten can be in the game with six of them playing. */
export function nextHand(s: HandHelperState): HandHelperState {
  return { ...createHandHelperDraft(), variant: s.variant, hole: emptyRow(HOLE_CARDS[s.variant]), covered: s.covered, opponents: s.opponents };
}

export const cardsIn = (row: Row): Card[] => row.filter((c) => c !== null);

export const cardAt = (s: HandHelperState, { row, index }: Space): Card | null => s[row][index] ?? null;

export const sameSpace = (a: Space | null, b: Space | null): boolean =>
  a !== null && b !== null && a.row === b.row && a.index === b.index;

/** Your own cards first, then the table from left to right. Null once every space is full. */
export function nextEmpty(s: HandHelperState): Space | null {
  for (const row of ["hole", "board"] as const) {
    const index = s[row].indexOf(null);
    if (index >= 0) return { row, index };
  }
  return null;
}

function put(s: HandHelperState, { row, index }: Space, card: Card | null): HandHelperState {
  const cards = [...s[row]];
  cards[index] = card;
  return { ...s, [row]: cards };
}

/** Fills a space, or swaps the card already there without changing what Undo takes back next. */
export function placeCard(s: HandHelperState, space: Space, card: Card): HandHelperState {
  const next = put(s, space, card);
  return cardAt(s, space) ? next : { ...next, order: [...s.order, space] };
}

export function removeCard(s: HandHelperState, space: Space): HandHelperState {
  return { ...put(s, space, null), order: s.order.filter((o) => !sameSpace(o, space)) };
}

/** Puts a row's cards where they're told. Undo goes by the order they went in, so it has to follow them. */
function arrange(s: HandHelperState, row: Space["row"], cards: Row): HandHelperState {
  const order = s.order.flatMap((o): Space[] => {
    if (o.row !== row) return [o];
    const card = cardAt(s, o);
    const index = cards.findIndex((c) => c && card && cardKey(c) === cardKey(card));
    return index < 0 ? [] : [{ row, index }];
  });
  return { ...s, [row]: cards, order };
}

/** Your own order for a row, by cardKey. Empty spaces stay where they are. */
export function reorderRow(s: HandHelperState, row: Space["row"], keys: string[]): HandHelperState {
  const cards = cardsIn(s[row]);
  const next = keys.flatMap((key) => cards.find((c) => cardKey(c) === key) ?? []);
  // The cards have changed since: leave them be.
  if (next.length !== cards.length || new Set(keys).size !== cards.length) return s;
  let n = 0;
  return arrange(s, row, s[row].map((c) => c && next[n++]));
}

const SUIT_ORDER = "shdc";
const upwards = (a: Card, b: Card) => a.rank - b.rank || SUIT_ORDER.indexOf(a.suit) - SUIT_ORDER.indexOf(b.suit);

/** Your own cards and the flop from low to high. The turn and the river stay where they are, and so do your cards if you've arranged them. */
export function lowToHigh(s: HandHelperState): HandHelperState {
  const sorted = (cards: Row) => cardsIn(cards).sort(upwards).map(cardKey);
  const own = s.arranged ? s : reorderRow(s, "hole", sorted(s.hole));
  const next = reorderRow(own, "board", [...sorted(s.board.slice(0, 3)), ...cardsIn(s.board.slice(3)).map(cardKey)]);
  const same = (row: Space["row"]) => s[row].every((card, i) => card === next[row][i]);
  return same("hole") && same("board") ? s : next;
}

/** Takes back the last card that went in, wherever it's been moved to since. The rest close up. */
export function undoLast(s: HandHelperState): HandHelperState {
  const last = s.order.at(-1);
  if (!last) return s;
  return arrange(s, last.row, [...s[last.row].filter((_, i) => i !== last.index), null]);
}

/** Omaha to Hold'em or back. The table and your first two cards stay put, and the other two come back with Omaha. */
export function switchVariant(s: HandHelperState): HandHelperState {
  const own = s.order.filter((o) => o.row === "hole" && o.index < 2);
  const table = s.order.filter((o) => o.row === "board");
  if (s.variant === "omaha") {
    return { ...s, variant: "holdem", hole: s.hole.slice(0, 2), aside: s.hole.slice(2), order: [...own, ...table] };
  }
  // Unless one of them has been put somewhere else since.
  const taken = takenKeys(s, null);
  const back = emptyRow(2).map((_, i) => {
    const card = s.aside[i];
    return card && !taken.has(cardKey(card)) ? card : null;
  });
  const returned = back.flatMap((card, i): Space[] => (card ? [{ row: "hole", index: i + 2 }] : []));
  return {
    ...s,
    variant: "omaha",
    hole: [...s.hole, ...back],
    aside: [],
    order: [...own, ...returned, ...table],
  };
}

export type Stage = "own" | "flop" | "turn" | "river";

/** The part of the hand a space belongs to. A suit's cards stay open until this changes. */
export function stageOf(space: Space | null): Stage | null {
  if (!space) return null;
  if (space.row === "hole") return "own";
  return space.index < 3 ? "flop" : space.index === 3 ? "turn" : "river";
}

/** "Your card 2 of 4" / "Flop, card 1 of 3" / "Turn" / "River" */
export function describeSpace(s: HandHelperState, { row, index }: Space): string {
  if (row === "hole") return `Your card ${index + 1} of ${s.hole.length}`;
  return index < 3 ? `Flop, card ${index + 1} of 3` : index === 3 ? "Turn" : "River";
}

/** How many others to work the win chance out against: everyone still in, unless you've said otherwise. */
export function opponentsIn(s: HandHelperState, playersIn: number): number {
  return Math.min(MAX_OPPONENTS, Math.max(1, s.opponents ?? playersIn - 1));
}

/** Cards that can't be picked for this space because they're in another one. */
export function takenKeys(s: HandHelperState, space: Space | null): Set<string> {
  const here = space && cardAt(s, space);
  return new Set(
    cardsIn([...s.hole, ...s.board])
      .map(cardKey)
      .filter((key) => !here || key !== cardKey(here)),
  );
}
