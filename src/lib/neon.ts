/** The app's neon colours as "r,g,b", so each use picks its own strength: `rgba(${NEON.cyan}, 0.3)`. */
export const NEON = {
  green: "57,255,20",
  cyan: "34,211,238",
  yellow: "250,204,21",
  orange: "251,146,60",
  red: "248,113,113",
  purple: "192,132,252",
  blue: "96,165,250",
} as const;

export type Neon = keyof typeof NEON;
