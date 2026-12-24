// The blind-schedule/timer slice of the live game board — split out of
// LiveGameBoard.tsx (H5). Pure relocation: every comment, variable name and
// line of logic below is copied unchanged from LiveGameBoard; only the
// closures became explicit inputs (`addEvent`, `showUndoBanner` and the
// handful of query/restored values the state needs to initialize) and
// outputs (everything returned). LiveGameBoard destructures the return
// value using these exact same names, so nothing downstream — the render
// JSX, the persist-to-cloud effect, the keyboard-shortcut ref, finalizeGame
// — had to change at all.
//
// What stays in LiveGameBoard on purpose: `showTimerDetails` (a pure E9
// mobile-layout fold toggle, not timer logic), `timerKeysRef` and its two
// effects (the keydown listener also handles non-timer dialogs — Escape for
// the chip-mismatch sheet, `?` for help — so it isn't this hook's to own),
// and `showUndoBanner` itself (shared by bust/rebuy/correction, not timer-
// specific) — this hook just calls it, the same as resetTimer always did.

import { ONE_MINUTE, say, spokenLevel } from "@/lib/blind-voice";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { playSound } from "@/lib/sound-pack";
import { formatMoney } from "@/lib/money";
import type { LiveGameSnapshot } from "@/lib/live-game-store";
import {
  catchUpSchedule,
  decodeScheduleParam,
  isOnBreak,
  levelAt,
  followingLevel,
  nextPlayingIndex,
  stepLabel,
  type BlindScheduleState,
  type CatchUpResult,
} from "@/lib/blind-schedule";
import type { GameEvent } from "./types";

export function useBlindScheduleTimer(params: {
  restored: LiveGameSnapshot | null;
  /** `searchParams.get("schedule")` — the create page's encoded schedule, if any. */
  scheduleParam: string | null;
  sbQuery: string;
  bbQuery: string;
  initialMinutes: number;
  addEvent: (ev: Omit<GameEvent, "id" | "ts">, ts?: Date) => number;
  showUndoBanner: (message: string, onUndo: () => void) => void;
  /** How to write a blind: pounds, unless the night is played in chips. */
  blindWords?: (n: number) => string;
}) {
  const { restored, scheduleParam, sbQuery, bbQuery, initialMinutes, addEvent, showUndoBanner, blindWords = formatMoney } = params;

  // Blind schedule (src/lib/blind-schedule.ts). A restored game keeps
  // whatever it had (none, for games from older builds); a fresh one reads
  // the `schedule` URL param from the create page. With a schedule the clock
  // moves itself onto the next level when one ends.
  const [schedule, setSchedule] = useState<BlindScheduleState | undefined>(() => {
    if (restored) return restored.schedule;
    const levels = decodeScheduleParam(scheduleParam);
    return levels ? { levels, index: 0 } : undefined;
  });
  // A fresh scheduled game starts on the schedule's first level.
  const firstLevel = !restored && schedule ? levelAt(schedule.levels, 0) : null;

  // Timer State — wall-clock based (see LiveGameSnapshot.timer). While
  // running, `endsAt` is when the level ends and the display is derived from
  // `endsAt - now`; `now` is just a re-render clock. Phones freeze timers
  // when the screen is off, so counting ticks drifted (or stopped); deriving
  // from timestamps means the clock is right the moment the screen wakes, a
  // reload resumes a running level, and an expiry that happened while asleep
  // is caught on wake.
  const [maxTime, setMaxTime] = useState(
    restored?.timer.maxTime ?? (firstLevel ? firstLevel.minutes : initialMinutes) * 60,
  );
  const [timerInit] = useState(() => {
    const t = restored?.timer;
    const at = Date.now();
    if (!t) return { endsAt: null, remainingMs: maxTime * 1000, at };
    if (t.isRunning && typeof t.endsAt === "number" && Number.isFinite(t.endsAt)) {
      // Still running: carry on. Already ended while nobody was looking:
      // without a schedule, land on the expired state ("Next Level") rather
      // than resuming. With one, keep the past end time: the clock effect
      // sees it has passed and catches the schedule up from it.
      return t.endsAt > at || schedule
        ? { endsAt: t.endsAt, remainingMs: 0, at }
        : { endsAt: null, remainingMs: 0, at };
    }
    const ms =
      typeof t.remainingMs === "number" && Number.isFinite(t.remainingMs)
        ? t.remainingMs
        : t.timeLeft * 1000;
    return { endsAt: null, remainingMs: Math.max(0, ms), at };
  });
  const [endsAt, setEndsAt] = useState<number | null>(timerInit.endsAt);
  const [remainingMs, setRemainingMs] = useState(timerInit.remainingMs);
  const [now, setNow] = useState(timerInit.at);
  const isRunning = endsAt !== null;
  const timeLeft =
    endsAt !== null
      ? Math.max(0, Math.ceil((endsAt - now) / 1000))
      : Math.max(0, Math.ceil(remainingMs / 1000));

  /** Start (or resume) the current level from what's left on it. */
  const startTimer = (leftMs: number = remainingMs) => {
    const t = Date.now();
    setNow(t);
    setEndsAt(t + leftMs);
  };
  /** Stop the clock and remember exactly what was left. */
  const pauseTimer = () => {
    if (endsAt === null) return;
    setRemainingMs(Math.max(0, endsAt - Date.now()));
    setEndsAt(null);
  };
  /** Put a fresh level of `seconds` on the clock, running or paused. */
  const loadLevel = (seconds: number, run: boolean) => {
    if (run) {
      startTimer(seconds * 1000);
    } else {
      setEndsAt(null);
      setRemainingMs(seconds * 1000);
    }
  };

  // Config Override State
  const [showConfig, setShowConfig] = useState(false);
  const [editSmallBlind, setEditSmallBlind] = useState<number | string>(parseFloat(sbQuery));
  const [editBigBlind, setEditBigBlind] = useState<number | string>(parseFloat(bbQuery));
  const [editTimerMinutes, setEditTimerMinutes] = useState<number | string>(initialMinutes);
  // Set while the Advance Level dialog is pre-filled from the schedule: the
  // schedule index that applying it moves to.
  const [editScheduleIndex, setEditScheduleIndex] = useState<number | null>(null);

  // Blind State
  const [blindLevel, setBlindLevel] = useState(restored?.blinds.blindLevel ?? 1);
  const [smallBlind, setSmallBlind] = useState(
    restored?.blinds.smallBlind ?? firstLevel?.sb ?? parseFloat(sbQuery),
  );
  const [bigBlind, setBigBlind] = useState(
    restored?.blinds.bigBlind ?? firstLevel?.bb ?? parseFloat(bbQuery),
  );

  /**
   * Put the result of `catchUpSchedule` on the table: blinds, level number,
   * clock (running, with the true end time) and one "level" event per new
   * level entered, stamped with when that level really began. Used by the
   * automatic advance below and by the manual "next level" tap.
   */
  const applyScheduleAdvance = (sched: BlindScheduleState, r: CatchUpResult, at: number) => {
    setSchedule({ levels: sched.levels, index: r.index });
    setNow(at);
    setEndsAt(r.endsAt);
    playSound("level");
    if (r.steps.length === 0) {
      // The schedule has run out: the level on the table (blinds and length
      // as they are now) just goes round again. Nothing new to log.
      toast(`Final level again. Blinds stay ${blindWords(smallBlind)} / ${blindWords(bigBlind)}`, {
        duration: 6000,
      });
      return;
    }
    const level = r.steps[r.steps.length - 1].level;
    setSmallBlind(level.sb);
    setBigBlind(level.bb);
    setBlindLevel(r.blindLevel);
    setMaxTime(level.minutes * 60);
    for (const step of r.steps) {
      addEvent({ type: "level", label: stepLabel(step, blindWords) }, new Date(step.startedAt));
    }
    say(spokenLevel(stepLabel(r.steps[r.steps.length - 1], blindWords)));
    const blinds = `${blindWords(level.sb)} / ${blindWords(level.bb)}`;
    const lateMin = r.steps.length > 0 ? Math.floor((at - r.steps[0].startedAt) / 60_000) : 0;
    const missed = r.steps.length > 1 || lateMin >= 1;
    if (missed) {
      const n = r.steps.length;
      toast.success(
        level.isBreak
          ? `Clock moved on ${n} level${n === 1 ? "" : "s"} while you were away. It's break time`
          : `Clock moved on ${n} level${n === 1 ? "" : "s"} while you were away. Blinds now ${blinds}`,
        { duration: 8000 },
      );
    } else if (level.isBreak) {
      toast.success(`Break time: ${level.minutes} ${level.minutes === 1 ? "minute" : "minutes"}`, { duration: 6000 });
    } else {
      toast.success(`Blinds up: ${blinds}`);
    }
  };

  // Timer clock. The interval only re-renders; the time itself comes from
  // `endsAt`. Browsers throttle or freeze intervals while the screen is off
  // or the tab is hidden, so also re-check the moment the page is visible
  // again. An expiry that happened while asleep is caught there, and the
  // toast says how long ago it was. All setState calls happen inside the
  // callbacks, never in the effect body (react-hooks/set-state-in-effect).
  useEffect(() => {
    if (endsAt === null) return;
    // Set once this level has been handed on, so a tick that lands before
    // the re-render can't advance the schedule twice.
    let advanced = false;
    // Countdown cues fire when the time left *crosses* a mark between two
    // checks, so pausing and resuming inside the last minute can't repeat
    // them, and waking a sleeping phone after the level ended skips them.
    let prevLeft = endsAt - Date.now();
    const check = () => {
      if (advanced) return;
      const t = Date.now();
      if (t < endsAt) {
        const left = endsAt - t;
        if (maxTime > 120 && prevLeft > 60_000 && left <= 60_000) {
          playSound("warning");
          say(ONE_MINUTE);
          toast("One minute left in this level", { duration: 4000 });
        } else if (left <= 5_000 && Math.ceil(left / 1000) < Math.ceil(prevLeft / 1000)) {
          playSound("tick");
        }
        prevLeft = left;
        setNow(t);
        return;
      }
      advanced = true;
      if (schedule) {
        // Scheduled: move straight on, and keep the clock running. After a
        // long sleep this may cover several levels; catchUpSchedule finds
        // the one in force now and its real end time.
        applyScheduleAdvance(
          schedule,
          catchUpSchedule(schedule.levels, schedule.index, blindLevel, endsAt, t, maxTime / 60),
          t,
        );
        return;
      }
      setEndsAt(null);
      setRemainingMs(0);
      setNow(t);
      playSound("level");
      say("Time to put the blinds up.");
      const lateMin = Math.floor((t - endsAt) / 60_000);
      toast.warning(
        lateMin >= 1
          ? `That level ended ${lateMin} min ago. Put the blinds up!`
          : "That's the level done. Put the blinds up!",
        { duration: 6000 },
      );
    };
    const interval = setInterval(check, 250);
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", check);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("focus", check);
    };
    // The level's end time re-arms the clock; the schedule and level number
    // are read when a level ends. The helpers are recreated every render and
    // only touch state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt, schedule, blindLevel, maxTime]);

  // When the timer is expired, "Start" auto-advances to the next blind level
  // (doubles SB/BB, keeps the same level duration) and resumes — saves a trip
  // to the config dialog when you just want to keep the game moving.
  const advanceToNextLevel = () => {
    if (schedule) {
      // Same step the clock takes on its own, starting now.
      const t = Date.now();
      applyScheduleAdvance(
        schedule,
        catchUpSchedule(schedule.levels, schedule.index, blindLevel, t, t, maxTime / 60),
        t,
      );
      return;
    }
    const nextSb = Number((smallBlind * 2).toFixed(2));
    const nextBb = Number((bigBlind * 2).toFixed(2));
    setSmallBlind(nextSb);
    setBigBlind(nextBb);
    loadLevel(maxTime, true);
    setBlindLevel((prev) => prev + 1);
    toast.success(`Blinds up: ${blindWords(nextSb)} / ${blindWords(nextBb)}`);
    say(spokenLevel(`Level ${blindLevel + 1} · ${blindWords(nextSb)}/${blindWords(nextBb)}`));
    addEvent({
      type: "level",
      label: `Level ${blindLevel + 1} · ${blindWords(nextSb)}/${blindWords(nextBb)}`,
    });
  };

  const toggleTimer = () => {
    if (timeLeft === 0) {
      advanceToNextLevel();
      return;
    }
    if (isRunning) {
      pauseTimer();
      playSound("pause");
    } else {
      startTimer();
      playSound("resume");
    }
  };
  // E3: Reset used to clear the clock with no way back. Snapshot exactly
  // what loadLevel touches — whether the level was running and how much
  // time was left on it — before resetting, so Undo can put the clock back
  // exactly where it was. One level of undo (the state right before the
  // most recent Reset), not a full history.
  const resetTimer = () => {
    const wasRunning = isRunning;
    const msLeft = endsAt !== null ? Math.max(0, endsAt - Date.now()) : remainingMs;
    loadLevel(maxTime, false);
    showUndoBanner("Clock reset", () => loadLevel(Math.round(msLeft / 1000), wasRunning));
  };

  // The manual override. With a schedule it pre-fills the next scheduled
  // playing level (skipping a break); applying it jumps the schedule there.
  // Once the schedule has run out, or with none, it pre-fills 2x blinds
  // (or the next step, when the schedule was going up steadily).
  const openConfig = () => {
    const target = schedule ? nextPlayingIndex(schedule.levels, schedule.index) : null;
    if (schedule && target !== null && target < schedule.levels.length) {
      const l = schedule.levels[target];
      setEditSmallBlind(l.sb);
      setEditBigBlind(l.bb);
      setEditTimerMinutes(l.minutes);
      setEditScheduleIndex(target);
    } else {
      // Past the end of a steady climb, carry on climbing rather than double.
      const last = schedule && levelAt(schedule.levels, schedule.levels.length);
      const next = last && last.sb === smallBlind && last.bb === bigBlind ? followingLevel(schedule.levels) : null;
      setEditSmallBlind(next?.sb ?? Number((smallBlind * 2).toFixed(2)));
      setEditBigBlind(next?.bb ?? Number((bigBlind * 2).toFixed(2)));
      setEditTimerMinutes(Math.round(maxTime / 60));
      setEditScheduleIndex(null);
    }
    setShowConfig(true);
  };

  const applyConfig = () => {
    const sb = parseFloat(editSmallBlind as string) || 0;
    const bb = parseFloat(editBigBlind as string) || 0;
    const tm = parseInt(editTimerMinutes as string) || 0;

    if (sb <= 0) {
      toast.error("Put in a small blind first.");
      return;
    }
    if (bb <= sb) {
      toast.error("The big blind needs to be more than the small one.");
      return;
    }
    if (tm < 1) {
      toast.error("The level needs to last at least a minute.");
      return;
    }

    setSmallBlind(sb);
    setBigBlind(bb);

    const newMax = tm * 60;
    setMaxTime(newMax);
    // Changing the blinds mid-level doesn't stop the clock.
    loadLevel(newMax, isRunning || timeLeft === 0);

    setBlindLevel((prev) => prev + 1);
    if (schedule) {
      // Carry on from the level that was pre-filled (or stay in the repeating
      // tail); the next automatic step follows the schedule from there.
      setSchedule({
        levels: schedule.levels,
        index: editScheduleIndex ?? schedule.levels.length,
      });
    }
    setShowConfig(false);
    toast.success(`Blinds up: ${blindWords(sb)} / ${blindWords(bb)}`);
    addEvent({ type: "level", label: `Level ${blindLevel + 1} · ${blindWords(sb)}/${blindWords(bb)}` });
    say(spokenLevel(`Level ${blindLevel + 1} · ${blindWords(sb)}/${blindWords(bb)}`));
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const fillPct = Math.max(0, Math.min(100, (timeLeft / (maxTime || 1)) * 100));
  const lowTime = timeLeft > 0 && timeLeft < 60;
  const expired = timeLeft === 0;
  const onBreak = isOnBreak(schedule);

  return {
    schedule,
    setSchedule,
    maxTime,
    setMaxTime,
    endsAt,
    remainingMs,
    now,
    isRunning,
    timeLeft,
    showConfig,
    setShowConfig,
    editSmallBlind,
    setEditSmallBlind,
    editBigBlind,
    setEditBigBlind,
    editTimerMinutes,
    setEditTimerMinutes,
    editScheduleIndex,
    blindLevel,
    setBlindLevel,
    smallBlind,
    setSmallBlind,
    bigBlind,
    setBigBlind,
    toggleTimer,
    resetTimer,
    openConfig,
    applyConfig,
    advanceToNextLevel,
    formatTime,
    fillPct,
    lowTime,
    expired,
    onBreak,
  };
}
