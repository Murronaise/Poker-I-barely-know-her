import type { PictureName } from "@/lib/pictures";

/** An achievement's own object: on its own (for lists), or large on the lit stand (for TrophyStage). */
export const trophyPicture = (picture: PictureName, size: "small" | "big" = "small") => `/vault/trophies/${size === "big" ? "big-" : ""}${picture}.webp`;
