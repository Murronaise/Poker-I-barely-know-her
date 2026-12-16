"use client";

// Settling up: the loser pays the host, the host pays the winner, both ticked.

import { useId } from "react";
import { motion } from "framer-motion";
import { ChipGradientDefs, LoneChip, chipGradientIds, type ChipPalette } from "@/components/ChipStackShape";
import { Avatar, CHIPS, DemoFrame, Label, NEON, RED, WHITE } from "./shared";

const DURATIONS = [1500, 1600, 1000, 1600, 1000, 2000, 500];
const CAPTIONS = [
  "After the game, everyone gets one number",
  "Down on the night? You pay the host",
  "The host ticks you as Paid",
  "Up on the night? The host pays you",
  "Ticked off too",
  "All square",
];

/** Three chips hopping from one avatar to the next along an arc. */
function Payment({ from, palette }: { from: number; palette: ChipPalette }) {
  const ids = chipGradientIds(useId());
  return (
    <>
      <ChipGradientDefs ids={ids} palette={palette} />
      {[0, 1, 2].map((i) => (
        <motion.g
          key={i}
          initial={{ x: from, y: 56, opacity: 0 }}
          animate={{
            x: [from, from + 27, from + 54],
            y: [56, 22, 56],
            opacity: [0, 1, 0],
          }}
          transition={{ duration: 0.85, delay: i * 0.22, ease: "easeInOut" }}
        >
          <LoneChip cx={0} cy={0} width={20} height={7} ids={ids} />
        </motion.g>
      ))}
    </>
  );
}

function Paid({ x, still }: { x: number; still: boolean }) {
  return (
    <motion.g
      initial={still ? false : { scale: 0.3, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 360, damping: 15 }}
    >
      <rect x={x - 33} y={138} width={66} height={24} rx={12} fill="rgba(57,255,20,0.14)" stroke={NEON} strokeWidth={1.5} />
      <motion.path
        d={`M${x - 22} 150 l5 5 l9 -10`}
        fill="none"
        stroke={NEON}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={still ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay: 0.15, duration: 0.3 }}
      />
      <Label x={x + 10} y={154} size={11} fill={NEON}>
        PAID
      </Label>
    </motion.g>
  );
}

export default function SettleUpDemo() {
  return (
    <DemoFrame
      label="Animation: a player who lost pays the host, the host pays a player who won, and both are ticked as paid."
      durations={DURATIONS}
      captions={CAPTIONS}
    >
      {(step, still) => (
        <>
          {[72, 174].map((x, i) => {
            const active = step === (i === 0 ? 1 : 3);
            return (
              <motion.path
                key={x}
                d={`M${x} 56 Q${x + 27} 14 ${x + 54} 56`}
                fill="none"
                strokeWidth={2}
                strokeDasharray="4 5"
                strokeLinecap="round"
                initial={false}
                animate={{
                  stroke: active ? (i === 0 ? RED : NEON) : "rgba(255,255,255,0.18)",
                  strokeDashoffset: active && !still ? -36 : 0,
                }}
                transition={{ duration: active && !still ? 1.5 : 0.2, ease: "linear" }}
              />
            );
          })}

          <Avatar cx={48} cy={70} r={22} initial="J" colour={RED} />
          <Avatar cx={150} cy={70} r={22} initial="H" colour={WHITE} />
          <Avatar cx={252} cy={70} r={22} initial="M" colour={NEON} />
          {/* The host wears the crown: every payment goes through them. */}
          <path d="M139 45 l-2 -13 l7 6 l6 -10 l6 10 l7 -6 l-2 13 z" fill="#fbbf24" />

          <Label x={48} y={108} size={11}>Jo</Label>
          <Label x={150} y={108} size={11}>Host</Label>
          <Label x={252} y={108} size={11}>Max</Label>
          <Label x={48} y={126} size={11} fill={RED}>Owes £15</Label>
          <Label x={252} y={126} size={11} fill={NEON}>Owed £15</Label>

          {step === 1 && !still && <Payment from={72} palette={CHIPS.red} />}
          {step === 3 && !still && <Payment from={174} palette={CHIPS.green} />}
          {step >= 2 && <Paid x={48} still={still} />}
          {step >= 4 && <Paid x={252} still={still} />}

          {step >= 5 && (
            <motion.circle
              cx={150}
              cy={70}
              fill="none"
              stroke={NEON}
              strokeWidth={2}
              initial={still ? false : { r: 22, opacity: 1 }}
              animate={{ r: still ? 29 : 46, opacity: still ? 0.6 : 0 }}
              transition={{ duration: 1, ease: "easeOut" }}
            />
          )}
        </>
      )}
    </DemoFrame>
  );
}
