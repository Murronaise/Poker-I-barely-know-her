// An answer tapped on the polls page while signed out, kept on this device until
// the player has logged in (see PollsCalendarClient and the log-in page).
//
// The answer is deliberately never put in a link: a link that votes by itself
// would vote for whoever opened it. The link back only carries the date, and the
// vote is only cast when that date matches the one saved here.

import type { RsvpResponse } from "@/lib/polls";

const KEY = "pt:signedOutVote";

/** Long enough to find a password, short enough not to surprise the next person on the phone. */
export const SIGNED_OUT_VOTE_MS = 60 * 60 * 1000;

export type SignedOutVote = {
  optionId: string;
  /** The night, YYYY-MM-DD. */
  date: string;
  response: RsvpResponse;
  /** When it was tapped (ms). */
  at: number;
};

type VoteStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const ANSWER_WORD: Record<RsvpResponse, string> = { yes: "Yes", maybe: "Maybe", no: "No" };

function deviceStorage(): VoteStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // blocked by the browser
  }
}

function isRealDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function isAnswer(value: unknown): value is RsvpResponse {
  return typeof value === "string" && Object.hasOwn(ANSWER_WORD, value);
}

/** False if the browser wouldn't keep it. They can still log in; they'd just have to tap again. */
export function saveSignedOutVote(
  vote: Omit<SignedOutVote, "at">,
  now = Date.now(),
  storage: VoteStorage | null = deviceStorage(),
): boolean {
  try {
    if (!storage) return false;
    storage.setItem(KEY, JSON.stringify({ ...vote, at: now }));
    return true;
  } catch {
    return false;
  }
}

export function clearSignedOutVote(storage: VoteStorage | null = deviceStorage()): void {
  try {
    storage?.removeItem(KEY);
  } catch {
    // Blocked: nothing was kept in the first place.
  }
}

/** The saved answer, or null. Anything too old or malformed is thrown away. */
export function readSignedOutVote(
  now = Date.now(),
  storage: VoteStorage | null = deviceStorage(),
): SignedOutVote | null {
  let raw: string | null = null;
  try {
    raw = storage?.getItem(KEY) ?? null;
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Record<keyof SignedOutVote, unknown>> | null;
    if (
      v &&
      typeof v.optionId === "string" &&
      v.optionId !== "" &&
      isRealDate(v.date) &&
      isAnswer(v.response) &&
      typeof v.at === "number" &&
      Math.abs(now - v.at) < SIGNED_OUT_VOTE_MS
    ) {
      return { optionId: v.optionId, date: v.date, response: v.response, at: v.at };
    }
  } catch {
    // Not ours, or cut short: fall through and clear it.
  }
  clearSignedOutVote(storage);
  return null;
}

/** Where to go once logged in. Only the date travels in the link, never the answer. */
export function signedOutVotePath(vote: Pick<SignedOutVote, "date">): string {
  return `/games/poll?date=${vote.date}`;
}

/** The saved answer this log-in is for: one that matches `next`, or any when there's no `next` (an emailed link). */
export function signedOutVoteFor(
  next: string | null,
  now = Date.now(),
  storage: VoteStorage | null = deviceStorage(),
): SignedOutVote | null {
  const vote = readSignedOutVote(now, storage);
  return vote && (!next || next === signedOutVotePath(vote)) ? vote : null;
}

/** "Yes for Friday 8 January" */
export function describeSignedOutVote(vote: Pick<SignedOutVote, "date" | "response">): string {
  const day = new Date(`${vote.date}T12:00:00Z`)
    .toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
    .replace(",", "");
  return `${ANSWER_WORD[vote.response]} for ${day}`;
}
