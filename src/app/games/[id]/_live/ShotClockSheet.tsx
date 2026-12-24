"use client";

// The shot clock: how long somebody has to make up their mind. Tap the clock
// when they've acted and it starts again for the next player. It only runs
// while it's open, and nothing is saved.

import { useEffect, useRef, useState } from "react";
import { Pause, Play, Plus } from "lucide-react";
import { playSound, preloadSounds } from "@/lib/sound-pack";
import { addShotTime, pauseShot, runShot, shotLeft, type ShotClock } from "@/lib/table-tools";
import { useWakeLock } from "@/lib/use-wake-lock";
import { PILL, PILL_OFF, PILL_ON } from "./cardSheet";
import ToolSheet from "./ToolSheet";

const LENGTHS = [15, 30, 45, 60];
const REMEMBER = "poker:shot-clock-seconds";
const EXTRA_MS = 30_000;
const R = 88;
const ROUND = 2 * Math.PI * R;

const timeNow = () => Date.now();

function remembered(): number {
  try {
    const n = Number(localStorage.getItem(REMEMBER));
    return LENGTHS.includes(n) ? n : 30;
  } catch {
    return 30;
  }
}

export default function ShotClockSheet({ onClose }: { onClose: () => void }) {
  const [seconds, setSeconds] = useState(remembered);
  const [clock, setClock] = useState<ShotClock>(() => ({ leftMs: seconds * 1000 }));
  const [now, setNow] = useState(() => Date.now());
  const running = "endsAt" in clock;
  const left = shotLeft(clock, now);
  const shown = Math.ceil(left / 1000);
  const out = running && left === 0;
  // Extra time can take it past its usual length; the ring just stays full.
  const share = Math.min(1, left / (seconds * 1000));
  const close = running && shown <= 5;
  useWakeLock();

  useEffect(() => preloadSounds(["tick", "mismatch", "seat"]), []);
  useEffect(() => {
    if (!running || out) return;
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [running, out]);

  // A tap for each of the last five seconds, and a buzz at the end. Once each.
  const said = useRef<number | null>(null);
  useEffect(() => {
    if (!running || shown > 5) {
      said.current = null;
      return;
    }
    if (said.current === shown) return;
    said.current = shown;
    playSound(shown === 0 ? "mismatch" : "tick");
    if (shown === 0) navigator.vibrate?.([120, 60, 120]);
  }, [running, shown]);

  /** Every change starts from the time right now, not the last tick. */
  const change = (next: (clock: ShotClock, at: number) => ShotClock) => {
    const at = timeNow();
    setNow(at);
    setClock(next(clock, at));
  };
  const restart = () => {
    navigator.vibrate?.(8);
    playSound("seat");
    change((_, at) => ({ endsAt: at + seconds * 1000 }));
  };
  const pick = (n: number) => {
    setSeconds(n);
    change(() => ({ leftMs: n * 1000 }));
    try {
      localStorage.setItem(REMEMBER, String(n));
    } catch {
      // It's only a preference.
    }
  };

  const colour = out || close ? "#f87171" : share <= 0.4 ? "#facc15" : "#39FF14";
  const words = out ? "Time's up" : running ? "Tap for the next player" : left === seconds * 1000 ? "Tap to start" : "Stopped";

  return (
    <ToolSheet title="Shot clock" onClose={onClose}>
      <p className="text-sm text-white/70">For when somebody&apos;s taking all night. Tap the clock when they&apos;ve acted.</p>
      <button
        type="button"
        onClick={restart}
        aria-label={running ? "Next player" : "Start the clock"}
        className="relative mx-auto mt-4 block w-[min(78vw,300px)] rounded-full transition-transform active:scale-[0.98]"
      >
        <svg viewBox="0 0 200 200" className="block w-full -rotate-90" aria-hidden="true">
          <circle cx="100" cy="100" r="97" fill="rgba(5,7,9,0.7)" stroke="rgba(255,255,255,0.08)" />
          <circle cx="100" cy="100" r={R} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="11" />
          <circle
            cx="100"
            cy="100"
            r={R}
            fill="none"
            stroke={colour}
            strokeWidth="11"
            strokeLinecap="round"
            strokeDasharray={ROUND}
            strokeDashoffset={out ? 0 : ROUND * (1 - share)}
            opacity={out ? 0.75 : 1}
            style={{ filter: `drop-shadow(0 0 5px ${colour})` }}
          />
        </svg>
        <span className="absolute inset-0 flex flex-col items-center justify-center px-8 text-center">
          <span className="text-[5.5rem] font-black leading-none tabular-nums tracking-tight" style={{ color: out || close ? colour : "#FAFAFA" }}>
            {shown}
          </span>
          <span aria-live="polite" className={`mt-1 text-sm font-bold ${out ? "text-red-300" : "text-white/70"}`}>{words}</span>
        </span>
      </button>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={out}
          onClick={() => change(running ? pauseShot : runShot)}
          className={`${PILL} min-h-12 justify-center ${PILL_OFF} disabled:opacity-40`}
        >
          {running ? <Pause size={16} /> : <Play size={16} />} {running ? "Stop" : "Start"}
        </button>
        <button type="button" onClick={() => change((c, at) => addShotTime(c, EXTRA_MS, at))} className={`${PILL} min-h-12 justify-center ${PILL_OFF}`}>
          <Plus size={16} /> 30 more seconds
        </button>
      </div>
      <div role="group" aria-label="How long each player gets" className="mt-2 grid grid-cols-4 gap-2">
        {LENGTHS.map((n) => (
          <button key={n} type="button" aria-pressed={n === seconds} onClick={() => pick(n)} className={`${PILL} min-h-11 justify-center tabular-nums ${n === seconds ? PILL_ON : PILL_OFF}`}>
            {n}s
          </button>
        ))}
      </div>
    </ToolSheet>
  );
}
