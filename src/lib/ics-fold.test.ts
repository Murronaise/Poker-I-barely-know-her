import { describe, it, expect } from "vitest";
import { foldIcsLine } from "./ics-fold";

describe("foldIcsLine", () => {
  it("returns a short line unchanged", () => {
    const line = "SUMMARY:Poker night";
    expect(foldIcsLine(line)).toBe(line);
  });

  it("returns a line exactly at the 75-octet boundary unchanged", () => {
    const line = "a".repeat(75);
    expect(foldIcsLine(line)).toBe(line);
  });

  it("folds a plain ASCII line the same way the old naive 75-char cut did", () => {
    const line = "SUMMARY:" + "a".repeat(130);
    // Old behavior: first chunk is the first 75 chars; every continuation
    // chunk is a leading space + up to 74 more chars.
    const naive: string[] = [];
    let remaining = line;
    while (remaining.length > 75) {
      naive.push(remaining.slice(0, 75));
      remaining = " " + remaining.slice(75);
    }
    naive.push(remaining);
    const expected = naive.join("\r\n");

    expect(foldIcsLine(line)).toBe(expected);
  });

  it("keeps a multi-byte character whole when the naive 75-unit cut would have split it", () => {
    // 74 ASCII chars + an astral emoji (a UTF-16 surrogate pair, 4 UTF-8
    // bytes) straddling the old 75-unit cut point, then more content.
    const prefix = "a".repeat(74);
    const emoji = "\u{1F600}"; // 😀 — U+1F600, surrogate pair in UTF-16
    const line = prefix + emoji + "b".repeat(10);

    // Sanity check on the premise: the OLD naive code would have split the
    // emoji's surrogate pair, because .slice(0, 75) cuts after the 75th
    // UTF-16 unit, landing right between the emoji's two surrogates.
    const naiveFirstChunk = line.slice(0, 75);
    const highSurrogate = emoji.charCodeAt(0);
    expect(naiveFirstChunk.charCodeAt(naiveFirstChunk.length - 1)).toBe(highSurrogate);

    const folded = foldIcsLine(line);
    // The emoji must appear intact, not torn into a lone surrogate.
    expect(folded).toContain(emoji);
    // No chunk should end in an unpaired high surrogate or start with an
    // unpaired low surrogate.
    for (const physical of folded.split("\r\n")) {
      const codeUnits = physical.split("");
      const last = codeUnits[codeUnits.length - 1];
      if (last) {
        const code = last.charCodeAt(0);
        expect(code >= 0xd800 && code <= 0xdbff).toBe(false); // no trailing high surrogate
      }
    }
    // Unfolding (strip CRLF + the single leading space on each
    // continuation line) must reproduce the original line exactly.
    const unfolded = folded
      .split("\r\n")
      .map((part, i) => (i === 0 ? part : part.slice(1)))
      .join("");
    expect(unfolded).toBe(line);

    // Every physical line must be at most 75 UTF-8 octets.
    for (const physical of folded.split("\r\n")) {
      expect(new TextEncoder().encode(physical).length).toBeLessThanOrEqual(75);
    }
  });

  it("keeps an accented character whole and under the octet budget", () => {
    // é (U+00E9) is 1 UTF-16 unit but 2 UTF-8 bytes — the old length-based
    // fold would miscount it, potentially pushing a physical line over 75
    // octets even though it looked exactly 75 chars long.
    const line = "a".repeat(74) + "é".repeat(5);
    const folded = foldIcsLine(line);
    for (const physical of folded.split("\r\n")) {
      expect(new TextEncoder().encode(physical).length).toBeLessThanOrEqual(75);
    }
    const unfolded = folded
      .split("\r\n")
      .map((part, i) => (i === 0 ? part : part.slice(1)))
      .join("");
    expect(unfolded).toBe(line);
  });
});
