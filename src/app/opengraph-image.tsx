import { ImageResponse } from "next/og";
import { DefaultCard, OG_CONTENT_TYPE, OG_SIZE, ogOptions } from "@/lib/og";

// Site-wide default link preview. Any route without its own
// opengraph-image inherits this one.
export const alt = "Poker Tracker: home poker games, results and leaderboards";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image() {
  return new ImageResponse(<DefaultCard />, await ogOptions());
}
