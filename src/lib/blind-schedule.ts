// Blind schedules: a planned list of levels the live blind clock steps
// through on its own.
//
// Without a schedule the live screen behaves as it always has: one level on
// the clock, and when it runs out the host taps through to the next one
// (2x blinds by default). With a schedule, the clock moves itself onto the
// next level when the current one ends, including breaks, and keeps running.
//
// Everything in this file is pure: no React, no storage, no clock reads.
// Callers pass `now` in, which is what makes the catch-up after a sleeping
// phone (`catchUpSchedule`) easy to reason about.
//
// Where it lives:
//   - The create page builds a `ScheduleConfig` (what the host picked, so it
//     can be remembered and edited) and turns it into levels with
//     `buildScheduleLevels`.
//   - The levels travel to the live page in the `schedule` URL param
//     (`encodeScheduleParam` / `decodeScheduleParam`).
//   - The live page keeps `{ levels, index }` in the snapshot
//     (`LiveGameSnapshot.schedule`), which also reaches spectators. Snapshots
//     without it are games with no schedule.

/** One step of a schedule. Minutes are whole minutes, at least 1. */
export type BlindLevel = {
  sb: number;
  bb: number;
  minutes: number;
  /**
   * A break: play stops, the clock still runs. `sb` / `bb` carry the blinds
   * of the level before it (filled in by `normalizeLevels`) so anything that
   * just reads "the current blinds" still gets a sensible answer.
   */
  isBreak?: true;
};

/**
 * Schedule progress as stored in the live snapshot.
 *
 * `index` points into `levels`. It may also equal `levels.length`, which
 * means the schedule has run out and the last playing level repeats (see
 * `levelAt`).
 */
export type BlindScheduleState = {
  levels: BlindLevel[];
  index: number;
};

/** What the host chose on the create page (remembered between games). */
export type ScheduleConfig =
  | { mode: "off" }
  | {
      mode: "double";
      sb: number;
      bb: number;
      minutes: number;
      /** Stop doubling once the big blind reaches this. */
      capBb: number;
    }
  | {
      /** Up by the starting blinds each level: 10p/20p, 20p/40p, 30p/60p… */
      mode: "step";
      sb: number;
      bb: number;
      minutes: number;
      /** Stop going up once the big blind reaches this. */
      capBb: number;
    }
  | { mode: "custom"; levels: BlindLevel[] };

/** Hard limits so a typo can't make a 10,000-level schedule. */
export const MAX_LEVELS = 40;
const MAX_MINUTES = 240;

/** Money to 2dp, the precision every blind in the app uses. */
export function roundBlind(n: number): number {
  return Number(n.toFixed(2));
}

const isPos = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

function clampMinutes(m: number): number {
  return Math.min(MAX_MINUTES, Math.max(1, Math.round(m)));
}

/**
 * Clean a list of levels: drop invalid entries and leading breaks, clamp
 * minutes, round blinds, give breaks the blinds of the level before them and
 * cap the length. Returns null when there is no playable level left.
 */
export function normalizeLevels(input: readonly unknown[]): BlindLevel[] | null {
  const out: BlindLevel[] = [];
  let prev: { sb: number; bb: number } | null = null;
  for (const raw of input) {
    if (out.length >= MAX_LEVELS) break;
    if (!raw || typeof raw !== "object") continue;
    const l = raw as Partial<BlindLevel>;
    if (!isPos(l.minutes)) continue;
    const minutes = clampMinutes(l.minutes);
    if (l.isBreak) {
      // A break needs a level before it to pause from.
      if (!prev) continue;
      out.push({ sb: prev.sb, bb: prev.bb, minutes, isBreak: true });
      continue;
    }
    if (!isPos(l.sb) || !isPos(l.bb)) continue;
    const sb = roundBlind(l.sb);
    const bb = roundBlind(l.bb);
    if (bb <= sb) continue;
    prev = { sb, bb };
    out.push({ sb, bb, minutes });
  }
  return prev ? out : null;
}

/**
 * The host's standard progression, used to pre-fill the Custom schedule:
 * 10p/20p, 20p/40p, 30p/60p, 40p/80p, 50p/£1 (blinds are in pounds, so 0.1 is
 * 10p). `minutes` is how long each level lasts.
 */
export function defaultCustomLevels(minutes = 60): BlindLevel[] {
  return [
    [0.1, 0.2],
    [0.2, 0.4],
    [0.3, 0.6],
    [0.4, 0.8],
    [0.5, 1.0],
  ].map(([sb, bb]) => ({ sb, bb, minutes }));
}

/**
 * "Double every N minutes up to a cap": start at sb/bb and double both each
 * level until the big blind reaches `capBb`. If a doubling would overshoot
 * the cap, the last level lands exactly on it (small blind = half the cap).
 * A cap at or below the starting big blind gives a single level.
 */
export function generateDoublingLevels(cfg: {
  sb: number;
  bb: number;
  minutes: number;
  capBb: number;
}): BlindLevel[] | null {
  if (!isPos(cfg.sb) || !isPos(cfg.bb) || !isPos(cfg.minutes) || cfg.bb <= cfg.sb) return null;
  const minutes = clampMinutes(cfg.minutes);
  const cap = isPos(cfg.capBb) ? cfg.capBb : cfg.bb;
  const levels: BlindLevel[] = [];
  let sb = cfg.sb;
  let bb = cfg.bb;
  while (levels.length < MAX_LEVELS) {
    levels.push({ sb: roundBlind(sb), bb: roundBlind(bb), minutes });
    if (bb >= cap) break;
    sb *= 2;
    bb *= 2;
    if (bb > cap) {
      // Land on the cap instead of jumping past it, unless rounding would
      // make it a repeat of the level we just added.
      const capBb = roundBlind(cap);
      if (capBb > levels[levels.length - 1].bb) {
        levels.push({ sb: roundBlind(capBb / 2), bb: capBb, minutes });
      }
      break;
    }
  }
  return normalizeLevels(levels);
}

/**
 * "Up by the same amount every N minutes": the starting blinds are added on
 * again each level, so 10p/20p goes 20p/40p, 30p/60p, 40p/80p, 50p/£1. Never
 * goes past `capBb`; a cap that falls between two levels gets a last level of
 * its own, as with doubling.
 */
export function generateStepLevels(cfg: {
  sb: number;
  bb: number;
  minutes: number;
  capBb: number;
}): BlindLevel[] | null {
  if (!isPos(cfg.sb) || !isPos(cfg.bb) || !isPos(cfg.minutes) || cfg.bb <= cfg.sb) return null;
  const minutes = clampMinutes(cfg.minutes);
  const cap = roundBlind(isPos(cfg.capBb) ? cfg.capBb : cfg.bb);
  const levels: BlindLevel[] = [{ sb: roundBlind(cfg.sb), bb: roundBlind(cfg.bb), minutes }];
  // Multiplied each time rather than added on, so pennies can't drift.
  for (let n = 2; levels.length < MAX_LEVELS && levels[levels.length - 1].bb < cap; n++) {
    const bb = roundBlind(cfg.bb * n);
    levels.push(
      bb > cap ? { sb: roundBlind((cap * cfg.sb) / cfg.bb), bb: cap, minutes } : { sb: roundBlind(cfg.sb * n), bb, minutes },
    );
  }
  return normalizeLevels(levels);
}

/**
 * What "Add level" puts in next: carries on going up by the same amount when
 * the last three levels did, otherwise doubles the last one.
 */
export function followingLevel(levels: readonly BlindLevel[]): BlindLevel | null {
  const [c, b, a] = levels.filter((l) => !l.isBreak).slice(-3).reverse();
  if (!c) return null;
  const stepSb = b ? roundBlind(c.sb - b.sb) : 0;
  const stepBb = b ? roundBlind(c.bb - b.bb) : 0;
  const steady =
    !!a && stepSb > 0 && stepBb > 0 && roundBlind(b.sb - a.sb) === stepSb && roundBlind(b.bb - a.bb) === stepBb;
  return steady
    ? { sb: roundBlind(c.sb + stepSb), bb: roundBlind(c.bb + stepBb), minutes: c.minutes }
    : { sb: roundBlind(c.sb * 2), bb: roundBlind(c.bb * 2), minutes: c.minutes };
}

/** "Custom list": the host's own levels, cleaned up. */
export function generateCustomLevels(levels: readonly BlindLevel[]): BlindLevel[] | null {
  return normalizeLevels(levels);
}

/** Levels for a create-page choice, or null for "off" / nothing usable. */
export function buildScheduleLevels(cfg: ScheduleConfig): BlindLevel[] | null {
  if (cfg.mode === "double") return generateDoublingLevels(cfg);
  if (cfg.mode === "step") return generateStepLevels(cfg);
  if (cfg.mode === "custom") return generateCustomLevels(cfg.levels);
  return null;
}

/**
 * The level in force at `index`. Past the end of the schedule the last
 * *playing* level repeats (a schedule that ends on a break doesn't leave the
 * table on a break forever).
 */
export function levelAt(levels: readonly BlindLevel[], index: number): BlindLevel {
  if (index < levels.length) return levels[Math.max(0, index)];
  for (let i = levels.length - 1; i >= 0; i--) {
    if (!levels[i].isBreak) return levels[i];
  }
  return levels[levels.length - 1];
}

/** Index after `index`; sticks at `levels.length` (the repeating tail). */
export function nextIndex(levels: readonly BlindLevel[], index: number): number {
  return Math.min(index + 1, levels.length);
}

/** Next index that isn't a break (what a manual "advance level" jumps to). */
export function nextPlayingIndex(levels: readonly BlindLevel[], index: number): number {
  let j = nextIndex(levels, index);
  while (j < levels.length && levels[j].isBreak) j++;
  return j;
}

/**
 * Does moving from `from` to `to` put a new level on the table (worth a
 * "level" event and a level number)? Only the repeating tail can produce a
 * "no": repeating the same final blinds is just more of the same level.
 */
export function isNewLevel(levels: readonly BlindLevel[], from: number, to: number): boolean {
  if (to < levels.length) return true;
  if (from >= levels.length) return false;
  const a = levels[from];
  const b = levelAt(levels, to);
  return !!a.isBreak || a.sb !== b.sb || a.bb !== b.bb;
}

/** What `index + 1` looks like, for the "Next:" preview. */
export function describeNext(
  state: BlindScheduleState,
): { kind: "level"; level: BlindLevel } | { kind: "break"; minutes: number } | { kind: "repeat"; level: BlindLevel } {
  const to = nextIndex(state.levels, state.index);
  const level = levelAt(state.levels, to);
  if (!isNewLevel(state.levels, state.index, to)) return { kind: "repeat", level };
  if (level.isBreak) return { kind: "break", minutes: level.minutes };
  return { kind: "level", level };
}

/** One level the clock moved onto, for the event log. */
export type ScheduleStep = {
  index: number;
  level: BlindLevel;
  /** Epoch ms the level actually began (its predecessor's end). */
  startedAt: number;
  /** "Level N" number after this step (breaks keep the previous number). */
  blindLevel: number;
};

export type CatchUpResult = {
  index: number;
  /** Epoch ms the level now in force ends. Always > `now`. */
  endsAt: number;
  blindLevel: number;
  /** New levels entered, oldest first. Repeats of the final level are left out. */
  steps: ScheduleStep[];
  /** How many times the final level was restarted with unchanged blinds. */
  repeats: number;
};

/**
 * Work out where the schedule should be at `now`, given that the level at
 * `index` ended (or ends) at `endsAt`.
 *
 * Levels run back to back on the wall clock: level k+1 starts exactly when
 * level k ends, whether or not anyone was looking. So after a phone wakes
 * from a long sleep, this walks forward from `endsAt` one level at a time
 * until it finds the level whose window contains `now`, and returns that
 * level with its true end time (so the remaining time is right, not reset).
 *
 * Only call it once the current level has ended (`endsAt <= now`); it
 * always advances at least one step. A manual advance is the same thing with
 * `endsAt = now`.
 *
 * `repeatMinutes` is the length of the level on the table now. When the
 * schedule has run out, that level simply repeats at its own length (which
 * the host may have changed with the manual override).
 */
export function catchUpSchedule(
  levels: readonly BlindLevel[],
  index: number,
  blindLevel: number,
  endsAt: number,
  now: number,
  repeatMinutes?: number,
): CatchUpResult {
  const steps: ScheduleStep[] = [];
  let repeats = 0;
  let idx = index;
  let level = blindLevel;
  let end = endsAt;
  do {
    const to = nextIndex(levels, idx);
    const next = levelAt(levels, to);
    const fresh = isNewLevel(levels, idx, to);
    const dur =
      (!fresh && repeatMinutes && repeatMinutes > 0 ? repeatMinutes : next.minutes) * 60_000;
    if (to === idx) {
      // In the repeating tail: nothing changes but the clock, so skip whole
      // cycles arithmetically instead of looping through a long sleep.
      const cycles = Math.max(1, Math.floor((now - end) / dur) + 1);
      repeats += cycles;
      end += cycles * dur;
      break;
    }
    if (fresh) {
      if (!next.isBreak) level += 1;
      steps.push({ index: to, level: next, startedAt: end, blindLevel: level });
    } else {
      repeats += 1;
    }
    idx = to;
    end += dur;
  } while (end <= now);
  return { index: idx, endsAt: end, blindLevel: level, steps, repeats };
}

/** "Level 3 · £0.40/£0.80" or "Break · 10 min" — the event-log label. */
export function stepLabel(step: ScheduleStep, money: (n: number) => string): string {
  return step.level.isBreak
    ? `Break · ${step.level.minutes} min`
    : `Level ${step.blindLevel} · ${money(step.level.sb)}/${money(step.level.bb)}`;
}

// ---------------------------------------------------------------------------
// Validation and transport
// ---------------------------------------------------------------------------

/** Validate a stored `{ levels, index }` (snapshot from storage or cloud). */
export function parseScheduleState(value: unknown): BlindScheduleState | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<BlindScheduleState>;
  if (!Array.isArray(v.levels)) return null;
  const levels = normalizeLevels(v.levels);
  if (!levels) return null;
  const index =
    typeof v.index === "number" && Number.isFinite(v.index)
      ? Math.min(levels.length, Math.max(0, Math.floor(v.index)))
      : 0;
  return { levels, index };
}

/** Validate a remembered create-page choice. */
export function parseScheduleConfig(value: unknown): ScheduleConfig | null {
  if (!value || typeof value !== "object") return null;
  const v = value as { mode?: unknown } & Record<string, unknown>;
  if (v.mode === "off") return { mode: "off" };
  if (v.mode === "double" || v.mode === "step") {
    const { sb, bb, minutes, capBb } = v;
    if (isPos(sb) && isPos(bb) && isPos(minutes) && isPos(capBb)) {
      return { mode: v.mode, sb, bb, minutes, capBb };
    }
    return null;
  }
  if (v.mode === "custom" && Array.isArray(v.levels)) {
    const levels = normalizeLevels(v.levels);
    return levels ? { mode: "custom", levels } : null;
  }
  return null;
}

// URL form: base64url of a compact JSON array, one entry per level:
// [sb, bb, minutes] for a playing level, [minutes] for a break.
type Packed = [number, number, number] | [number];

function toBase64Url(s: string): string {
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(s: string): string {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  return atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
}

/** Levels -> short URL-safe string for the `schedule` query param. */
export function encodeScheduleParam(levels: readonly BlindLevel[]): string {
  const packed: Packed[] = levels.map((l) => (l.isBreak ? [l.minutes] : [l.sb, l.bb, l.minutes]));
  return toBase64Url(JSON.stringify(packed));
}

/** Inverse of `encodeScheduleParam`; null for anything malformed. */
export function decodeScheduleParam(param: string | null | undefined): BlindLevel[] | null {
  if (!param) return null;
  try {
    const parsed: unknown = JSON.parse(fromBase64Url(param));
    if (!Array.isArray(parsed)) return null;
    const levels = parsed.map((p): Partial<BlindLevel> | null => {
      if (!Array.isArray(p)) return null;
      if (p.length === 1) return { minutes: p[0], isBreak: true };
      return { sb: p[0], bb: p[1], minutes: p[2] };
    });
    return normalizeLevels(levels);
  } catch {
    return null;
  }
}

/** The blinds after this level, past any break. Without a schedule it's the double that "next level" applies. */
export function nextBlinds(schedule: Pick<BlindScheduleState, "levels" | "index"> | undefined, sb: number, bb: number): { sb: number; bb: number } {
  if (!schedule) return { sb: roundBlind(sb * 2), bb: roundBlind(bb * 2) };
  return levelAt(schedule.levels, nextPlayingIndex(schedule.levels, schedule.index));
}

/**
 * Text for the "Next:" line under the blinds (host and spectator boards).
 * With a schedule it previews the scheduled next level or break; without
 * one it shows the 2x default the manual "next level" applies.
 */
export function nextLevelText(
  schedule: BlindScheduleState | undefined,
  smallBlind: number,
  bigBlind: number,
  money: (n: number) => string,
): string {
  if (!schedule) return `${money(smallBlind * 2)} / ${money(bigBlind * 2)}`;
  const next = describeNext(schedule);
  if (next.kind === "break") return `Break · ${next.minutes} min`;
  if (next.kind === "repeat") return "Final level · repeats";
  return `${money(next.level.sb)} / ${money(next.level.bb)} · ${next.level.minutes}m`;
}

/** True when the level on the clock is a scheduled break. */
export function isOnBreak(schedule: BlindScheduleState | undefined): boolean {
  return !!schedule && !!levelAt(schedule.levels, schedule.index).isBreak;
}
