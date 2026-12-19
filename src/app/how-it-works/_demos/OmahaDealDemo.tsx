"use client";

// Omaha basics: four hole cards each, then the board builds up one street at
// a time. Pre-flop betting happens before any board card is shown.

import { DemoFrame, Label, PlayingCard, NEON } from "./shared";

const DURATIONS = [1500, 1500, 1700, 1400, 1700, 500];
const CAPTIONS = [
  "Everyone gets 4 hole cards, face down — yours alone",
  "Pre-flop: the first bets go in before any board card shows",
  "The flop: 3 shared cards hit the board, then more betting",
  "The turn: a 4th shared card joins them",
  "The river: the 5th and final card, then the last bets",
];

const HOLE = [
  { rank: "A", suit: "s" as const },
  { rank: "K", suit: "h" as const },
  { rank: "7", suit: "s" as const },
  { rank: "2", suit: "d" as const },
];
const BOARD = [
  { rank: "Q", suit: "h" as const },
  { rank: "9", suit: "c" as const },
  { rank: "4", suit: "h" as const },
  { rank: "J", suit: "d" as const },
  { rank: "6", suit: "s" as const },
];

const HOLE_W = 20;
const HOLE_H = 28;
const BOARD_W = 26;
const BOARD_H = 36;
const HOLE_X0 = 150 - (HOLE.length * HOLE_W + (HOLE.length - 1) * 5) / 2;
const BOARD_X0 = 150 - (BOARD.length * BOARD_W + (BOARD.length - 1) * 5) / 2;

const STREET = ["PRE-FLOP", "PRE-FLOP", "FLOP", "TURN", "RIVER"];

export default function OmahaDealDemo() {
  return (
    <DemoFrame
      label="Animation: four hole cards are dealt, then the community board builds up one card at a time through the flop, turn and river, with a betting round between each."
      durations={DURATIONS}
      captions={CAPTIONS}
    >
      {(step, still) => {
        const boardCount = step <= 1 ? 0 : step === 2 ? 3 : step === 3 ? 4 : 5;
        return (
          <>
            <Label x={150} y={16} size={10} fill="rgba(250,250,250,0.55)">
              {STREET[step]}
            </Label>

            {/* The board: 5 slots, filled left to right as each street is dealt. */}
            {BOARD.map((c, i) =>
              i < boardCount ? (
                <PlayingCard
                  key={i}
                  x={BOARD_X0 + i * (BOARD_W + 5)}
                  y={38}
                  w={BOARD_W}
                  h={BOARD_H}
                  rank={c.rank}
                  suit={c.suit}
                  still={still}
                  delay={i * 0.12}
                />
              ) : (
                <rect
                  key={i}
                  x={BOARD_X0 + i * (BOARD_W + 5)}
                  y={38}
                  width={BOARD_W}
                  height={BOARD_H}
                  rx={4}
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeDasharray="3 3"
                />
              ),
            )}

            {step >= 1 && (
              <Label x={150} y={100} size={9} fill={NEON}>
                {step === 1 ? "Betting round 1 of 4" : "Betting continues"}
              </Label>
            )}

            <Label x={HOLE_X0 - 6} y={148} size={9} anchor="end" fill="rgba(250,250,250,0.45)">
              YOU
            </Label>
            {HOLE.map((c, i) => (
              <PlayingCard
                key={i}
                x={HOLE_X0 + i * (HOLE_W + 5)}
                y={128}
                w={HOLE_W}
                h={HOLE_H}
                rank={c.rank}
                suit={c.suit}
                still={still}
                delay={i * 0.1}
              />
            ))}
          </>
        );
      }}
    </DemoFrame>
  );
}
