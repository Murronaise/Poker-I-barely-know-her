"use client";

// Voting: tap a night, say Yes, and watch everyone else's answers fill in.

import { motion } from "framer-motion";
import { Avatar, DemoFrame, Label, Pop, Tap, NEON, RED, WHITE, YELLOW } from "./shared";

const DURATIONS = [1100, 1100, 1300, 850, 850, 850, 2400, 500];
const CAPTIONS = [
  "Fridays and Saturdays are up for grabs",
  "Tap a night…",
  "…and say Yes",
  "Everyone else does the same",
  "Everyone else does the same",
  "Everyone else does the same",
  "Green: in · Yellow: maybe · Red: no",
];

const DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const SATURDAY = 5;
const PLAYERS = [
  { initial: "Y", name: "You", colour: NEON, from: 2 },
  { initial: "J", name: "Jo", colour: NEON, from: 3 },
  { initial: "M", name: "Max", colour: YELLOW, from: 4 },
  { initial: "S", name: "Sam", colour: RED, from: 5 },
  { initial: "A", name: "Ali", colour: NEON, from: Infinity },
];
const CHOICES = ["Yes", "Maybe", "Can't"];

const cellX = (i: number) => 6 + i * 42;

export default function VotingDemo() {
  return (
    <DemoFrame
      label="Animation: tapping a Saturday on the calendar, voting Yes, then other players' answers appearing in green, yellow and red."
      durations={DURATIONS}
      captions={CAPTIONS}
    >
      {(step, still) => {
        const yeses = PLAYERS.filter((p) => p.colour === NEON && step >= p.from).length;
        const satX = cellX(SATURDAY);
        return (
          <>
            {DAYS.map((day, i) => {
              const open = i === 4 || i === SATURDAY;
              const picked = i === SATURDAY && step >= 1;
              const voted = i === SATURDAY && yeses > 0;
              return (
                <g key={day} opacity={open ? 1 : 0.35}>
                  <motion.rect
                    x={cellX(i)}
                    y={6}
                    width={36}
                    height={54}
                    rx={8}
                    strokeWidth={2}
                    initial={false}
                    animate={{
                      fill: voted ? "rgba(57,255,20,0.18)" : "rgba(255,255,255,0.05)",
                      stroke: voted
                        ? NEON
                        : picked
                          ? "rgba(255,255,255,0.8)"
                          : open
                            ? "rgba(255,255,255,0.25)"
                            : "rgba(255,255,255,0.1)",
                    }}
                  />
                  <Label x={cellX(i) + 18} y={19} size={9} fill="rgba(250,250,250,0.55)">
                    {day}
                  </Label>
                  <Label x={cellX(i) + 18} y={39} size={15}>
                    {14 + i}
                  </Label>
                </g>
              );
            })}
            {yeses > 0 && (
              <Pop value={String(yeses)} still={still}>
                <Label x={satX + 18} y={53} size={9} fill={NEON}>
                  {yeses} yes
                </Label>
              </Pop>
            )}
            {step === 1 && <Tap cx={satX + 18} cy={33} still={still} />}

            {/* The vote choices slide up once a night is picked. */}
            {step >= 1 && (
              <motion.g
                initial={still ? false : { y: 14, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
              >
                {CHOICES.map((choice, i) => {
                  const chosen = i === 0 && step >= 2;
                  return (
                    <g key={choice}>
                      <motion.rect
                        x={14 + i * 93}
                        y={72}
                        width={86}
                        height={28}
                        rx={9}
                        strokeWidth={1.5}
                        initial={false}
                        animate={{
                          fill: chosen ? NEON : "rgba(255,255,255,0.05)",
                          stroke: chosen ? NEON : "rgba(255,255,255,0.18)",
                        }}
                      />
                      <Label x={57 + i * 93} y={90} size={11} fill={chosen ? "#0E1117" : WHITE}>
                        {choice}
                      </Label>
                    </g>
                  );
                })}
              </motion.g>
            )}
            {step === 2 && <Tap cx={57} cy={86} still={still} />}

            {PLAYERS.map((p, i) => {
              const cx = 58 + i * 46;
              const answered = step >= p.from;
              return (
                <motion.g
                  key={p.name}
                  initial={false}
                  animate={{ scale: answered ? [1, 1.22, 1] : 1 }}
                  transition={{ duration: still ? 0 : 0.4 }}
                >
                  <Avatar cx={cx} cy={130} initial={p.initial} colour={answered ? p.colour : undefined} />
                  <Label x={cx} y={160} size={9} fill="rgba(250,250,250,0.55)">
                    {p.name}
                  </Label>
                </motion.g>
              );
            })}
          </>
        );
      }}
    </DemoFrame>
  );
}
