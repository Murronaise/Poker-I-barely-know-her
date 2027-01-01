import { rankLabel, type Card, type Suit } from "@/lib/poker-hand";
import s from "./card-face.module.css";

const SHAPES: Record<Suit, string> = {
  s: "M50 3C61 24 95 40 95 65 95 80 84 89 72 89 63 89 56 85 53 78 54 87 59 93 67 98H33C41 93 46 87 47 78 44 85 37 89 28 89 16 89 5 80 5 65 5 40 39 24 50 3Z",
  h: "M50 96C41 80 5 60 5 33 5 17 17 7 30 7 40 7 47 14 50 24 53 14 60 7 70 7 83 7 95 17 95 33 95 60 59 80 50 96Z",
  d: "M50 2C58 18 71 35 87 50 71 65 58 82 50 98 42 82 29 65 13 50 29 35 42 18 50 2Z",
  c: "M50 4A21 21 0 0 1 67 37 21 21 0 1 1 54 69C54 82 59 92 67 97H33C41 92 46 82 46 69A21 21 0 1 1 33 37 21 21 0 0 1 50 4Z",
};
export const SPADE = SHAPES.s;
export const isRed = (suit: Suit) => suit === "h" || suit === "d";
/** The ink on a cream card. The shapes differ too, so it's never colour alone. */
export const inkOf = (suit: Suit) => (isRed(suit) ? "#b5121b" : "#15171a");

/** A suit, drawn in whatever colour the words round it are. */
export function SuitMark({ suit, size = "0.9em", className = "" }: { suit: Suit; size?: number | string; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={`block shrink-0 ${className}`} style={{ width: size, height: size }}>
      <path d={SHAPES[suit]} fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Our own card face, 300 by 420: the suit, or the jack, queen or king, split by a slanting block of its colour. */
export function CardFace({ card }: { card: Card }) {
  const letter = { 11: "J", 12: "Q", 13: "K" }[card.rank];
  const art = (onColour: boolean) =>
    letter ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/vault/cards/court-${onColour ? "cw" : isRed(card.suit) ? "rw" : "kw"}-${letter}.webp`}
        alt=""
        draggable={false}
        className={letter === "J" ? s.jack : undefined}
      />
    ) : (
      <SuitMark suit={card.suit} size={212} />
    );
  return (
    <span className={s.face} style={{ color: isRed(card.suit) ? "#d3202e" : "#111417" }}>
      <span className={s.corner}>
        <b data-ten={card.rank === 10 || undefined}>{rankLabel(card.rank)}</b>
        <SuitMark suit={card.suit} size={66} />
      </span>
      <span className={s.art}>{art(false)}</span>
      <span className={`${s.art} ${s.block}`}>{art(true)}</span>
    </span>
  );
}
