/** The app's colours as "r,g,b", so each use picks its own strength: `rgba(${NEON.cyan}, 0.3)`. */
export const NEON = {
  green: "125,255,98",
  cyan: "232,201,143",
  yellow: "232,201,143",
  orange: "255,159,46",
  red: "255,111,97",
  purple: "192,132,252",
  blue: "96,165,250",
} as const;

export type Neon = keyof typeof NEON;
