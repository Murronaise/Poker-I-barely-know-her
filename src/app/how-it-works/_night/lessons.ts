// The cards on the How it works table, ace to king. What each lesson says, and when in its film it says it, is in
// films.json: every line should match what the app really does. The films are in public/vault/how: <clip>.mp4 is the
// few seconds on the card, and play/<clip>.mp4 is the whole lesson.

import films from "./films.json";

export type Lesson = {
  /** Also its address: /how-it-works#omaha-rules opens that one. Links around the app use these, so keep them. */
  id: string;
  title: string;
  who: "Start here" | "Everyone" | "Host" | "New to it";
  clip: keyof typeof films;
};

export const LESSONS: Lesson[] = [
  { id: "night", title: "A whole night", who: "Start here", clip: "night" },
  { id: "vote", title: "Say you’re in", who: "Everyone", clip: "polls" },
  { id: "phone", title: "On your phone", who: "Everyone", clip: "seat" },
  { id: "hand", title: "The hand helper", who: "Everyone", clip: "hand" },
  { id: "count", title: "Count your chips", who: "Everyone", clip: "count" },
  { id: "settle", title: "Settle up", who: "Everyone", clip: "settle" },
  { id: "brag", title: "Brag about it", who: "Everyone", clip: "brag" },
  { id: "setup", title: "Set up a game", who: "Host", clip: "setup" },
  { id: "table", title: "Run the table", who: "Host", clip: "table" },
  { id: "omaha-rules", title: "Omaha", who: "New to it", clip: "omaha" },
  { id: "ranks", title: "What beats what", who: "New to it", clip: "beats" },
  { id: "tournament", title: "Tournaments", who: "Host", clip: "cup" },
  { id: "who-won", title: "Who won it?", who: "Host", clip: "keep" },
  // Not on the table: it opens from Quick answers.
  { id: "holdem", title: "Hold’em", who: "New to it", clip: "holdem" },
];

/** The ones dealt onto the table: one suit, ace to king. */
export const DEALT = LESSONS.slice(0, 13);

/** The one after it, round and round. Hold’em isn’t on the table, so it goes to what beats what. */
export const after = (l: Lesson) => DEALT[l.id === "holdem" ? 10 : (DEALT.indexOf(l) + 1) % DEALT.length];

/** Each step of a lesson: when it starts in the film, when the next one does (or the end), and what to say. */
export const stepsOf = (l: Lesson) => {
  const { secs, steps } = films[l.clip];
  return steps.map(([from, say], i) => ({ from: Number(from), to: Number(steps[i + 1]?.[0] ?? secs), say: String(say) }));
};
