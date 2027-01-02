// The guides on the How it works table. Each suit is a group, and its guides run from the ace. What each lesson says, and when in its film it says it, is in
// films.json: every line should match what the app really does. The films are in public/vault/how: <clip>.mp4 is the
// few seconds on the card, and play/<clip>.mp4 is the whole lesson.

import films from "./films.json";

export type Lesson = {
  /** Also its address: /how-it-works#omaha-rules opens that one. Links around the app use these, so keep them. */
  id: string;
  title: string;
  /** Under the title: what it's about, in two or three words. */
  about: string;
  clip: keyof typeof films;
};

export type Group = { id: string; suit: string; title: string; about: string; lessons: Lesson[] };

export const GROUPS: Group[] = [
  {
    id: "learn", suit: "♠", title: "Learn poker", about: "New to cards? Start here",
    lessons: [
      { id: "holdem", title: "Play Hold’em", about: "Two cards each", clip: "holdem" },
      { id: "omaha-rules", title: "Play Omaha", about: "Four cards each", clip: "omaha" },
      { id: "betting", title: "How to bet", about: "Call, raise, fold", clip: "bet" },
      { id: "ranks", title: "What beats what", about: "Every hand", clip: "beats" },
      { id: "hand", title: "The hand helper", about: "Your chance", clip: "hand" },
    ],
  },
  {
    id: "your-night", suit: "♥", title: "Your night", about: "For everyone who plays",
    lessons: [
      { id: "night", title: "A whole night", about: "From the vote to paying up", clip: "night" },
      { id: "vote", title: "Say you’re in", about: "Voting", clip: "polls" },
      { id: "phone", title: "On your phone", about: "Your seat", clip: "seat" },
      { id: "count", title: "Count your chips", about: "Cashing out", clip: "count" },
      { id: "settle", title: "Settle up", about: "Who pays who", clip: "settle" },
      { id: "brag", title: "Brag about it", about: "Leaderboards", clip: "brag" },
    ],
  },
  {
    id: "host", suit: "♣", title: "Be the host", about: "Running the game",
    lessons: [
      { id: "setup", title: "Set up a game", about: "Players, buy-in, seats", clip: "setup" },
      { id: "table", title: "Run the table", about: "Rebuys, busts", clip: "table" },
      { id: "who-won", title: "Who won it?", about: "Check a hand", clip: "keep" },
      { id: "side-pots", title: "Side pots", about: "An all-in hand", clip: "pots" },
      { id: "food", title: "Split the food", about: "Share the bill", clip: "food" },
      { id: "fix", title: "Fix a mistake", about: "Undo a tap", clip: "fix" },
    ],
  },
  {
    id: "mix", suit: "♦", title: "Mix it up", about: "Other ways to play",
    lessons: [
      { id: "tournament", title: "Tournaments", about: "Last one with chips wins", clip: "cup" },
      { id: "points", title: "Points nights", about: "No money", clip: "points" },
      { id: "bomb-pots", title: "Bomb pots", about: "One big hand", clip: "bomb" },
    ],
  },
];

export const LESSONS: Lesson[] = GROUPS.flatMap((g) => g.lessons);

/** Which group an address is in: a group's own, or one of its guides'. */
export const groupOf = (id: string) => GROUPS.find((g) => g.id === id || g.lessons.some((l) => l.id === id));

/** The one after it, round and round through every group. */
export const after = (l: Lesson) => LESSONS[(LESSONS.indexOf(l) + 1) % LESSONS.length];

/** Each step of a lesson: when it starts in the film, when the next one does (or the end), and what to say. */
export const stepsOf = (l: Lesson) => {
  const { secs, steps } = films[l.clip];
  return steps.map(([from, say], i) => ({ from: Number(from), to: Number(steps[i + 1]?.[0] ?? secs), say: String(say) }));
};
