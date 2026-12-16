"use client";

// The live table: buy-ins, a rebuy, a bust-out and the blinds going up.

import { motion } from "framer-motion";
import { CHIPS, ChipColumn, DemoFrame, Label, Pop, Tap, NEON, RED, WHITE } from "./shared";

const DURATIONS = [1600, 1000, 1500, 1700, 2400, 500];
const CAPTIONS = [
  "Everyone buys in as they sit down",
  "Max goes again…",
  "…one tap on Rebuy adds it",
  "Sam's out: one tap on Bust",
  "The blind timer moves on by itself",
];
const PLAYERS = [
  { name: "Jo", x: 55, palette: CHIPS.green },
  { name: "Max", x: 150, palette: CHIPS.cyan },
  { name: "Sam", x: 245, palette: CHIPS.gold },
];
const TIMES = ["12:00", "09:14", "06:40", "02:05", "15:00"];
const CLOCK_LEFT = [1, 0.75, 0.53, 0.17, 1];

export default function LiveTableDemo() {
  return (
    <DemoFrame
      label="Animation: three players buy in, one rebuys and their chip stack grows, another busts out, and the blind timer moves to the next level."
      durations={DURATIONS}
      captions={CAPTIONS}
    >
      {(step, still) => {
        const rebought = step >= 2;
        const bust = step >= 3;
        const nextLevel = step >= 4;
        const pot = rebought ? "£40" : "£30";
        return (
          <>
            <Label x={12} y={14} size={9} anchor="start" fill="rgba(250,250,250,0.55)">
              POT
            </Label>
            <Pop value={pot} still={still}>
              <Label x={12} y={36} size={22} anchor="start" fill={NEON}>
                {pot}
              </Label>
            </Pop>

            {/* Blind timer. */}
            <motion.rect
              x={170}
              y={4}
              width={118}
              height={40}
              rx={10}
              strokeWidth={1.5}
              initial={false}
              animate={{
                fill: nextLevel ? "rgba(57,255,20,0.16)" : "rgba(255,255,255,0.05)",
                stroke: nextLevel ? NEON : "rgba(255,255,255,0.18)",
              }}
            />
            <Label x={180} y={18} size={9} anchor="start" fill="rgba(250,250,250,0.55)">
              BLINDS
            </Label>
            <Pop value={nextLevel ? "20p/40p" : "10p/20p"} still={still}>
              <Label x={180} y={32} size={11} anchor="start">
                {nextLevel ? "20p/40p" : "10p/20p"}
              </Label>
            </Pop>
            <Label x={278} y={27} size={14} anchor="end" fill={step === 3 ? RED : WHITE}>
              {TIMES[step]}
            </Label>
            <rect x={180} y={37} width={98} height={3} rx={1.5} fill="rgba(255,255,255,0.12)" />
            <motion.rect
              x={180}
              y={37}
              height={3}
              rx={1.5}
              initial={false}
              animate={{ width: 98 * CLOCK_LEFT[step], fill: step === 3 ? RED : NEON }}
              transition={{ duration: still ? 0 : 0.8 }}
            />

            {PLAYERS.map((p) => {
              const again = p.name === "Max" && rebought;
              const out = p.name === "Sam" && bust;
              const amount = out ? "out" : again ? "£20" : "£10";
              return (
                <g key={p.name}>
                  <ellipse cx={p.x} cy={128} rx={34} ry={9} fill="rgba(57,255,20,0.07)" />
                  <ChipColumn
                    cx={p.x}
                    baseY={126}
                    count={again ? 8 : 4}
                    rx={20}
                    thickness={6}
                    palette={p.palette}
                    still={still}
                    scattered={out}
                  />
                  <motion.g initial={false} animate={{ opacity: out ? 0.45 : 1 }}>
                    <Label x={p.x} y={150} size={11}>
                      {p.name}
                    </Label>
                  </motion.g>
                  <Pop value={amount} still={still}>
                    <Label x={p.x} y={165} size={11} fill={out ? RED : "rgba(250,250,250,0.6)"}>
                      {amount}
                    </Label>
                  </Pop>
                </g>
              );
            })}

            {/* The host's buttons pop up over the player they're for. */}
            {step === 1 || step === 2 ? (
              <>
                <motion.g initial={still ? false : { y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                  <rect x={119} y={50} width={62} height={20} rx={7} fill={NEON} />
                  <Label x={150} y={64} size={10} fill="#0E1117">
                    + REBUY
                  </Label>
                </motion.g>
                {step === 1 && <Tap cx={150} cy={60} still={still} />}
              </>
            ) : null}
            {bust && (
              <>
                <motion.g
                  initial={still ? false : { scale: 2, rotate: -20, opacity: 0 }}
                  animate={{ scale: 1, rotate: -8, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 320, damping: 17 }}
                >
                  <rect x={217} y={76} width={56} height={24} rx={6} fill="#0E1117" stroke={RED} strokeWidth={2.5} />
                  <Label x={245} y={93} size={13} fill={RED}>
                    BUST
                  </Label>
                </motion.g>
                {step === 3 && <Tap cx={245} cy={88} still={still} />}
              </>
            )}
          </>
        );
      }}
    </DemoFrame>
  );
}
