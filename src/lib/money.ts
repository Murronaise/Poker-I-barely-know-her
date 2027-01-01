// One place for how money is shown. Everything user-visible (UI, toasts,
// share/WhatsApp text) goes through these so negatives, signs and thousands
// separators look the same everywhere.
//
//   formatMoney(25)                    -> "£25.00"
//   formatMoney(2525)                  -> "£2,525.00"
//   formatMoney(-25)                   -> "−£25.00"   (U+2212 minus)
//   formatMoney(75, { signed: true })  -> "+£75.00"
//   formatMoney(0, { signed: true })   -> "£0.00"
//   formatMoney(25, { short: true })   -> "£25"       (pence only when there are some)
//
// The sign is the group's own ("€25.00"); amounts are never converted.
//
// Intl with a fixed "en-GB" locale keeps server and client output identical
// (no hydration mismatches).

import { ANY_SYMBOL, symbolHere } from "./groups/settings";

const MINUS = "\u2212";

const numberFormat = new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export type FormatMoneyOptions = {
  /** Prefix positive amounts with "+" (zero stays unsigned). */
  signed?: boolean;
  /** Leave off ".00", for buttons and other tight spots. */
  short?: boolean;
};

/** Format an amount, in whichever money the group plays with. */
export function formatMoney(pounds: number, options: FormatMoneyOptions = {}): string {
  const value = Number.isFinite(pounds) ? pounds : 0;
  // Round to pennies first so -0.001 shows as "£0.00", not "−£0.00".
  const cents = Math.round(Math.abs(value) * 100);
  const amount = numberFormat.format(cents / 100);
  const body = `${symbolHere()}${options.short && cents % 100 === 0 ? amount.slice(0, -3) : amount}`;
  if (cents === 0) return body;
  if (value < 0) return `${MINUS}${body}`;
  return options.signed ? `+${body}` : body;
}

/** Format an amount in integer pence. */
export function formatMoneyPence(pence: number, options: FormatMoneyOptions = {}): string {
  return formatMoney((Number.isFinite(pence) ? pence : 0) / 100, options);
}

/**
 * True when an already-formatted amount (or percentage) is negative. Checks for
 * both the true minus formatMoney writes (U+2212) and a plain hyphen, so callers
 * never need to remember which one a string uses.
 */
export function isNegativeFormatted(text: string | null | undefined): boolean {
  return !!text && (text.startsWith(MINUS) || text.startsWith("-"));
}

/**
 * A number somebody's typed: "20", "£20", "12,50" and "1,250" all work. A comma with exactly three figures after
 * it splits thousands; any other is a decimal point. NaN when it isn't a number.
 */
export function typedNumber(text: string): number {
  const clean = text.trim().replace(ANY_SYMBOL, "").replace(/,(?=\d{3}(\D|$))/g, "").replace(",", ".");
  return /^(\d+\.?\d*|\.\d+)$/.test(clean) ? parseFloat(clean) : NaN;
}

/** For amounts inside a sentence: a line can't break between the sign and the figure. */
export const keepSigns = (text: string): string => text.replace(/([+−-])(?=\D)/g, "$1\u2060");
