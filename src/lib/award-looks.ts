import type { AwardId } from "./awards";
import type { Neon } from "./neon";
import type { PictureName } from "./pictures";

/**
 * The picture and colour of each yearly and quarterly award, on its card and on
 * the pictures people share. Kept apart from awards.ts so that a page showing
 * them doesn't have to load all the sums.
 */
export const AWARD_LOOKS: Record<AwardId, { picture: PictureName; colour: Neon }> = {
  "biggest-winner": { picture: "cup", colour: "yellow" },
  "season-champion": { picture: "belt", colour: "green" },
  "luckiest-night": { picture: "horseshoe", colour: "cyan" },
  "most-improved": { picture: "butterfly", colour: "green" },
  "iron-man": { picture: "ironman", colour: "blue" },
  "most-rebuys": { picture: "crown", colour: "orange" },
  "comeback-kid": { picture: "kid", colour: "purple" },
  "felt-collector": { picture: "bust", colour: "red" },
  "quarter-champion": { picture: "belt", colour: "green" },
};

/** An award's figure as its number and its unit: "+£39.01 a night" is "+£39.01" and "a night". */
export function splitStat(stat: string): { number: string; unit: string } {
  const space = stat.indexOf(" ");
  return space < 0 ? { number: stat, unit: "" } : { number: stat.slice(0, space), unit: stat.slice(space + 1) };
}
