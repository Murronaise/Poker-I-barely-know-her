"use client";

// Locking in: yeses tick up to four, the morning check runs, the padlock shuts.

import { motion } from "framer-motion";
import { Avatar, DemoFrame, Label, Pop, NEON } from "./shared";

const DURATIONS = [1000, 650, 650, 650, 900, 1600, 2600, 500];
const CAPTIONS = [
  "A night needs 4 people to say Yes",
  "1 of 4",
  "2 of 4",
  "3 of 4",
  "That's enough",
  "Each morning the app checks the week ahead",
  "Locked in. Nobody had to press a thing",
];
const PLAYERS = ["J", "M", "S", "A"];
const BURST = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6);

export default function LockInDemo() {
  return (
    <DemoFrame
      label="Animation: four players say Yes to a Saturday three days away, the morning check runs, and a padlock closes on the night."
      durations={DURATIONS}
      captions={CAPTIONS}
    >
      {(step, still) => {
        const yeses = Math.min(4, step);
        const locked = step >= 6;
        return (
          <>
            {/* Sparks around the night as it locks. */}
            {locked && !still &&
              BURST.map((angle, i) => (
                <motion.circle
                  key={angle}
                  r={i % 2 === 0 ? 2.8 : 1.8}
                  fill={NEON}
                  initial={{ cx: 150 + Math.cos(angle) * 60, cy: 46 + Math.sin(angle) * 34, opacity: 1 }}
                  animate={{ cx: 150 + Math.cos(angle) * 122, cy: 46 + Math.sin(angle) * 66, opacity: 0 }}
                  transition={{ duration: 0.9, ease: "easeOut" }}
                />
              ))}

            <motion.g
              initial={false}
              animate={{ scale: locked ? [1, 1.07, 1] : 1 }}
              transition={{ duration: still ? 0 : 0.45 }}
            >
              <motion.rect
                x={80}
                y={6}
                width={140}
                height={80}
                rx={14}
                strokeWidth={2}
                initial={false}
                animate={{
                  fill: locked ? "rgba(57,255,20,0.18)" : "rgba(255,255,255,0.05)",
                  stroke: locked ? NEON : "rgba(255,255,255,0.22)",
                }}
                style={{ filter: locked ? "drop-shadow(0 0 10px rgba(57,255,20,0.55))" : "none" }}
              />
              <Label x={136} y={24} size={9} fill="rgba(250,250,250,0.55)">
                SATURDAY
              </Label>
              <Label x={136} y={56} size={30}>
                19
              </Label>
              <Label x={136} y={74} size={9} fill="rgba(250,250,250,0.55)">
                3 days away
              </Label>

              {/* Padlock: the shackle drops shut. */}
              <motion.path
                d="M186 40 v-7 a8 8 0 0 1 16 0 v7"
                fill="none"
                strokeWidth={3.5}
                strokeLinecap="round"
                initial={false}
                animate={{ y: locked ? 3 : -5, stroke: locked ? NEON : "rgba(255,255,255,0.45)" }}
                transition={still ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 14 }}
              />
              <motion.rect
                x={182}
                y={42}
                width={24}
                height={20}
                rx={4}
                initial={false}
                animate={{ fill: locked ? NEON : "rgba(255,255,255,0.45)" }}
              />
              <circle cx={194} cy={50} r={2.5} fill="#0E1117" />
              <rect x={193} y={51} width={2} height={5} fill="#0E1117" />
            </motion.g>

            {/* The daily check: a sun comes up beside the night. */}
            {step >= 5 && (
              <motion.g initial={still ? false : { y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                <motion.g
                  initial={false}
                  animate={{ rotate: still ? 0 : 90 }}
                  transition={{ duration: 3, ease: "linear" }}
                >
                  {BURST.filter((_, i) => i % 3 !== 1).map((angle) => (
                    <line
                      key={angle}
                      x1={40 + Math.cos(angle) * 12}
                      y1={38 + Math.sin(angle) * 12}
                      x2={40 + Math.cos(angle) * 17}
                      y2={38 + Math.sin(angle) * 17}
                      stroke="#facc15"
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                  ))}
                  <circle cx={40} cy={38} r={8} fill="#facc15" />
                </motion.g>
                <Label x={40} y={68} size={9} fill="#facc15">
                  Morning
                </Label>
                <Label x={40} y={79} size={9} fill="#facc15">
                  check
                </Label>
              </motion.g>
            )}

            {PLAYERS.map((initial, i) => {
              const cx = 90 + i * 40;
              const inNow = yeses > i;
              return (
                <g key={initial}>
                  <Avatar cx={cx} cy={112} initial={inNow ? initial : ""} />
                  {inNow && (
                    <motion.g
                      initial={still ? false : { y: 26, scale: 0.4, opacity: 0 }}
                      animate={{ y: 0, scale: 1, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 380, damping: 18 }}
                    >
                      <Avatar cx={cx} cy={112} initial={initial} colour={NEON} />
                    </motion.g>
                  )}
                </g>
              );
            })}

            {locked ? (
              <motion.g
                initial={still ? false : { scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 320, damping: 14 }}
              >
                <rect x={94} y={138} width={112} height={26} rx={13} fill={NEON} />
                <Label x={150} y={156} size={14} fill="#0E1117">
                  GAME ON
                </Label>
              </motion.g>
            ) : (
              <Pop value={String(yeses)} still={still}>
                <Label x={150} y={156} size={14} fill={yeses === 4 ? NEON : "rgba(250,250,250,0.75)"}>
                  {yeses} / 4 yes
                </Label>
              </Pop>
            )}
          </>
        );
      }}
    </DemoFrame>
  );
}
