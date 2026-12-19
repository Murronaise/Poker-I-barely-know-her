"use client";

// The rule people get wrong most at the table: exactly 2 of your own 4 hole
// cards, plus exactly 3 of the 5 board cards. Never 3-and-2, never any other
// split — this demo shows the right split, then the common mistake.

import { motion } from "framer-motion";
import { DemoFrame, Label, PlayingCard, NEON, RED } from "./shared";

const DURATIONS = [3300, 3300, 3700, 4300, 4300, 900];
const CAPTIONS = [
  "You use exactly 2 of your 4 hole cards…",
  "…plus exactly 3 of the 5 board cards",
  "Those 5 cards make your best hand — here, two pair",
  "Using 3 hole cards instead? Not a legal Omaha hand",
  "Always 2 from your hand + 3 from the board. No more, no fewer.",
];

const HOLE = [
  { rank: "A", suit: "s" as const },
  { rank: "A", suit: "h" as const },
  { rank: "7", suit: "s" as const },
  { rank: "2", suit: "d" as const },
];
const BOARD = [
  { rank: "Q", suit: "h" as const },
  { rank: "Q", suit: "c" as const },
  { rank: "4", suit: "h" as const },
  { rank: "J", suit: "d" as const },
  { rank: "6", suit: "s" as const },
];

const HOLE_HI: number[][] = [[0, 1], [0, 1], [0, 1], [0, 1, 2], [0, 1]];
const BOARD_HI: number[][] = [[], [0, 1, 2], [0, 1, 2], [0, 1], [0, 1, 2]];
const COLOR: Array<"neon" | "red"> = ["neon", "neon", "neon", "red", "neon"];

const HAND: Record<number, { hole: number[]; board: number[]; label: string } | undefined> = {
  2: { hole: [0, 1], board: [0, 1, 2], label: "TWO PAIR ✓" },
  3: { hole: [0, 1, 2], board: [0, 1], label: "✕ THAT'S 3 FROM YOUR HAND" },
  4: { hole: [0, 1], board: [0, 1, 2], label: "TWO PAIR ✓" },
};

const CARD_W = 20;
const CARD_H = 27;

function rowX0(count: number) {
  return 150 - (count * CARD_W + (count - 1) * 5) / 2;
}

export default function OmahaTwoThreeDemo() {
  return (
    <DemoFrame
      label="Animation: two of four hole cards and three of five board cards light up green and combine into a two-pair hand; a second pass lights up three hole cards and two board cards in red, marked not allowed."
      durations={DURATIONS}
      captions={CAPTIONS}
    >
      {(step, still) => {
        const holeHi = HOLE_HI[step];
        const boardHi = BOARD_HI[step];
        const color = COLOR[step];
        const hand = HAND[step];
        const holeX0 = rowX0(HOLE.length);
        const boardX0 = rowX0(BOARD.length);

        return (
          <>
            <Label x={150} y={10} size={8} fill="rgba(250,250,250,0.45)">
              YOUR 4 HOLE CARDS
            </Label>
            {HOLE.map((c, i) => (
              <PlayingCard
                key={`h${i}`}
                x={holeX0 + i * (CARD_W + 5)}
                y={20}
                w={CARD_W}
                h={CARD_H}
                rank={c.rank}
                suit={c.suit}
                glow={holeHi.includes(i) ? color : undefined}
                dim={!holeHi.includes(i)}
                still={still}
              />
            ))}

            <Label x={150} y={52} size={8} fill="rgba(250,250,250,0.45)">
              5 BOARD CARDS
            </Label>
            {BOARD.map((c, i) => (
              <PlayingCard
                key={`b${i}`}
                x={boardX0 + i * (CARD_W + 5)}
                y={62}
                w={CARD_W}
                h={CARD_H}
                rank={c.rank}
                suit={c.suit}
                glow={boardHi.includes(i) ? color : undefined}
                dim={step > 0 && !boardHi.includes(i)}
                still={still}
              />
            ))}

            {hand && (
              <motion.g
                key={step}
                initial={still ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
              >
                {[...hand.hole.map((i) => HOLE[i]), ...hand.board.map((i) => BOARD[i])].map((c, i) => (
                  <PlayingCard
                    key={`f${i}`}
                    x={rowX0(5) + i * (CARD_W + 5)}
                    y={104}
                    w={CARD_W}
                    h={CARD_H}
                    rank={c.rank}
                    suit={c.suit}
                    glow={color}
                    still={still}
                  />
                ))}
                <Label x={150} y={152} size={11} fill={color === "red" ? RED : NEON}>
                  {hand.label}
                </Label>
              </motion.g>
            )}
          </>
        );
      }}
    </DemoFrame>
  );
}
