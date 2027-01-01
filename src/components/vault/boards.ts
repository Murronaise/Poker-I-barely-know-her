import { AWARDS, type AwardSlug } from "@/lib/award-list";

/** The object each leaderboard is known by, in the order the boards are listed. */
const OBJECTS = ["printer", "league", "cup", "lens", "slots", "hedge", "loaf", "meter", "heater", "patch", "lazarus", "iced", "house", "pit", "ladder", "gremlin", "chair", "jolt"];
const SLUGS = Object.keys(AWARDS);

export const boardPicture = (slug: AwardSlug | string) => `/vault/boards/${OBJECTS[SLUGS.indexOf(slug)] ?? "points"}.webp`;
