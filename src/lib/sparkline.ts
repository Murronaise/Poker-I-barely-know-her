// Pure helpers for the sparkline trends shown on player cards and Home.
// Kept free of React so the rules can be unit-tested directly.

/** Trends with fewer points than this are left as they are, not padded. */
const MIN_POINTS_TO_PAD = 3;
/** Multi-session trends are padded with leading zeros to this many points. */
const PAD_TO = 6;

/**
 * Pads a running trend to a fixed length so 3+ session sparklines share one
 * shape. 1-2 session players are NOT padded: leading zeros would invent
 * sessions that never happened and draw a misleading wedge.
 */
export function padSparklineTrend(trend: number[]): number[] {
  const out = [...trend];
  if (out.length < MIN_POINTS_TO_PAD) return out;
  while (out.length < PAD_TO) out.unshift(0);
  return out;
}

/**
 * What to draw for a given trend:
 * - "none": no data, draw nothing
 * - "dot":  one point, draw a single mark (no direction to show)
 * - "line": two points, a plain line with no filled area
 * - "area": three or more points, the full line with its filled area
 */
export type SparklineMode = "none" | "dot" | "line" | "area";

export function sparklineMode(data: number[] | null | undefined): SparklineMode {
  if (!data || data.length === 0) return "none";
  if (data.length === 1) return "dot";
  if (data.length === 2) return "line";
  return "area";
}
