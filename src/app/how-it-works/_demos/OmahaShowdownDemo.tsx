"use client";

// Showdown: the higher-ranking 5-card hand wins, in the same order every
// time, from high card up to royal flush.

import { motion } from "framer-motion";
import { DemoFrame, Label, PlayingCard, NEON } from "./shared";

const DURATIONS = [3000, 3300, 3900, 4600, 900];
const CAPTIONS = [
  "At showdown, everyone turns over their best 5-card hand",
  "Jo has two pair. Max has a flush.",
  "A flush beats two pair — the higher-ranking hand wins the pot",
  "The order never changes: high card up to royal flush",
];

const JO = [
  { rank: "7", suit: "s" as const },
  { rank: "7", suit: "h" as const },
  { rank: "Q", suit: "d" as const },
  { rank: "Q", suit: "c" as const },
  { rank: "4", suit: "s" as const },
];
const MAX = [
  { rank: "2", suit: "h" as const },
  { rank: "6", suit: "h" as const },
  { rank: "9", suit: "h" as const },
  { rank: "J", suit: "h" as const },
  { rank: "K", suit: "h" as const },
];

const RANKS = ["High card", "Pair", "Two pair", "Flush", "Full house", "Royal flush"];

const CARD_W = 17;
const CARD_H = 24;

function Hand({
  cards,
  cx,
  y,
  still,
  faceDown,
}: {
  cards: typeof JO;
  cx: number;
  y: number;
  still: boolean;
  faceDown: boolean;
}) {
  const x0 = cx - (cards.length * CARD_W + (cards.length - 1) * 2) / 2;
  return (
    <>
      {cards.map((c, i) =>
        faceDown ? (
          <rect
            key={i}
            x={x0 + i * (CARD_W + 2)}
            y={y}
            width={CARD_W}
            height={CARD_H}
            rx={3}
            fill="rgba(255,255,255,0.08)"
            stroke="rgba(255,255,255,0.2)"
          />
        ) : (
          <PlayingCard
            key={i}
            x={x0 + i * (CARD_W + 2)}
            y={y}
            w={CARD_W}
            h={CARD_H}
            rank={c.rank}
            suit={c.suit}
            still={still}
            delay={i * 0.06}
          />
        ),
      )}
    </>
  );
}

export default function OmahaShowdownDemo() {
  return (
    <DemoFrame
      label="Animation: two players' hands turn face up at showdown, two pair loses to a flush, then a quick reminder of the hand-ranking order from high card to royal flush."
      durations={DURATIONS}
      captions={CAPTIONS}
    >
      {(step, still) => {
        if (step === 3) {
          return (
            <>
              <Label x={150} y={14} size={9} fill="rgba(250,250,250,0.5)">
                WEAKEST → STRONGEST
              </Label>
              {RANKS.map((r, i) => {
                const called = r === "Two pair" || r === "Flush";
                return (
                  <motion.text
                    key={r}
                    x={60}
                    y={32 + i * 22}
                    fontSize={11}
                    fontWeight={800}
                    textAnchor="start"
                    fill={called ? NEON : "rgba(250,250,250,0.65)"}
                    initial={still ? false : { opacity: 0, x: 48 }}
                    animate={{ opacity: 1, x: 60 }}
                    transition={{ delay: still ? 0 : i * 0.08 }}
                  >
                    {i + 1}. {r}
                  </motion.text>
                );
              })}
            </>
          );
        }

        const faceDown = step === 0;
        const decided = step === 2;
        return (
          <>
            <Label x={85} y={18} size={10} fill="rgba(250,250,250,0.6)">
              JO
            </Label>
            <Label x={215} y={18} size={10} fill="rgba(250,250,250,0.6)">
              MAX
            </Label>
            <motion.g initial={false} animate={{ opacity: decided ? 0.35 : 1 }}>
              <Hand cards={JO} cx={85} y={26} still={still} faceDown={faceDown} />
            </motion.g>
            <Hand cards={MAX} cx={215} y={26} still={still} faceDown={faceDown} />

            {step >= 1 && !faceDown && (
              <>
                <Label x={85} y={70} size={10} fill="rgba(250,250,250,0.6)">
                  Two pair
                </Label>
                <Label x={215} y={70} size={10} fill={decided ? NEON : "rgba(250,250,250,0.6)"}>
                  Flush
                </Label>
              </>
            )}

            {decided && (
              <motion.g
                initial={still ? false : { scale: 0.4, opacity: 0, y: 6 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 340, damping: 16 }}
              >
                <path
                  d="M250 58.5 l4 8 9-6-2 11h-22l-2-11 9 6z"
                  fill={NEON}
                  style={{ filter: "drop-shadow(0 0 6px rgba(57,255,20,0.55))" }}
                />
                <Label x={150} y={100} size={11} fill={NEON}>
                  Max wins the pot
                </Label>
              </motion.g>
            )}
          </>
        );
      }}
    </DemoFrame>
  );
}
