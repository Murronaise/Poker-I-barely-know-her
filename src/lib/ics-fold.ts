// RFC 5545 §3.1 line folding, shared by the calendar feed
// (src/app/api/calendar.ics/route.ts) and the one-off single-event ICS
// builder (src/lib/calendar-share.ts). Pulled out of both because the
// byte-safe algorithm below is non-trivial and worth not duplicating —
// unlike `icsEscape`, which is a one-line regex chain and stays duplicated
// in each file per the existing house style.
//
// The spec measures the 75-char limit in OCTETS (UTF-8 bytes), not JS
// UTF-16 code units, and requires that folding never split a single
// character's byte sequence. A naive `line.slice(0, 75)` can violate both:
// it under-counts any line with accented characters or emoji (each costs
// more than 1 byte in UTF-8, so a "75-unit" slice can already be well past
// 75 octets), and for an astral character (e.g. most emoji, which are a
// surrogate *pair* — two UTF-16 units) it can slice right between the two
// surrogates, producing an unpaired surrogate on either side of the fold.

const MAX_OCTETS = 75;
const CRLF = "\r\n";

function utf8ByteLength(s: string): number {
  return new TextEncoder().encode(s).length;
}

/**
 * Fold a single unfolded content line to RFC-5545-legal physical lines:
 * each physical line is at most 75 octets, and continuation lines are
 * joined with CRLF + a single leading space (removed again on unfold).
 * Iterates by Unicode code point (via `Array.from`, which keeps surrogate
 * pairs together) so a multi-byte character's bytes are always kept whole
 * on one side of a fold, never split across it.
 */
export function foldIcsLine(line: string): string {
  if (utf8ByteLength(line) <= MAX_OCTETS) return line;

  const out: string[] = [];
  let current = "";
  let currentBytes = 0;
  let isFirstPhysicalLine = true;

  for (const ch of Array.from(line)) {
    const chBytes = utf8ByteLength(ch);
    // Continuation lines are prefixed with a single space when emitted,
    // which itself counts toward that physical line's 75-octet budget.
    const budget = MAX_OCTETS - (isFirstPhysicalLine ? 0 : 1);
    if (current.length > 0 && currentBytes + chBytes > budget) {
      out.push(isFirstPhysicalLine ? current : " " + current);
      isFirstPhysicalLine = false;
      current = "";
      currentBytes = 0;
    }
    current += ch;
    currentBytes += chBytes;
  }
  if (current.length > 0) {
    out.push(isFirstPhysicalLine ? current : " " + current);
  }
  return out.join(CRLF);
}
