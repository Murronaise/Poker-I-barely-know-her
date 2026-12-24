// Game-night sound pack, played through the Web Audio API.
//
// Sounds: `/public/sounds/*.wav`, mostly rebuilt (19 Dec 2026) from Kenney's
// official "Casino Audio" pack v1.1 (CC0, kenney.nl, 44.1kHz stereo source
// files) — the previous set had been downsampled to 32kHz mono somewhere
// along the way, which read as "cheap and bit-crushed". Most cues are now a
// layered "firm action + quiet settle" (e.g. a chip stack landing, then a
// softer chip tap), built by combining two raw Kenney clips rather than
// using a single sample, after several rounds of review. `cashout` is a
// built-up cascade of ~16 individually pitched/timed chip clinks rather than
// one clip. `drumroll` is a real snare roll (Mixkit, free to use), trimmed
// to the seat-draw sequence's actual length. `dealer`, `level`, `warning`,
// `balanced`, `mismatch` and `finalize` are melodic/tonal cues Kenney's pack
// has no equivalent for, so they're untouched (still the old Mixkit chime /
// fanfare / piano / buzzer, 32kHz) — a known follow-up if they also need
// redoing. Each file is already trimmed, faded and levelled, so nothing
// here has to stop a clip early.
//
// Why Web Audio rather than <audio> elements:
//   * no start-up lag: files are decoded once, then play instantly;
//   * per-cue volume actually works on iPhone (iOS ignores
//     HTMLMediaElement.volume, so every cue used to play at full blast);
//   * overlapping cues (two rebuys in a row) just mix.
//
// Settings (mute + volume) live here, are saved in localStorage per device,
// and are shared by every page through useSoundSettings(): the TV can be
// loud while phones watching the game stay quiet or muted.

import { useSyncExternalStore } from "react";

export type SoundCue =
  | "start" // card shuffle: session starts
  | "buyin" // two chips stacked: buy-in
  | "rebuy" // handful of chips pushed in: rebuy / top-up
  | "join" // card slid over + chip: late player joins
  | "bust" // cards mucked + short sad piano: player out
  | "undo" // light card slide: undo
  | "cashout" // chip cascade: cashed out in profit
  | "level" // chime: blinds go up
  | "warning" // soft two-note bell: one minute left in the level
  | "tick" // single chip tap: final seconds of the level
  | "pause" // card placed down: timer paused
  | "resume" // two chip taps: timer resumed
  | "drumroll" // dice rattle: seat draw shuffling
  | "seat" // card placed: each seat revealed
  | "dealer" // chip + bell: dealer button revealed
  | "count" // chip tap: chip counter entry
  | "balanced" // small cascade + bells: chip count matches the pot
  | "mismatch" // buzzer: chips don't add up
  | "finalize"; // chip cascade into fanfare: game over

// Files per cue. Several variants = picked at random so repeats don't sound
// robotic.
const FILES: Record<SoundCue, string[]> = {
  start: ["start"],
  buyin: ["buyin-1", "buyin-2", "buyin-3"],
  rebuy: ["rebuy-1", "rebuy-2", "rebuy-3"],
  join: ["join"],
  bust: ["bust"],
  undo: ["undo"],
  cashout: ["cashout"],
  level: ["level"],
  warning: ["warning"],
  tick: ["tick"],
  pause: ["pause"],
  resume: ["resume"],
  drumroll: ["drumroll"],
  seat: ["seat-1", "seat-2", "seat-3"],
  dealer: ["dealer"],
  count: ["count"],
  balanced: ["balanced"],
  mismatch: ["mismatch"],
  finalize: ["finalize"],
};

// Mix level of each cue relative to the master volume. The files are
// normalised, so this is purely about how prominent each moment should be.
const CUE_GAIN: Record<SoundCue, number> = {
  start: 0.8,
  buyin: 0.75,
  rebuy: 0.8,
  join: 0.8,
  bust: 0.85,
  undo: 0.6,
  cashout: 0.85,
  level: 0.9,
  warning: 0.75,
  tick: 0.6,
  pause: 0.6,
  resume: 0.6,
  drumroll: 0.8,
  seat: 0.75,
  dealer: 0.85,
  count: 0.5,
  balanced: 0.8,
  mismatch: 0.8,
  finalize: 1,
};

// ---- Settings ----------------------------------------------------------------

/** `voice`: a voice calls the blinds as well (lib/blind-voice). */
export type SoundSettings = { muted: boolean; volume: number; voice: boolean };

const STORAGE_KEY = "poker-tracker:sound";
const DEFAULT_SETTINGS: SoundSettings = { muted: false, volume: 0.8, voice: false };
const SERVER_SETTINGS: SoundSettings = DEFAULT_SETTINGS;

let settings: SoundSettings | null = null;
const listeners = new Set<() => void>();

function readSettings(): SoundSettings {
  if (settings) return settings;
  settings = DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SoundSettings>;
      settings = {
        muted: parsed.muted === true,
        voice: parsed.voice === true,
        volume:
          typeof parsed.volume === "number" && Number.isFinite(parsed.volume)
            ? Math.min(1, Math.max(0, parsed.volume))
            : DEFAULT_SETTINGS.volume,
      };
    }
  } catch {
    /* private mode / bad JSON: defaults */
  }
  return settings;
}

export function getSoundSettings(): SoundSettings {
  if (typeof window === "undefined") return SERVER_SETTINGS;
  return readSettings();
}

export function setSoundSettings(patch: Partial<SoundSettings>) {
  settings = { ...readSettings(), ...patch };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* not persisted, still applies this visit */
  }
  if (master && ctx) master.gain.setTargetAtTime(effectiveVolume(), ctx.currentTime, 0.02);
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    settings = null; // changed in another tab
    onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/** Live mute/volume for React components (same value on every page). */
export function useSoundSettings(): SoundSettings {
  return useSyncExternalStore(subscribe, getSoundSettings, () => SERVER_SETTINGS);
}

function effectiveVolume() {
  const s = readSettings();
  // Squared so the slider feels even (loudness is roughly logarithmic).
  return s.muted ? 0 : s.volume * s.volume;
}

// ---- Engine ------------------------------------------------------------------

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buffers = new Map<string, AudioBuffer>();
const loading = new Map<string, Promise<AudioBuffer | null>>();

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (ctx) return ctx;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = effectiveVolume();
    master.connect(ctx.destination);
    keepAwake(ctx);
  } catch {
    ctx = null;
  }
  return ctx;
}

/** Starts sound if it isn't running. Never throws. */
async function wake(c: AudioContext): Promise<void> {
  try {
    if (c.state !== "running") await c.resume();
  } catch {
    // Not allowed yet: the next tap tries again.
  }
}

// Browsers keep sound off until the page is tapped. An iPhone also cuts it for a
// call or the lock screen, and doesn't always bring it back by itself
// (webkit.org/b/283419), so this listens for as long as the page is open.
function keepAwake(c: AudioContext) {
  for (const e of ["pointerdown", "touchend", "keydown", "pageshow"]) window.addEventListener(e, () => void wake(c), true);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void wake(c);
  });
}

function loadFile(name: string): Promise<AudioBuffer | null> {
  const cached = buffers.get(name);
  if (cached) return Promise.resolve(cached);
  const pending = loading.get(name);
  if (pending) return pending;
  const c = getContext();
  if (!c) return Promise.resolve(null);
  const p = fetch(`/sounds/${name}.wav`)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    // Callback form: older Safari doesn't return a promise here.
    .then((data) => new Promise<AudioBuffer>((res, rej) => c.decodeAudioData(data, res, rej)))
    .then((buf) => {
      buffers.set(name, buf);
      return buf;
    })
    .catch(() => {
      loading.delete(name); // allow a retry later
      return null;
    });
  loading.set(name, p);
  return p;
}

/**
 * Fetch and decode sounds ahead of time so the first cue of the night plays
 * instantly. No argument = every cue.
 */
export function preloadSounds(cues: SoundCue[] = Object.keys(FILES) as SoundCue[]) {
  if (typeof window === "undefined") return;
  cues.forEach((cue) => FILES[cue].forEach((f) => void loadFile(f)));
}

/** Kept for existing callers: preload everything the live game uses. */
export const preloadGameSounds = () => preloadSounds();

/**
 * Play a cue. `delay` (seconds) schedules it slightly in the future, which
 * keeps sequences (seat reveals) in time. Never throws.
 */
export function playSound(cue: SoundCue, opts: { delay?: number; gain?: number } = {}) {
  if (readSettings().muted) return;
  const c = getContext();
  if (!c || !master) return;
  const files = FILES[cue];
  const name = files[Math.floor(Math.random() * files.length)];
  const fire = (buf: AudioBuffer, late = 0) => {
    try {
      const src = c.createBufferSource();
      src.buffer = buf;
      const g = c.createGain();
      g.gain.value = CUE_GAIN[cue] * (opts.gain ?? 1);
      src.connect(g).connect(master!);
      src.start(c.currentTime + Math.max(0, (opts.delay ?? 0) - late));
    } catch {
      /* never break the page over a sound */
    }
  };
  const ready = buffers.get(name);
  if (ready && c.state === "running") return fire(ready);
  // First play, or sound's still off: wait, then play if it's still timely.
  // Played while it's off, they'd pile up and all go off at the next tap.
  const asked = performance.now();
  void Promise.all([loadFile(name), wake(c)]).then(([buf]) => {
    const late = (performance.now() - asked) / 1000;
    if (buf && late < 1.5) fire(buf, late);
  });
}

// ---- Named helpers (existing call sites) --------------------------------------
// The `muted` option is still honoured so older callers behave, but mute is
// now a saved, site-wide setting (setSoundSettings / useSoundSettings).

type LegacyOptions = { muted?: boolean };
const legacy = (cue: SoundCue) => (opts?: LegacyOptions) => {
  if (opts?.muted) return;
  playSound(cue);
};

export const playLevelUpSound = legacy("level");
export const playBustSound = legacy("bust");
export const playRebuySound = legacy("rebuy");
export const playFinalizeSound = legacy("finalize");
export const playStartSound = legacy("start");
export const playCashOutSound = legacy("cashout");
export const playMismatchSound = legacy("mismatch");
export const playUndoSound = legacy("undo");
