import { CURRENCIES, settingsHere } from "./groups/settings";
import type { PictureName } from "./pictures";

/** "Purple Patch" looks at each player's last this-many nights. */
export const FORM_WINDOW = 5;

export type AwardCard = {
  title: string;
  /** What it's for, then the joke. */
  line: string;
  picture: PictureName;
  /** Its colour, as "r,g,b". */
  rgb: string;
};

/**
 * Every award's name, words, picture and colour, by the leaderboard it comes
 * from. Home's award cards, the Leaderboards page and the yearly recap all
 * read this one list, so an award can't end up worded two ways.
 */
export const AWARDS = {
  "overall-leader": {
    title: "Money Printer",
    line: "Biggest lifetime profit. The Bank of England would like a word.",
    picture: "printer",
    rgb: "250,204,21",
  },
  "the-league": {
    title: "Top of the League",
    line: "A point for turning up, and one for everyone you finish above. Money can't buy it.",
    picture: "league",
    rgb: "167,139,250",
  },
  "the-silverware": {
    title: "Silverware",
    line: "Most tournaments won. Has asked about a cabinet with lights in it.",
    picture: "cup",
    rgb: "250,204,21",
  },
  "the-shark": {
    title: "Probably Cheating",
    line: "Highest win rate. Funny how they always wear long sleeves.",
    picture: "sleeve",
    rgb: "57,255,20",
  },
  "the-jackpot": {
    title: "Jackpot Night",
    line: "Biggest profit in a single night. Still hasn't bought a round.",
    picture: "slots",
    rgb: "250,204,21",
  },
  "the-hedge-fund": {
    title: "Hedge Fund",
    get line() {
      return `Best return on every ${CURRENCIES[settingsHere().currency].one} bought in. Should be running our pensions.`;
    },
    picture: "hedge",
    rgb: "57,255,20",
  },
  "the-bread-winner": {
    title: "Breadwinner",
    line: "Highest average profit per night. Puts food on the table, with our money.",
    picture: "loaf",
    rgb: "251,146,60",
  },
  "the-hourly": {
    title: "Meter's Running",
    line: "Most profit for every hour played. Dearer than a black cab.",
    picture: "meter",
    rgb: "34,211,238",
  },
  "the-heater": {
    title: "On a Heater",
    line: "Most winning nights in a row. Someone check the deck.",
    picture: "heater",
    rgb: "251,146,60",
  },
  "the-in-form": {
    title: "Purple Patch",
    line: `Most profit over their last ${FORM_WINDOW} nights. Past glories don't count here.`,
    picture: "patch",
    rgb: "192,132,252",
  },
  "the-lazarus": {
    title: "Lazarus",
    line: "Biggest climb back from their lowest point. Rose from the dead, wallet first.",
    picture: "lazarus",
    rgb: "148,163,184",
  },
  "the-rock": {
    title: "Ice in the Veins",
    line: "Smallest swings night to night. Results flatter than a pint left out overnight.",
    picture: "iced",
    rgb: "96,165,250",
  },
  "the-whale": {
    title: "Second Mortgage",
    line: "Most money bought in, all time. The bank manager is sweating.",
    picture: "house",
    rgb: "34,211,238",
  },
  "the-tank": {
    title: "Rock Bottom",
    line: "Worst loss in a single night. We don't talk about it.",
    picture: "pit",
    rgb: "248,113,113",
  },
  "the-cursed": {
    title: "Walked Under a Ladder",
    line: "Most losing nights in a row. Has tried turning their chair round.",
    picture: "ladder",
    rgb: "148,163,184",
  },
  "the-vacuum": {
    title: "Food Gremlin",
    line: "Most spent on food, all time. Came for the pizza, stayed for the pizza.",
    picture: "gremlin",
    rgb: "251,146,60",
  },
  "the-grinder": {
    title: "Part of the Furniture",
    line: "Most nights played. Their post gets delivered here now.",
    picture: "chair",
    rgb: "96,165,250",
  },
  "the-maniac": {
    title: "Cardiac Episode",
    line: "Biggest gap between best and worst night. Someone fetch the defibrillator.",
    picture: "jolt",
    rgb: "192,132,252",
  },
} as const satisfies Record<string, AwardCard>;

export type AwardSlug = keyof typeof AWARDS;
