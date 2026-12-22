// The made-up Friday the page follows. What you tap at the table shows on
// "your phone" further down, so both read from here.

export type Act = "rebuy" | "bust";

export type Night = {
  /** What the host has done, oldest first, so Undo takes back the last one. */
  log: Act[];
  /** The news on everyone's phone, newest first. */
  news: { id: number; text: string }[];
  blinds: string;
};

export type Move = { act: Act } | { undo: true } | { blinds: string };

export const BUY_IN = 25;
export const PLAYERS = ["Jo", "Max", "Sam", "You"] as const;
export const LEVELS = ["10p / 20p", "20p / 40p", "30p / 60p"];

const NEWS: Record<Act, string> = { rebuy: `Max rebought +£${BUY_IN}`, bust: "Sam busted out" };

export const START: Night = {
  log: [],
  news: [`Blinds are ${LEVELS[0]}`, `Everyone is in for £${BUY_IN}`, "Game on"].map((text, id) => ({ id: -id, text })),
  blinds: LEVELS[0],
};

const post = (night: Night, text: string): Night => ({
  ...night,
  news: [{ id: night.news[0].id + 1, text }, ...night.news],
});

export function nextNight(night: Night, move: Move): Night {
  if ("act" in move) {
    // Sam can only bust once.
    if (move.act === "bust" && night.log.includes("bust")) return night;
    return post({ ...night, log: [...night.log, move.act] }, NEWS[move.act]);
  }
  if ("blinds" in move) return post({ ...night, blinds: move.blinds }, `Blinds up to ${move.blinds}`);
  const last = night.log.at(-1);
  if (!last) return night;
  const gone = night.news.find((n) => n.text === NEWS[last]);
  return { ...night, log: night.log.slice(0, -1), news: night.news.filter((n) => n !== gone) };
}

export function tableNow({ log }: Night) {
  const rebuys = log.filter((a) => a === "rebuy").length;
  const samOut = log.includes("bust");
  return { rebuys, samOut, pot: (PLAYERS.length + rebuys) * BUY_IN, stillIn: PLAYERS.length - (samOut ? 1 : 0) };
}

/** How Friday finished: one rebuy, so £125 in and £125 out. */
export const RESULTS = { Jo: -15, Sam: -25, Max: 12, You: 28 };

/** The leaderboard before Friday, Friday itself, then two more nights to play. */
export const BEFORE = { Max: 31, Jo: 22, You: -4, Sam: -9 };
export const NIGHTS = [RESULTS, { Max: -18, Jo: 26, You: 5, Sam: -13 }, { Max: -6, Jo: -21, You: -15, Sam: 42 }];
