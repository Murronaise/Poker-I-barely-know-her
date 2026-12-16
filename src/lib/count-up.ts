// Count-up maths for stat numbers (AN3). Pure functions, no React, so the
// timing and the formatting can be unit-tested.
//
// The count-up works on the text a page already formats (formatMoney /
// formatCurrency / String(n) / toFixed), not on raw numbers. So the final
// frame is exactly that text, character for character, and no page has to
// re-do its own formatting. Only the single number inside the text moves:
//
//   "+£75.00"  -> "+£0.00" ... "+£75.00"
//   "−£2,525.00" -> "−£0.00" ... "−£2,525.00"   (the sign stays, the amount counts)
//   "8.5"      -> "0.0" ... "8.5"
//   "3 nights" -> "0 nights" ... "3 nights"
//
// Text with no number, or with more than one (a duration like "4h 12m", a
// date like "12 Dec 2026"), is not animated: it shows as it is.

/** Length of the count-up, shared by every stat number so the feel matches. */
export const COUNT_UP_MS = 800;

export type CountableText = {
  /** Everything before the number, e.g. "+£", "−£", "#", "". */
  prefix: string;
  /** Everything after the number, e.g. "%", " nights", "/ game", "". */
  suffix: string;
  /** The number itself, as a plain JS number. */
  target: number;
  /** Decimal places the page shows (2 for "£25.00", 0 for "3"). */
  decimals: number;
  /** True when the page shows thousands separators ("2,525"). */
  grouped: boolean;
};

// "2,525.00", "1,234", "8.5", "42" — but not the "2" inside "2026-Q4".
const NUMBER_RUN = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;

/**
 * Splits text into prefix / number / suffix. Returns null unless the text has
 * exactly one number, so anything we can't count cleanly is left alone.
 */
export function parseCountable(text: string): CountableText | null {
  const runs = [...text.matchAll(NUMBER_RUN)];
  if (runs.length !== 1) return null;

  const run = runs[0][0];
  const index = runs[0].index ?? 0;
  const target = Number(run.replace(/,/g, ""));
  if (!Number.isFinite(target)) return null;

  const dot = run.indexOf(".");
  return {
    prefix: text.slice(0, index),
    suffix: text.slice(index + run.length),
    target,
    decimals: dot === -1 ? 0 : run.length - dot - 1,
    grouped: run.includes(","),
  };
}

const formatters = new Map<string, Intl.NumberFormat>();

/**
 * en-GB number formatting with the same decimals and grouping as the target.
 * The same locale formatMoney uses, so a frame looks like the final text.
 */
function formatterFor(decimals: number, grouped: boolean): Intl.NumberFormat {
  const key = `${decimals}|${grouped}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-GB", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: grouped,
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/** One animation frame: the text with `magnitude` in place of the number. */
export function countFrame(parsed: CountableText, magnitude: number): string {
  const shown = Math.round(Math.abs(magnitude) * 10 ** parsed.decimals);
  // A frame that rounds to zero shows no sign, as formatMoney does for £0.00.
  const prefix = shown === 0 ? parsed.prefix.replace(/^[+−-]/, "") : parsed.prefix;
  const body = formatterFor(parsed.decimals, parsed.grouped).format(Math.abs(magnitude));
  return `${prefix}${body}${parsed.suffix}`;
}

/**
 * Whether a number can count up without the reader first seeing its final
 * value and then watching it drop to zero. A mount that happens in the browser
 * (moving between pages, data arriving) is always clean: nothing has been
 * painted yet. Server HTML that React is only now hydrating has already been
 * on screen unless it's still below the fold.
 */
export function canCountUp({
  mountedInBrowser,
  top,
  viewportHeight,
}: {
  mountedInBrowser: boolean;
  /** The number's distance from the top of the viewport, in px. */
  top: number;
  viewportHeight: number;
}): boolean {
  return mountedInBrowser || top >= viewportHeight;
}

/** Ease-out (fast start, gentle landing). Input and output both run 0 to 1. */
export function easeOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - (1 - clamped) ** 3;
}
