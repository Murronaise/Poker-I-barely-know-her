import type { PictureName } from "./pictures";

/** How the basement on Home's next game card is dressed today. UTC is close enough: it only decides which picture. */
export function seasonRoom(now: Date): PictureName {
  const month = now.getUTCMonth() + 1;
  const day = now.getUTCDate();
  if ((month === 12 && day >= 30) || (month === 1 && day === 1)) return "room-newyear";
  if (month === 12) return "room-xmas";
  if (month === 10 && day >= 24) return "room-spooky";
  if (month >= 6 && month <= 8) return "room-summer";
  return "room-plain";
}
