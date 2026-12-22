// Hand of the Night: the one hand worth remembering, picked by the host from
// "Who wins?" on the live table (src/app/games/[id]/_live/WhoWinsSheet.tsx).
//
// It's kept as an ordinary line in the game's own log, type "hand", so it
// needed no new table: the label reads as a sentence and carries the cards.
//
//   Hand of the Night: Kai's full house, kings over fours (beat Toby's flush, ace high) · K♠ 4♣ + K♥ K♦ 4♦
//
// Their own cards come before the plus, the table's after it. The last one
// saved counts, unless it was taken back.

import {
  cardKey,
  describeHand,
  evaluate5,
  layOut,
  rankLabel,
  suitSymbol,
  SUITS,
  type Card,
  type HandValue,
} from "@/lib/poker-hand";
import type { GameEventRow } from "@/lib/game-events-db";

export interface NightHand {
  player: string;
  /** The cards it used from their own hand, and from the table: five in all. */
  own: Card[];
  table: Card[];
  /** What it beat: "Toby's flush, ace high". Null when nobody else showed. */
  beat: string | null;
}

const lowerFirst = (text: string) => text[0].toLowerCase() + text.slice(1);

/** "Toby's flush, ace high" */
export const theirHand = (name: string, value: HandValue) => `${name}'s ${lowerFirst(describeHand(value))}`;

export const nightHandValue = (hand: NightHand): HandValue => evaluate5([...hand.own, ...hand.table]);

/** "full house, kings over fours" */
export const nightHandWords = (hand: NightHand) => lowerFirst(describeHand(nightHandValue(hand)));

/** The five cards as you'd lay them out, each marked if it was one of their own. */
export function nightHandCards(hand: NightHand): { card: Card; own: boolean }[] {
  const own = new Set(hand.own.map(cardKey));
  return layOut(nightHandValue(hand)).map((card) => ({ card, own: own.has(cardKey(card)) }));
}

export function sameNightHand(a: NightHand | null, b: NightHand | null): boolean {
  const key = (h: NightHand) => `${h.player} ${[...h.own, ...h.table].map(cardKey).sort().join(" ")}`;
  return a !== null && b !== null && key(a) === key(b);
}

// ---- Written as a line in the log, and read back -----------------------------

const PREFIX = "Hand of the Night: ";
const write = (cards: Card[]) => cards.map((c) => rankLabel(c.rank) + suitSymbol(c.suit)).join(" ");

export function nightHandLabel(hand: NightHand): string {
  const beat = hand.beat ? ` (beat ${hand.beat})` : "";
  const cards = [hand.own, hand.table].filter((c) => c.length > 0).map(write).join(" + ");
  return `${PREFIX}${theirHand(hand.player, nightHandValue(hand))}${beat} · ${cards}`;
}

const RANKS = new Map([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map((r) => [rankLabel(r), r]));
const SUIT_OF = new Map(SUITS.map((s) => [suitSymbol(s), s]));

function readCards(text: string): Card[] | null {
  const cards = text.split(" ").map((word) => {
    const rank = RANKS.get(word.slice(0, -1));
    const suit = SUIT_OF.get(word.slice(-1));
    return rank && suit ? { rank, suit } : null;
  });
  return cards.every((c) => c !== null) ? cards : null;
}

export function readNightHand(player: string | null | undefined, label: string): NightHand | null {
  const cut = label.lastIndexOf(" · ");
  if (!player || cut < 0) return null;
  const parts = label.slice(cut + 3).split(" + ").map(readCards);
  if (parts.length > 2 || parts.some((p) => p === null)) return null;
  const table = parts.at(-1)!;
  const own = parts.length === 2 ? parts[0]! : [];
  if (new Set([...own, ...table].map(cardKey)).size !== 5) return null;
  return { player, own, table, beat: /\(beat (.+)\)$/.exec(label.slice(0, cut))?.[1] ?? null };
}

/** One line of a game's log, live or saved. */
type LogLine = { id: number; type: string; player?: string | null; label: string; reverts?: number | null; at: number };

/** Tonight's Hand of the Night, and which line of the log it's on. */
export function findNightHand(log: LogLine[]): { id: number; hand: NightHand } | null {
  const takenBack = new Set(log.filter((l) => l.type === "undo").map((l) => l.reverts));
  const saved = log
    .filter((l) => l.type === "hand" && !takenBack.has(l.id))
    .sort((a, b) => b.at - a.at || b.id - a.id);
  for (const line of saved) {
    const hand = readNightHand(line.player, line.label);
    if (hand) return { id: line.id, hand };
  }
  return null;
}

/** The same, from a finished game's saved log. */
export function savedNightHand(rows: GameEventRow[]) {
  return findNightHand(
    rows.map((r) => ({
      id: r.id,
      type: r.event_type,
      player: r.player_name,
      label: r.label,
      reverts: r.reverts_event_id,
      at: Date.parse(r.occurred_at),
    })),
  );
}
