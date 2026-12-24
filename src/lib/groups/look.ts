// A group's colour and emblem: what its card, its doors and its place in the switcher look like.

export const COLOURS = {
  green: { name: "Green", f1: "#1f7a4a", f2: "#0b3d25", f3: "#07281a", art: "g" },
  blue: { name: "Blue", f1: "#2363a8", f2: "#10335f", f3: "#0a2140", art: "b" },
  red: { name: "Red", f1: "#a3323b", f2: "#5a151d", f3: "#380c12", art: "r" },
  purple: { name: "Purple", f1: "#7440b0", f2: "#3b1c66", f3: "#251042", art: "p" },
  grey: { name: "Grey", f1: "#475262", f2: "#232b37", f3: "#161c25", art: "k" },
} as const;
export type Colour = keyof typeof COLOURS;

export const EMBLEMS = { spade: "Spade", heart: "Heart", diamond: "Diamond", club: "Club", crown: "Crown", horseshoe: "Horseshoe" } as const;
export type Emblem = keyof typeof EMBLEMS;

export type Look = { colour: Colour; emblem: Emblem };

export const isColour = (v: unknown): v is Colour => typeof v === "string" && Object.hasOwn(COLOURS, v);
export const isEmblem = (v: unknown): v is Emblem => typeof v === "string" && Object.hasOwn(EMBLEMS, v);

/** Anything unknown is the first group's green spade. */
export const lookOf = (raw: { colour?: unknown; emblem?: unknown } | null | undefined): Look => ({
  colour: isColour(raw?.colour) ? raw.colour : "green",
  emblem: isEmblem(raw?.emblem) ? raw.emblem : "spade",
});

export const emblemPicture = (e: Emblem) => `/pictures/groups/${e}.webp`;
export const doorPicture = (c: Colour) => `/pictures/groups/door-${COLOURS[c].art}.webp`;
export const seatPicture = (c: Colour) => `/pictures/groups/seat-${COLOURS[c].art}.webp`;
export const laidPicture = (c: Colour) => `/pictures/groups/laid-${COLOURS[c].art}.webp`;
