// Pure helper for a soft "did you mean an existing name?" nudge on signup
// (backlog E11). Deliberately conservative: it only fires for longer names
// and a one-character edit distance, so short names that are genuinely
// different people (e.g. "Kai" vs "Jai") never trigger a false nudge.
//
// This is advisory only — callers must never use it to block or delay
// signup, only to show a dismissible hint.

// Below this length we don't nudge at all: short names are only one or two
// edits apart from lots of unrelated names ("Kai"/"Jai", "Bo"/"Bob"), so the
// false-positive rate would be too high to be useful.
const MIN_LENGTH_FOR_NUDGE = 4;

// How close is "close enough" to be worth a nudge.
const MAX_EDIT_DISTANCE = 1;

function normalize(name: string): string {
  return name.trim().toLowerCase();
}

// Levenshtein distance, short-circuited once it's clear the result will
// exceed `max` — callers here only care whether two names are within a
// small threshold of each other, not the exact distance beyond that.
function levenshteinWithin(a: string, b: string, max: number): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;

  let prevRow = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i++) {
    const currRow = [i];
    let rowMin = currRow[0];
    for (let j = 1; j <= lb; j++) {
      const substitutionCost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min(
        prevRow[j] + 1, // deletion
        currRow[j - 1] + 1, // insertion
        prevRow[j - 1] + substitutionCost, // substitution
      );
      currRow.push(value);
      if (value < rowMin) rowMin = value;
    }
    // Every entry in this row is already past the threshold — the final
    // distance can only be >= rowMin, so bail out early.
    if (rowMin > max) return max + 1;
    prevRow = currRow;
  }
  return prevRow[lb];
}

/**
 * Looks for an existing name that's a near-miss typo of `rawInput` — e.g.
 * "Tobby" vs "Toby" — among `candidates`. Returns the closest matching
 * candidate in its original casing, or null if nothing is close enough.
 *
 * An exact match (after trimming + lowercasing) is never returned: that's a
 * different, already-handled case (an exact history/registry match), not a
 * near-miss. Callers should also skip calling this at all once they already
 * know they have an exact match, so the two code paths never overlap.
 */
export function findNearMissName(
  rawInput: string,
  candidates: readonly string[],
): string | null {
  const input = normalize(rawInput);
  if (input.length < MIN_LENGTH_FOR_NUDGE) return null;

  let best: { name: string; distance: number } | null = null;
  for (const candidate of candidates) {
    const normCandidate = normalize(candidate);
    if (normCandidate.length < MIN_LENGTH_FOR_NUDGE) continue;
    if (normCandidate === input) continue; // exact match: not our concern here

    const distance = levenshteinWithin(input, normCandidate, MAX_EDIT_DISTANCE);
    if (distance === 0 || distance > MAX_EDIT_DISTANCE) continue;

    if (!best || distance < best.distance) {
      best = { name: candidate, distance };
    }
  }
  return best ? best.name : null;
}
