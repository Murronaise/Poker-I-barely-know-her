"use client";

// Stats: tonight's pot drops onto the chart and the leaderboard reshuffles.

import { motion } from "framer-motion";
import { CHIPS, ChipColumn, DemoFrame, Label, Pop, NEON, RED } from "./shared";

const DURATIONS = [1700, 1500, 1400, 2400, 500];
const CAPTIONS = [
  "Every finished night feeds the numbers",
  "Tonight's game is saved…",
  "…and the leaderboard reshuffles",
  "Max takes top spot",
];
const NIGHTS = [
  { label: "Sep", chips: 6 },
  { label: "Oct", chips: 9 },
  { label: "Nov", chips: 7 },
];
const RANK_Y = [28, 64, 100];
/** Each player's place and running total, before and after tonight. */
const BOARD = [
  { name: "Jo", before: { rank: 0, total: "+£42" }, after: { rank: 1, total: "+£31" } },
  { name: "Max", before: { rank: 1, total: "+£30" }, after: { rank: 0, total: "+£58" } },
  { name: "Sam", before: { rank: 2, total: "−£12" }, after: { rank: 2, total: "−£29" } },
];

export default function StatsDemo() {
  return (
    <DemoFrame
      label="Animation: a new night's pot drops onto a chart of chip stacks, and the leaderboard reorders so a different player is top."
      durations={DURATIONS}
      captions={CAPTIONS}
    >
      {(step, still) => {
        const saved = step >= 1;
        const moved = step >= 2;
        return (
          <>
            <Label x={64} y={14} size={9} fill="rgba(250,250,250,0.55)">
              POT PER NIGHT
            </Label>
            <line x1={6} y1={146} x2={128} y2={146} stroke="rgba(255,255,255,0.18)" />
            {NIGHTS.map((n, i) => (
              <g key={n.label}>
                <ChipColumn cx={22 + i * 30} baseY={140} count={n.chips} rx={12} thickness={6} palette={CHIPS.green} still={still} />
                <Label x={22 + i * 30} y={160} size={9} fill="rgba(250,250,250,0.55)">
                  {n.label}
                </Label>
              </g>
            ))}
            {saved && (
              <>
                <ChipColumn cx={112} baseY={140} count={13} rx={12} thickness={6} palette={CHIPS.gold} still={still} />
                <Label x={112} y={160} size={9} fill="#fbbf24">
                  Dec
                </Label>
              </>
            )}

            <Label x={220} y={14} size={9} fill="rgba(250,250,250,0.55)">
              RICH LIST
            </Label>
            {BOARD.map((p) => {
              const now = moved ? p.after : p.before;
              const top = now.rank === 0;
              return (
                <motion.g
                  key={p.name}
                  initial={false}
                  animate={{ y: RANK_Y[now.rank] }}
                  transition={still ? { duration: 0 } : { type: "spring", stiffness: 170, damping: 19 }}
                >
                  <motion.rect
                    x={144}
                    width={150}
                    height={30}
                    rx={9}
                    strokeWidth={1.5}
                    initial={false}
                    animate={{
                      fill: top ? "rgba(251,191,36,0.14)" : "rgba(255,255,255,0.05)",
                      stroke: top ? "#fbbf24" : "rgba(255,255,255,0.14)",
                    }}
                  />
                  <Label x={157} y={19} size={11} fill={top ? "#fbbf24" : "rgba(250,250,250,0.55)"}>
                    {now.rank + 1}
                  </Label>
                  <Label x={172} y={19} size={11} anchor="start">
                    {p.name}
                  </Label>
                  <Pop value={now.total} still={still}>
                    <Label x={284} y={19} size={11} anchor="end" fill={now.total.startsWith("+") ? NEON : RED}>
                      {now.total}
                    </Label>
                  </Pop>
                </motion.g>
              );
            })}
          </>
        );
      }}
    </DemoFrame>
  );
}
