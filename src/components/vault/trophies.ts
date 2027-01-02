import type { PictureName } from "@/lib/pictures";

/** An achievement's own object: on its own (for lists), or large on the lit stand (for TrophyStage). */
export const trophyPicture = (picture: PictureName, size: "small" | "big" = "small") => `/vault/trophies/${size === "big" ? "big-" : ""}${picture}.webp`;

/** They all stand on the bottom edge of their pictures, for the stands. In a list the short ones looked low, so this lifts them: % of the picture's height. */
const SHORT: Partial<Record<PictureName, number>> = { shirt: 18.5, highfive: 18, whale: 15, bubbly: 14, rabbit: 14, broom: 13, fryer: 9, pint: 9, cake: 6.5, skate: 6, fishtank: 5, burger: 4.5, boots: 4, duel: 4 };
export const inList = (picture: PictureName) => (SHORT[picture] ? { transform: `translateY(-${SHORT[picture]}%)` } : undefined);
