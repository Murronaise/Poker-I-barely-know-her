"use client";

import { useState, useEffect, useRef, useMemo, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import {
  Play,
  Pause,
  RotateCcw,
  Pizza,
  CircleDollarSign,
  Settings,
  ArrowRightSquare,
  Plus,
  Skull,
  Keyboard,
  ArrowUp,
  Undo2,
  UserPlus,
  Armchair,
  Coins,
  Clock,
  ChevronDown,
} from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import LiveGameSaveIndicator from "@/components/LiveGameSaveIndicator";
import {
  clearLiveGameId,
  saveLiveGameState,
  type LiveGameSnapshot,
} from "@/lib/live-game-store";
import { clearOfflineResumeGameId } from "@/lib/offline-resume";
import {
  LiveGameSyncController,
} from "@/lib/live-games-db";
import { playSound, preloadGameSounds } from "@/lib/sound-pack";
import SoundControl from "@/components/SoundControl";
import { supabase } from "@/lib/supabase";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { playedAtFromEvents, saveFinalizedGame } from "@/lib/games-db";
import { clearGameStoreCache } from "@/lib/game-store";
import { DEFAULT_VENUE } from "@/lib/local-store";
import { TEST_GAME_PARAM, markTestGameEnded } from "@/lib/test-games";
import TestGameBanner from "@/components/TestGameBanner";
import ChipCounter, { ChipBalanceFlag } from "@/components/host-tools/ChipCounter";
import TvCastButton, { TvCastSheet } from "@/components/host-tools/TvCast";
import { SeatDrawReveal } from "@/components/host-tools/SeatDraw";
import { drawSeats, type SeatDraw } from "@/lib/seat-draw";
import { loadRememberedChipSet, hasCounts, stackPence, type ChipCountState, type ChipDenom } from "@/lib/chip-count";
import { applyExchangeToRow, describeExchangeEvent, type ChipCountMap } from "@/lib/chip-requests";
import { toast } from "sonner";
import { AnimatePresence } from "framer-motion";
import {
  rebuyPresetsFor,
  calculateSessionDuration,
  type GameEvent,
  type KnownPlayer,
  type PlayerState,
} from "./types";
import TableAudit from "./TableAudit";
import EventLog from "./EventLog";
import EventCorrectionSheet from "./EventCorrectionSheet";
import ChipMismatchSheet from "./ChipMismatchSheet";
import ChipRequestsPanel from "./ChipRequestsPanel";
import MobileActionBar from "./MobileActionBar";
import MoreMenu from "./MoreMenu";
import UndoBanner, { type UndoBannerState } from "./UndoBanner";
import { latestOpenBust, planCorrection, type CorrectionKind } from "./corrections";
import ResultsScreen, { NoPlayersScreen } from "./ResultsScreen";
import { AddPlayerDialog, AdvanceLevelDialog, EndGameConfirmDialog, ShortcutsDialog } from "./dialogs";
import { formatMoney } from "@/lib/money";
import {
  catchUpSchedule,
  decodeScheduleParam,
  isOnBreak,
  levelAt,
  nextLevelText,
  nextPlayingIndex,
  stepLabel,
  type BlindScheduleState,
  type CatchUpResult,
} from "@/lib/blind-schedule";

export default function LiveGameBoard({
  gameId,
  restored,
  sync,
}: {
  gameId: string;
  /** Snapshot to resume from (local or cloud), or null for a fresh game. */
  restored: LiveGameSnapshot | null;
  sync: LiveGameSyncController;
}) {
  const searchParams = useSearchParams();
  const syncStatus = useSyncExternalStore(sync.subscribe, sync.getStatus, sync.getStatus);

  const playersQuery = searchParams.getAll("players");
  const hasPlayersInUrl = playersQuery.length > 0;
  const sbQuery = searchParams.get("sb") || "0.10";
  const bbQuery = searchParams.get("bb") || "0.20";
  const timerQuery = searchParams.get("timer") || "15";
  const buyInQuery = parseFloat(searchParams.get("buyin") || "0") || 0;
  const venueQuery = searchParams.get("venue") || "";

  const initialMinutes = parseInt(timerQuery, 10) || 15;
  // A game restored on another device opens as a bare /games/<id>, so the
  // venue travels inside the snapshot too.
  const venue = venueQuery || restored?.meta?.venue || DEFAULT_VENUE;
  // Same reasoning as venue: a game restored on another device opens as a
  // bare /games/<id>, so the night's buy-in (used to size the rebuy chips)
  // has to travel inside the snapshot too, not just the URL.
  const defaultBuyIn = buyInQuery || restored?.meta?.defaultBuyIn || 0;
  // Admin test game: never saved to `games` (see src/lib/test-games.ts).
  const isTest = restored ? restored.meta?.test === true : searchParams.get(TEST_GAME_PARAM) === "1";

  // `restored` (from LiveGameBootstrap) overrides the URL-derived initial
  // state so a refresh, a reopened tab, or another device resumes buy-ins,
  // busts, rebuys, the event log, blinds and the timer instead of resetting.

  // Blind schedule (src/lib/blind-schedule.ts). A restored game keeps
  // whatever it had (none, for games from older builds); a fresh one reads
  // the `schedule` URL param from the create page. With a schedule the clock
  // moves itself onto the next level when one ends.
  const [schedule, setSchedule] = useState<BlindScheduleState | undefined>(() => {
    if (restored) return restored.schedule;
    const levels = decodeScheduleParam(searchParams.get("schedule"));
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

  // E3: bottom-anchored Undo banner (thumb zone) shared by bust, rebuy and
  // timer-reset — see UndoBanner.tsx. A new action replaces whatever banner
  // is already showing (same correction pattern as a rapid double bust/
  // rebuy already used) rather than stacking a second one.
  const [undoBanner, setUndoBanner] = useState<UndoBannerState | null>(null);
  const undoBannerKeyRef = useRef(0);
  const showUndoBanner = (message: string, onUndo: () => void) => {
    undoBannerKeyRef.current += 1;
    setUndoBanner({ key: undoBannerKeyRef.current, message, onUndo });
  };

  // Config Override State
  const [showConfig, setShowConfig] = useState(false);
  // E9: below `xl`, the Timer card / TableAudit / EventLog fold away behind
  // the compact blinds-and-time strip above the player list — collapsed by
  // default so players are the first thing the host sees. Always expanded
  // at `xl` and up regardless of this (desktop/tablet is unchanged).
  const [showTimerDetails, setShowTimerDetails] = useState(false);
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

  // Player State — every player starts with the default buy-in supplied on
  // the create form (or 0 to leave blank). Players can still rebuy or edit.
  const [players, setPlayers] = useState<PlayerState[]>(() => {
    if (restored) return restored.players;
    if (playersQuery.length > 0) {
      return playersQuery.map((p) => ({ name: p, buyIn: buyInQuery, foodSpend: 0, cashOut: null }));
    }
    return [
      { name: "Player A", buyIn: buyInQuery, foodSpend: 0, cashOut: null },
      { name: "Player B", buyIn: buyInQuery, foodSpend: 0, cashOut: null },
    ];
  });

  // Raw string buffers for the buy-in / food / cash-out inputs, keyed by
  // `${player}::${field}`. Without this, controlled inputs derive their
  // value from the numeric state, so typing "2." gets parsed to 2 and
  // re-rendered as "2" — the trailing "." is wiped before you can type the
  // pence. The draft holds the literal keystrokes while focused and is
  // cleared on blur (or when an action like rebuy/bust mutates the field
  // out from under the user).
  const [inputDrafts, setInputDrafts] = useState<Record<string, string>>({});
  const draftKey = (name: string, field: "buyIn" | "foodSpend" | "cashOut") =>
    `${name}::${field}`;
  const clearDraft = (name: string, field: "buyIn" | "foodSpend" | "cashOut") => {
    setInputDrafts((d) => {
      const k = draftKey(name, field);
      if (!(k in d)) return d;
      const rest = { ...d };
      delete rest[k];
      return rest;
    });
  };
  const displayMoney = (
    name: string,
    field: "buyIn" | "foodSpend" | "cashOut",
    numeric: number | null
  ): string => {
    const draft = inputDrafts[draftKey(name, field)];
    if (draft !== undefined) return draft;
    if (numeric === null || numeric === 0) return "";
    return String(numeric);
  };

  const [showResults, setShowResults] = useState(false);
  // Set once saveFinalizedGame succeeds; gates the end-screen Share button.
  const [gameSaved, setGameSaved] = useState(false);
  // True while End Game's save is in flight. The ref blocks a double tap in
  // the same tick (before React re-renders); the state greys the button.
  const [finalizing, setFinalizing] = useState(false);
  const finalizingRef = useRef(false);
  // E2: one consistent confirm sheet between validation passing and the
  // actual finalize — see calculateResults/finalizeGame below.
  const [showEndGameConfirm, setShowEndGameConfirm] = useState(false);
  // B6: "who's wrong?" sheet opened by calculateResults on a chip mismatch,
  // replacing the old toast-based Auto-Balance action — see
  // ChipMismatchSheet.tsx.
  const [showChipMismatchSheet, setShowChipMismatchSheet] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  // "Add player" dialog (late arrivals), see addPlayerMidGame.
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [addName, setAddName] = useState("");
  const [addBuyIn, setAddBuyIn] = useState("");
  // Host tools (src/components/host-tools): seat draw and chip counter.
  // Both results ride in the snapshot so a reload or spectator sees them.
  const [seating, setSeating] = useState<SeatDraw | undefined>(restored?.seating);
  const [chips, setChips] = useState<ChipCountState | undefined>(restored?.chips);
  // Set by the Auto-Balance toast action when it last evened out a chip-count
  // mismatch (positive = chips counted over the pot, negative = short); reset
  // to null by every OTHER path that changes a cashOut, so a stale value from
  // an old auto-balance never rides along after a manual fix makes it moot.
  const [chipDiscrepancyPence, setChipDiscrepancyPence] = useState<number | null>(null);
  const [hostTool, setHostTool] = useState<
    null | { kind: "seats"; animate: boolean } | { kind: "chips"; initialSet: ChipDenom[] }
  >(null);
  const [events, setEvents] = useState<GameEvent[]>(() => {
    if (restored) {
      return restored.events.map((e) => ({ ...e, ts: new Date(e.ts) }));
    }
    return [{ id: 0, type: "start", label: "Session started", ts: new Date() }];
  });
  const nextEventId = useRef(
    restored ? Math.max(0, ...restored.events.map((e) => e.id)) + 1 : 1,
  );
  const addEvent = (ev: Omit<GameEvent, "id" | "ts">, ts: Date = new Date()): number => {
    const id = nextEventId.current++;
    setEvents((prev) => [{ ...ev, id, ts }, ...prev]);
    return id;
  };
  // The event whose correction sheet is open (tap a row in the log).
  const [fixingId, setFixingId] = useState<number | null>(null);
  const [showTv, setShowTv] = useState(false);
  // Latest players/events for handlers that outlive a render (the Undo
  // action on a toast), so they never act on a stale table.
  const liveRef = useRef({ players: [] as PlayerState[], events: [] as GameEvent[] });
  useEffect(() => {
    liveRef.current = { players, events };
  });
  const [sessionSeconds, setSessionSeconds] = useState(0);

  // Sound cues live in lib/sound-pack.ts; mute and volume are a saved
  // per-device setting there (the SoundControl button next to the timer).

  // Once-per-session guard so React Strict Mode's effect double-run in
  // dev (and any Fast Refresh remount in dev) can't fire the start cue
  // twice — once we've played it, we never play it again for this
  // component instance.
  const startSoundPlayedRef = useRef(false);

  // Warm the audio cache so the first rebuy/bust of the night plays
  // without the "tap → silence → sound" lag of a cold fetch. On a fresh
  // session (no restored snapshot) we also fire the card-shuffle start
  // cue once. A short delay lets the audio context settle so the very
  // first play() call doesn't get rejected by autoplay policy.
  useEffect(() => {
    preloadGameSounds();
    if (restored || startSoundPlayedRef.current) return;
    startSoundPlayedRef.current = true;
    const t = setTimeout(() => playSound("start"), 250);
    return () => clearTimeout(t);
  }, [restored]);

  // Everyone in the `players` table — avatars for the table, and the
  // picker in the "Add player" dialog.
  const [knownPlayers, setKnownPlayers] = useState<KnownPlayer[]>([]);

  // Fetch Avatars
  useEffect(() => {
    async function fetchAvatars() {
      try {
        const { data } = await supabase.from("players").select("name, avatar_url");
        if (data) {
          setKnownPlayers(
            data
              .filter((d): d is { name: string; avatar_url: string | null } => typeof d.name === "string")
              .map((d) => ({ name: d.name, avatar_url: d.avatar_url ?? undefined })),
          );
          setPlayers((prev) =>
            prev.map((p) => {
              const match = data.find((dbP) => dbP.name === p.name);
              return match ? { ...p, avatar_url: match.avatar_url } : p;
            })
          );
        }
      } catch {
        // ignore
      }
    }
    fetchAvatars();
  }, []);

  // Nothing to persist on the "No Players" screen (no URL players, nothing
  // restored): the default placeholder roster must never reach the cloud.
  const noPlayers = !hasPlayersInUrl && !restored;
  // The timer's saved form only changes on start / pause / level change:
  // `endsAt` is fixed while running and `remainingMs` is fixed while paused,
  // so the once-a-second re-render clock never counts as an edit.
  const lastContentRef = useRef<{ key: string; updatedAt: number } | null>(null);
  const lastSnapshotRef = useRef<LiveGameSnapshot | null>(null);

  // Persist the live game on every user-visible change (rebuy, bust, blind
  // change, timer start/pause, ...): synchronously to sessionStorage for
  // refreshes, and to the cloud autosave, which debounces and retries on its
  // own. `updatedAt` only moves when the content actually changes, so
  // reopening a game doesn't make a stale copy look newer than the cloud.
  useEffect(() => {
    if (showResults || !gameId || noPlayers) return;
    const serializedEvents = events.map((e) => ({ ...e, ts: e.ts.toISOString() }));
    const blinds = { smallBlind, bigBlind, blindLevel };
    // avatar_url is display-only and arrives async after mount; leave it out
    // of the change key so fetching avatars isn't treated as an edit.
    const key = JSON.stringify([
      players.map((p) => [p.name, p.buyIn, p.foodSpend, p.cashOut]),
      serializedEvents,
      blinds,
      maxTime,
      endsAt,
      endsAt === null ? remainingMs : null,
      seating ?? null,
      chips ?? null,
      schedule ?? null,
    ]);
    const prev = lastContentRef.current;
    const changed = !prev || prev.key !== key;
    const updatedAt = !prev
      ? (restored?.updatedAt ?? Date.now())
      : changed
        ? Math.max(Date.now(), prev.updatedAt + 1)
        : prev.updatedAt;
    lastContentRef.current = { key, updatedAt };
    const snapshot: LiveGameSnapshot = {
      v: 3,
      updatedAt,
      meta: {
        venue,
        ...(defaultBuyIn > 0 ? { defaultBuyIn } : {}),
        ...(isTest ? { test: true } : {}),
      },
      players,
      events: serializedEvents,
      // A running level is saved as running with its end time, so a reload
      // or another device carries on with the right time left, and
      // spectators run their clock from `endsAt` between saves.
      timer: {
        maxTime,
        timeLeft,
        isRunning: endsAt !== null,
        endsAt,
        remainingMs: endsAt === null ? remainingMs : Math.max(0, timeLeft * 1000),
      },
      blinds,
      ...(seating ? { seating } : {}),
      ...(chips ? { chips } : {}),
      ...(schedule ? { schedule } : {}),
    };
    lastSnapshotRef.current = snapshot;
    if (changed) saveLiveGameState(gameId, snapshot);
    sync.update(snapshot);
    // `timeLeft` is deliberately not a dependency: it moves every second
    // while running, but `endsAt` already pins the running clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, players, events, maxTime, smallBlind, bigBlind, blindLevel, showResults, endsAt, remainingMs, noPlayers, venue, defaultBuyIn, isTest, restored, sync, seating, chips, schedule]);

  // Flush to the cloud when the page is hidden (app switch, iOS backgrounding
  // the home-screen app, screen lock) or unloaded (tab close). The timer
  // needs no patching here: a running level is stored by its end time.
  useEffect(() => {
    if (showResults || noPlayers) return;
    const flush = () => {
      // endsAt is a fixed wall-clock time, so the last snapshot is already
      // accurate; no need to re-stamp the clock on exit.
      const snap = lastSnapshotRef.current;
      if (!snap) return;
      sync.flushOnExit(snap);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, [gameId, showResults, noPlayers, sync]);

  // When the session started, from the restored "start" event; a fresh game
  // starts now. Parsed here (pure) and read inside the clock effect.
  const restoredStartMs = useMemo(() => {
    const start = restored?.events.find((e) => e.type === "start");
    const ms = start ? Date.parse(start.ts) : NaN;
    return Number.isFinite(ms) ? ms : null;
  }, [restored]);

  // Session elapsed clock — capture the start time inside the effect so we
  // never read `Date.now()` during render (impure) or touch a ref outside an
  // effect/handler. A restored game keeps counting from its real start.
  useEffect(() => {
    const start = restoredStartMs ?? Date.now();
    const interval = setInterval(() => {
      setSessionSeconds(Math.floor((Date.now() - start) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [restoredStartMs]);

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
      toast(`Final level again — blinds stay ${formatMoney(smallBlind)} / ${formatMoney(bigBlind)}`, {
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
      addEvent({ type: "level", label: stepLabel(step, formatMoney) }, new Date(step.startedAt));
    }
    const blinds = `${formatMoney(level.sb)} / ${formatMoney(level.bb)}`;
    const lateMin = r.steps.length > 0 ? Math.floor((at - r.steps[0].startedAt) / 60_000) : 0;
    const missed = r.steps.length > 1 || lateMin >= 1;
    if (missed) {
      const n = r.steps.length;
      toast.success(
        level.isBreak
          ? `Clock moved on ${n} level${n === 1 ? "" : "s"} while away — on a break`
          : `Clock moved on ${n} level${n === 1 ? "" : "s"} while away — blinds now ${blinds}`,
        { duration: 8000 },
      );
    } else if (level.isBreak) {
      toast.success(`Break — ${level.minutes} min`, { duration: 6000 });
    } else {
      toast.success(`Level up — blinds now ${blinds}`);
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
      const lateMin = Math.floor((t - endsAt) / 60_000);
      toast.warning(
        lateMin >= 1
          ? `Blind level expired ${lateMin} min ago — bump the blinds!`
          : "Blind level expired — bump the blinds!",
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

  // Keep the screen awake while the game is on the table, so the host's
  // phone doesn't lock mid-level. Wake locks are dropped by the browser
  // whenever the page is hidden, so re-request on return. Unsupported
  // browsers (older iOS Safari) or a refused request just fall back to the
  // normal screen timeout; the wall-clock timer above stays right anyway.
  useEffect(() => {
    if (showResults || noPlayers) return;
    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== "visible" || (sentinel && !sentinel.released)) return;
      try {
        const s = await navigator.wakeLock.request("screen");
        if (cancelled) {
          void s.release();
          return;
        }
        sentinel = s;
      } catch {
        // Battery saver, permissions policy, etc. Not worth bothering the host.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      if (sentinel && !sentinel.released) void sentinel.release();
    };
  }, [showResults, noPlayers]);

  // Keyboard Shortcuts: Space toggle, R reset, B advance level, ? help
  const timerKeysRef = useRef<{ toggle: () => void; reset: () => void; advance: () => void }>({
    toggle: () => {},
    reset: () => {},
    advance: () => {},
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Always allow Escape to close modals
      if (e.key === "Escape") {
        if (showEndGameConfirm) { setShowEndGameConfirm(false); return; }
        if (showChipMismatchSheet) { setShowChipMismatchSheet(false); return; }
        if (showConfig) { setShowConfig(false); return; }
        if (showHelp) { setShowHelp(false); return; }
        if (showAddPlayer) { setShowAddPlayer(false); return; }
      }

      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }
      if (showResults || showConfig || showAddPlayer || showEndGameConfirm || showChipMismatchSheet || hostTool) return;

      if (e.code === "Space") {
        e.preventDefault();
        // Same as the button: next level if expired, otherwise start/pause.
        timerKeysRef.current.toggle();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        timerKeysRef.current.reset();
      } else if (e.key === "b" || e.key === "B") {
        e.preventDefault();
        timerKeysRef.current.advance();
      } else if (e.key === "?") {
        e.preventDefault();
        setShowHelp((h) => !h);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [showResults, showConfig, showHelp, showAddPlayer, showEndGameConfirm, showChipMismatchSheet, hostTool]);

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
    toast.success(`Level up — blinds now ${formatMoney(nextSb)} / ${formatMoney(nextBb)}`);
    addEvent({
      type: "level",
      label: `Level ${blindLevel + 1} · ${formatMoney(nextSb)}/${formatMoney(nextBb)}`,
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
  // Once the schedule has run out, or with none, it pre-fills 2x blinds.
  const openConfig = () => {
    const target = schedule ? nextPlayingIndex(schedule.levels, schedule.index) : null;
    if (schedule && target !== null && target < schedule.levels.length) {
      const l = schedule.levels[target];
      setEditSmallBlind(l.sb);
      setEditBigBlind(l.bb);
      setEditTimerMinutes(l.minutes);
      setEditScheduleIndex(target);
    } else {
      setEditSmallBlind(Number((smallBlind * 2).toFixed(2)));
      setEditBigBlind(Number((bigBlind * 2).toFixed(2)));
      setEditTimerMinutes(Math.round(maxTime / 60));
      setEditScheduleIndex(null);
    }
    setShowConfig(true);
  };

  // The keyboard listener is registered once per modal/blind change; it
  // reaches the current timer handlers through this ref so it never acts on
  // a stale `endsAt`.
  useEffect(() => {
    timerKeysRef.current = { toggle: toggleTimer, reset: resetTimer, advance: openConfig };
  });

  const applyConfig = () => {
    const sb = parseFloat(editSmallBlind as string) || 0;
    const bb = parseFloat(editBigBlind as string) || 0;
    const tm = parseInt(editTimerMinutes as string) || 0;

    if (bb <= sb) {
      toast.error("Big blind must be greater than the small blind.");
      return;
    }

    setSmallBlind(sb);
    setBigBlind(bb);

    const newMax = tm * 60;
    setMaxTime(newMax);
    loadLevel(newMax, false);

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
    toast.success(`Level advanced — now ${formatMoney(sb)} / ${formatMoney(bb)}`);
    addEvent({ type: "level", label: `Level ${blindLevel + 1} · ${formatMoney(sb)}/${formatMoney(bb)}` });
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const setPlayerInput = (name: string, field: keyof PlayerState, val: string) => {
    // Preserve the raw keystrokes so "2." and "0.5" survive a re-render.
    // parseFloat would otherwise strip the trailing "." / leading "0" and
    // make decimal entry impossible. The draft is committed back to numeric
    // state on blur via clearDraft + the value parsed below.
    if (field === "buyIn" || field === "foodSpend" || field === "cashOut") {
      setInputDrafts((d) => ({ ...d, [draftKey(name, field)]: val }));
    }
    // A manual cash-out edit makes any earlier auto-balance stale.
    if (field === "cashOut") setChipDiscrepancyPence(null);
    setPlayers((prev) =>
      prev.map((p) => {
        if (p.name !== name) return p;
        // Clamp to >= 0 across the board — there's no legitimate negative
        // buy-in, cash-out, or food spend, and accepting one silently lets
        // the chip-mismatch check downstream paper over a typo by an even
        // split across players who didn't type a bad number.
        if (field === "cashOut") {
          if (val === "") return { ...p, cashOut: null };
          const num = parseFloat(val);
          if (!Number.isFinite(num) || num < 0) return { ...p, cashOut: 0 };
          return { ...p, cashOut: num };
        }
        if (val === "") return { ...p, [field]: 0 };
        const num = parseFloat(val);
        if (!Number.isFinite(num) || num < 0) return { ...p, [field]: 0 };
        return { ...p, [field]: num };
      })
    );
  };

  // Bust and rebuy act at once (no confirm dialog); the toast carries an
  // Undo that goes through the same correction path as the event log.
  const bustPlayer = (name: string) => {
    setPlayers((prev) => prev.map((p) => (p.name === name ? { ...p, cashOut: 0 } : p)));
    setChipDiscrepancyPence(null);
    clearDraft(name, "cashOut");
    playSound("bust");
    const id = addEvent({ type: "bust", player: name, label: `${name} busted out` });
    showUndoBanner(`${name} busted out — cash-out set to £0.`, () => applyCorrection(id, "unbust"));
  };

  /** The Undo button on a cashed-out player. */
  const undoBust = (name: string) => {
    const player = liveRef.current.players.find((p) => p.name === name);
    // Link the undo to the bust it reverses, so the log shows it as undone.
    const bust = player?.cashOut === 0 ? latestOpenBust(name, liveRef.current.events) : null;
    setPlayers((prev) => prev.map((p) => (p.name === name ? { ...p, cashOut: null } : p)));
    setChipDiscrepancyPence(null);
    clearDraft(name, "cashOut");
    playSound("undo");
    // Keep the cashout tracker in sync — undoing a bust resets the
    // input to empty, so the next legitimate cashout should fire a
    // fresh sound and not be suppressed as "already logged".
    setLastLoggedCashOuts((s) => ({ ...s, [name]: null }));
    addEvent({
      type: "undo",
      player: name,
      label: `${name} bust undone`,
      ...(bust ? { reverts: bust.id } : {}),
    });
  };

  const rebuyPlayer = (name: string, amount: number) => {
    setPlayers((prev) =>
      prev.map((p) =>
        p.name === name ? { ...p, buyIn: Number((p.buyIn + amount).toFixed(2)) } : p
      )
    );
    clearDraft(name, "buyIn");
    playSound("rebuy");
    const id = addEvent({ type: "rebuy", player: name, amount, label: `${name} rebought +${formatMoney(amount)}` });
    // Preset rebuys already log themselves, so the onBlur on the buy-in
    // input must not double-log the same delta. Sync the tracker now.
    setLastLoggedBuyIns((s) => ({
      ...s,
      [name]: Number(((s[name] ?? 0) + amount).toFixed(2)),
    }));
    showUndoBanner(`${name} rebought +${formatMoney(amount)}`, () => applyCorrection(id, "remove"));
  };

  /**
   * Correct an earlier event from the log (or from a toast's Undo): changes
   * the player, appends an "undo" event that points at the original, plays
   * the undo cue and syncs like any other change. Returns false, after
   * telling the host why, when later changes depend on the event.
   */
  const applyCorrection = (eventId: number, kind: CorrectionKind, amount?: number): boolean => {
    const { players: ps, events: evs } = liveRef.current;
    const ev = evs.find((e) => e.id === eventId);
    if (!ev) {
      toast.error("That event is no longer in the log.");
      return false;
    }
    const plan = planCorrection(ev, kind, evs, ps, amount);
    if (!plan.ok) {
      toast.error(plan.reason, { duration: 8000 });
      return false;
    }
    const name = plan.player;
    setPlayers((prev) => prev.map((p) => (p.name === name ? { ...p, ...plan.patch } : p)));
    if (plan.patch.buyIn !== undefined) {
      clearDraft(name, "buyIn");
      setLastLoggedBuyIns((s) => ({ ...s, [name]: plan.patch.buyIn as number }));
    }
    if (plan.patch.cashOut === null) {
      clearDraft(name, "cashOut");
      setLastLoggedCashOuts((s) => ({ ...s, [name]: null }));
    }
    addEvent(plan.event);
    playSound("undo");
    toast.success(plan.summary);
    return true;
  };

  // Baselines for the per-player onBlur trackers. Computed once at mount
  // from the restored snapshot or the URL/defaults so the refs start out
  // matching the initial state — no spurious event-log entry or cue when
  // the user blurs a field they haven't actually changed.
  const initialBaseline = useMemo(() => {
    const baselinePlayers =
      restored?.players ??
      (playersQuery.length > 0
        ? playersQuery.map((n) => ({ name: n, buyIn: buyInQuery, cashOut: null as number | null }))
        : [
            { name: "Player A", buyIn: buyInQuery, cashOut: null as number | null },
            { name: "Player B", buyIn: buyInQuery, cashOut: null as number | null },
          ]);
    const buyIns: Record<string, number> = {};
    const cashOuts: Record<string, number | null> = {};
    baselinePlayers.forEach((p) => {
      buyIns[p.name] = p.buyIn;
      cashOuts[p.name] = p.cashOut;
    });
    return { buyIns, cashOuts };
    // Intentionally mount-only — `restored`, `playersQuery`, and
    // `buyInQuery` are themselves stable for the life of the component
    // (they come from useSearchParams / sessionStorage at first render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tracks the buy-in value we've already logged an event for, per player.
  // Rebuys keep this in sync directly (they log themselves); the buy-in
  // input's onBlur compares against it to log direct edits exactly once.
  // Modelled as state rather than a ref so the React Compiler is happy
  // to let event handlers read it during render — refs-during-render
  // gets flagged, plain state doesn't.
  const [lastLoggedBuyIns, setLastLoggedBuyIns] = useState<Record<string, number>>(
    () => initialBaseline.buyIns,
  );
  // Same idea for cash-outs — suppresses the cashout cue from re-firing
  // on every keystroke and every minor adjustment. First transition
  // from "empty" to a positive number triggers the sound; subsequent
  // edits stay silent.
  const [lastLoggedCashOuts, setLastLoggedCashOuts] = useState<Record<string, number | null>>(
    () => initialBaseline.cashOuts,
  );

  const commitCashOutChange = (name: string) => {
    const player = players.find((p) => p.name === name);
    if (!player) return;
    const prev = lastLoggedCashOuts[name];
    const next = player.cashOut;
    if (prev === next) return;
    if (prev === null && next !== null && next > 0) {
      // First time this player has typed a positive cash-out — they're
      // walking away in profit (or at least with chips). Bust button
      // handles the £0 / negative case with its own cue.
      playSound("cashout");
    }
    setLastLoggedCashOuts((s) => ({ ...s, [name]: next }));
  };

  const commitBuyInChange = (name: string) => {
    const player = players.find((p) => p.name === name);
    if (!player) return;
    const prev = lastLoggedBuyIns[name] ?? 0;
    const next = player.buyIn;
    if (Math.abs(next - prev) < 0.005) return;
    const delta = Number((next - prev).toFixed(2));
    playSound(prev === 0 && next > 0 ? "buyin" : "rebuy");
    if (prev === 0 && next > 0) {
      addEvent({
        type: "buyin",
        player: name,
        amount: next,
        label: `${name} bought in for ${formatMoney(next)}`,
      });
    } else {
      addEvent({
        type: "buyin",
        player: name,
        amount: delta,
        label: `${name} buy-in ${formatMoney(delta, { signed: true })} (now ${formatMoney(next)})`,
      });
    }
    setLastLoggedBuyIns((s) => ({ ...s, [name]: next }));
  };

  // ---- Add a player part way through ----
  // A late arrival joins with their own buy-in, logged at the moment they
  // sat down. After that they're an ordinary row: rebuys, bust, cash-out,
  // the end-game settlement and the saved game all just see `players`.
  const addCandidates = knownPlayers
    .filter((k) => !players.some((p) => p.name.toLowerCase() === k.name.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  const openAddPlayer = () => {
    setAddName("");
    // Default to the game's starting buy-in when the create form set one.
    setAddBuyIn(buyInQuery > 0 ? String(buyInQuery) : "");
    setShowAddPlayer(true);
  };
  const addPlayerMidGame = () => {
    const typed = addName.trim().replace(/\s+/g, " ");
    if (!typed) {
      toast.error("Pick or type the player's name.");
      return;
    }
    if (players.some((p) => p.name.toLowerCase() === typed.toLowerCase())) {
      toast.error(`${typed} is already in this game. Use Rebuy, or Undo if they busted.`);
      return;
    }
    const buyIn = addBuyIn.trim() === "" ? 0 : parseFloat(addBuyIn.replace(",", "."));
    if (!Number.isFinite(buyIn) || buyIn < 0) {
      toast.error("Enter a buy-in of £0 or more.");
      return;
    }
    const amount = Number(buyIn.toFixed(2));
    // Use the roster's spelling so stats line up with the players table.
    const known = knownPlayers.find((k) => k.name.toLowerCase() === typed.toLowerCase());
    const name = known?.name ?? typed;
    setPlayers((prev) => [
      ...prev,
      { name, avatar_url: known?.avatar_url, buyIn: amount, foodSpend: 0, cashOut: null },
    ]);
    // Baselines, so blurring their buy-in field doesn't log the join twice.
    setLastLoggedBuyIns((s) => ({ ...s, [name]: amount }));
    setLastLoggedCashOuts((s) => ({ ...s, [name]: null }));
    addEvent({
      type: "join",
      player: name,
      amount,
      label:
        amount > 0
          ? `${name} joined · bought in for ${formatMoney(amount)}`
          : `${name} joined the game`,
    });
    playSound("join");
    toast.success(`${name} added to the table.`);
    setShowAddPlayer(false);
  };

  // ---- Host tools ----
  // Seat draw: everyone still at the table (everyone, before cash-outs).
  const drawSeatsNow = () => {
    const seated = players.filter((p) => p.cashOut === null);
    const names = (seated.length >= 2 ? seated : players).map((p) => p.name);
    const draw = drawSeats(names);
    setSeating(draw);
    setHostTool({ kind: "seats", animate: true });
    addEvent({
      type: "seats",
      label: `Seats drawn · ${draw.seats[draw.dealerSeat]} deals first`,
    });
  };
  // Chip counter: a counted stack becomes that player's cash-out.
  const applyChipCounts = (next: ChipCountState, cashOuts: Record<string, number | null>) => {
    setChips(next);
    setPlayers((prev) =>
      prev.map((p) => (p.name in cashOuts ? { ...p, cashOut: cashOuts[p.name] } : p)),
    );
    setChipDiscrepancyPence(null);
    for (const name of Object.keys(cashOuts)) clearDraft(name, "cashOut");
    // Keep the cash-out cue tracker in step so blurring the table input
    // later doesn't replay it.
    setLastLoggedCashOuts((s) => ({ ...s, ...cashOuts }));
  };

  // Chip-count requests (src/lib/chip-requests.ts): a player claims a count,
  // the host independently re-counts the same chips in ChipRequestsPanel,
  // and only once it matches does either of these run. The DB row itself
  // never touches the live game — these are the only two places a
  // confirmed request actually changes anything on the table.
  //
  // Final count: identical effect to applyChipCounts above, for one player.
  const applyChipRequestFinalCount = (playerName: string, hostCounts: ChipCountMap) => {
    const set = chips?.set ?? loadRememberedChipSet();
    const counts = { ...(chips?.counts ?? {}) };
    if (hasCounts(hostCounts)) counts[playerName] = hostCounts;
    else delete counts[playerName];
    const cashOut = hasCounts(hostCounts) ? stackPence(set, hostCounts) / 100 : null;
    setChips({ set, counts });
    setPlayers((prev) => prev.map((p) => (p.name === playerName ? { ...p, cashOut } : p)));
    setChipDiscrepancyPence(null);
    clearDraft(playerName, "cashOut");
    setLastLoggedCashOuts((s) => ({ ...s, [playerName]: cashOut }));
  };

  // Exchange: net value is unchanged by construction (the host only
  // confirms once giving/receiving already balance), so this only updates
  // the chip breakdown and logs the event — cashOut and the chip-discrepancy
  // flag are deliberately left untouched.
  const applyChipRequestExchange = (playerName: string, giving: ChipCountMap, receiving: ChipCountMap) => {
    const set = chips?.set ?? loadRememberedChipSet();
    const counts = { ...(chips?.counts ?? {}) };
    counts[playerName] = applyExchangeToRow(counts[playerName], giving, receiving);
    setChips({ set, counts });
    addEvent({
      type: "exchange",
      player: playerName,
      label: describeExchangeEvent(playerName, set, giving, receiving),
    });
  };

  const totalBuyIns = players.reduce((sum, p) => sum + p.buyIn, 0);
  const totalCashOuts = players.reduce((sum, p) => sum + (p.cashOut || 0), 0);
  // Rebuy chip amounts derived from the night's buy-in (half / full / double);
  // falls back to the generic REBUY_PRESETS when there's no buy-in configured.
  const rebuyPresets = useMemo(() => rebuyPresetsFor(defaultBuyIn), [defaultBuyIn]);

  const calculateResults = () => {
    const missing = players.filter((p) => p.cashOut === null);
    if (missing.length > 0) {
      toast.error(
        `Missing Cash Out values for: ${missing.map((m) => m.name).join(", ")}. If they busted, hit BUST.`
      );
      return;
    }

    // Compare in whole pence: the database refuses a save unless buy-ins and
    // cash-outs match to the penny.
    if (Math.round(totalBuyIns * 100) !== Math.round(totalCashOuts * 100)) {
      // B6: instead of a toast offering a silent Auto-Balance, open the
      // "who's wrong?" sheet — it shows the same buy-ins/cash-outs/
      // difference plus a per-player breakdown, so the host can find and
      // fix the real error. The even-split rescale still exists, but only
      // as a de-emphasized last resort inside the sheet (see
      // ChipMismatchSheet.tsx's rescaleEvenlyPence, moved there unchanged).
      playSound("mismatch");
      setShowChipMismatchSheet(true);
      return;
    }

    // Both checks passed — ask for confirmation before finalizing. The
    // actual finalize (finalizeGame) only runs from the confirm dialog's
    // "End game" button.
    setShowEndGameConfirm(true);
  };

  // E2: the finalize tail of the old calculateResults, now triggered only by
  // EndGameConfirmDialog's "End game" button. Behavior unchanged — just
  // relocated so a confirmation sits in front of it.
  const finalizeGame = () => {
    // A second tap while a save is already running would start a second save.
    if (finalizingRef.current) return;
    setShowResults(true);
    playSound("finalize");

    // Persist the finalized game to Supabase so it shows up in History.
    // Run BEFORE clearing the live snapshot — on failure we keep the
    // sessionStorage state intact so a refresh or "Resume Live Session"
    // recovers the data and the user can retry End Game. The success
    // branch is what wipes the snapshot.
    if (isTest) {
      // Test game: keep the final snapshot in `live_games` for
      // /admin/test-games; never save to `games`, no poll, no pushes.
      if (lastSnapshotRef.current) sync.update(markTestGameEnded(lastSnapshotRef.current));
      void sync.pauseAndFlush().catch(() => {}).then(() => {
        clearLiveGameId();
        clearOfflineResumeGameId();
      });
      toast.success("Test game ended. Not saved to history or stats.");
      return;
    }
    finalizingRef.current = true;
    setFinalizing(true);
    const browserClient = createSupabaseBrowserClient();
    const durationMinutes = calculateSessionDuration(events);
    void (async () => {
      // Push the final cash-outs to the cloud copy and stop autosaving, so a
      // failed finalize can still be recovered on any device and nothing
      // re-creates the live row after it's deleted below.
      await sync.pauseAndFlush().catch(() => {});
      try {
        await saveFinalizedGame(browserClient, {
          id: gameId,
          // Dated by when the game STARTED, so a game that runs past
          // midnight stays on the night it was played.
          playedAt: playedAtFromEvents(events),
          durationMinutes,
          smallBlind,
          bigBlind,
          location: venue,
          players: players.map((p) => ({
            name: p.name,
            buyIn: p.buyIn,
            cashOut: p.cashOut ?? 0,
            food: p.foodSpend,
          })),
          chipDiscrepancyPence,
          // The full rebuy/bust/undo log for this game (B10) — saved
          // best-effort, after the save above already succeeded; see
          // saveFinalizedGame.
          events,
        });
        clearGameStoreCache();
        clearLiveGameId();
        clearOfflineResumeGameId();
        setGameSaved(true);
        toast.success("Game saved to history.");
        // The game is safely in `games`; drop the live cloud copy (retried
        // on reconnect if this fails).
        void sync.discardRemote();
      } catch (err) {
        sync.resume();
        console.error("[finalize] failed to save game:", err);
        toast.error(
          "Couldn't save the game — the live session is still recoverable from the dashboard. Try End Game again.",
          { duration: 10000 },
        );
      } finally {
        finalizingRef.current = false;
        setFinalizing(false);
      }
    })();
  };

  const fillPct = Math.max(0, Math.min(100, (timeLeft / (maxTime || 1)) * 100));
  const lowTime = timeLeft > 0 && timeLeft < 60;
  const expired = timeLeft === 0;
  const onBreak = isOnBreak(schedule);

  // ===================== Mobile Cards (memo) =====================
  // A per-player card view used on portrait phones. Same handlers as the
  // table below — inputs, rebuy chips, bust/undo button — laid out for
  // touch instead of a 7-column scrollable spreadsheet. Tablet+ keeps the
  // table because it's the right shape on a wide screen.
  const mobileCards = useMemo(() => {
    return players.map((p) => {
      const cashedOut = p.cashOut !== null;
      const net = (p.cashOut ?? 0) - p.buyIn - p.foodSpend;

      // E9: a settled player shrinks to one compact row (avatar, name, net)
      // instead of the full buy-in/food/cash-out/rebuy card — on a long
      // roster that's most of the list by the end of the night, and none of
      // it is still actionable except Undo.
      if (cashedOut) {
        return (
          <div
            key={p.name}
            className="rounded-lg border border-white/5 bg-black/30 opacity-75 px-3 py-2 flex items-center gap-2.5"
          >
            <PlayerAvatar
              name={p.name}
              avatarUrl={p.avatar_url}
              size={28}
              className="rounded-full border border-white/10 shrink-0"
            />
            <span className="text-sm font-bold flex-1 truncate">{p.name}</span>
            <span
              className={`text-sm font-black tabular-nums shrink-0 ${
                net >= 0 ? "text-[#39FF14]" : "text-red-400"
              }`}
            >
              {formatMoney(net, { signed: true })}
            </span>
            <button
              onClick={() => undoBust(p.name)}
              title="Undo cash-out"
              aria-label={`Undo ${p.name}'s cash-out`}
              className="inline-flex items-center justify-center min-h-9 min-w-9 rounded-lg bg-red-500/10 hover:bg-red-500/20 active:bg-red-500/25 text-red-400 border border-red-500/30 transition-colors shrink-0"
            >
              <Undo2 size={13} />
            </button>
          </div>
        );
      }

      return (
        <div
          key={p.name}
          className="rounded-xl border p-3 flex flex-col gap-3 transition-colors bg-white/[0.03] border-white/10"
        >
          {/* Header — avatar + name + bust */}
          <div className="flex items-center gap-3">
            <PlayerAvatar
              name={p.name}
              avatarUrl={p.avatar_url}
              size={44}
              className="rounded-full border border-white/10 shrink-0"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-base font-bold truncate">{p.name}</span>
              </div>
              <span className="text-xs text-[#39FF14]/70 tabular-nums">
                {formatMoney(p.buyIn)} in
              </span>
            </div>
            <button
              onClick={() => bustPlayer(p.name)}
              title="Mark as busted (cash-out £0)"
              className="inline-flex items-center gap-1 px-4 min-h-11 min-w-11 rounded-xl bg-white/5 hover:bg-red-500/15 active:bg-red-500/25 hover:text-red-400 hover:border-red-500/30 text-white/60 font-bold text-xs uppercase tracking-widest border border-white/10 transition-colors shrink-0"
            >
              <Skull size={14} /> Bust
            </button>
          </div>

          {/* Money inputs — 3 columns so they line up vertically */}
          <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col gap-1">
              <span className="text-xs font-bold tracking-widest uppercase text-white/50">Buy-in</span>
              <div className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm pointer-events-none">£</span>
                <input
                  type="text"
                  inputMode="decimal"
                  pattern="[0-9]*[.,]?[0-9]*"
                  aria-label={`Buy-in for ${p.name}`}
                  value={displayMoney(p.name, "buyIn", p.buyIn)}
                  onChange={(e) => setPlayerInput(p.name, "buyIn", e.target.value)}
                  onBlur={() => { clearDraft(p.name, "buyIn"); commitBuyInChange(p.name); }}
                  placeholder="0"
                  className="w-full bg-black/40 border border-white/10 rounded-md min-h-11 py-2 pl-5 pr-2 font-bold text-base text-[#39FF14] focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14] transition-all text-right tabular-nums"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-1 text-xs font-bold tracking-widest uppercase text-white/50">
                <Pizza size={10} className="text-yellow-400/70" /> Food
              </span>
              <div className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm pointer-events-none">£</span>
                <input
                  type="text"
                  inputMode="decimal"
                  pattern="[0-9]*[.,]?[0-9]*"
                  aria-label={`Food for ${p.name}`}
                  value={displayMoney(p.name, "foodSpend", p.foodSpend)}
                  onChange={(e) => setPlayerInput(p.name, "foodSpend", e.target.value)}
                  onBlur={() => clearDraft(p.name, "foodSpend")}
                  placeholder="0"
                  className="w-full bg-black/40 border border-white/10 rounded-md min-h-11 py-2 pl-5 pr-2 font-bold text-base text-yellow-400 focus:outline-none focus:border-yellow-400 focus:ring-1 focus:ring-yellow-400 transition-all text-right tabular-nums"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-bold tracking-widest uppercase text-white/50">Cash Out</span>
              <div className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm pointer-events-none">£</span>
                <input
                  type="text"
                  inputMode="decimal"
                  pattern="[0-9]*[.,]?[0-9]*"
                  aria-label={`Cash out for ${p.name}`}
                  value={displayMoney(p.name, "cashOut", p.cashOut)}
                  onChange={(e) => setPlayerInput(p.name, "cashOut", e.target.value)}
                  onBlur={() => { clearDraft(p.name, "cashOut"); commitCashOutChange(p.name); }}
                  placeholder="—"
                  className="w-full bg-black/40 border border-white/10 rounded-md min-h-11 py-2 pl-5 pr-2 font-bold text-base text-white focus:outline-none focus:border-red-400 focus:ring-1 focus:ring-red-400 transition-all text-right tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Rebuy presets + running net */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/5">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold tracking-widest uppercase text-white/50 mr-1">Rebuy</span>
              {rebuyPresets.map((amt) => (
                <button
                  key={amt}
                  onClick={() => rebuyPlayer(p.name, amt)}
                  title={`Add £${amt} to buy-in`}
                  className="inline-flex items-center justify-center gap-0.5 text-sm font-bold tracking-wider uppercase px-3 min-h-11 min-w-11 rounded-xl bg-[#39FF14]/5 hover:bg-[#39FF14]/15 active:bg-[#39FF14]/25 border border-[#39FF14]/20 hover:border-[#39FF14]/50 text-[#39FF14] transition-colors"
                >
                  <Plus size={11} />
                  {formatMoney(amt)}
                </button>
              ))}
            </div>
            <span className="text-lg font-black tabular-nums shrink-0 text-white/50">
              {formatMoney(-p.buyIn)}
            </span>
          </div>
        </div>
      );
    });
    // `inputDrafts` matters: the inputs render via displayMoney(), which reads
    // the draft buffer. A keystroke that changes the draft but not the parsed
    // number (the "." in "6.", the trailing "0" in "6.30") leaves `players`
    // untouched, so without this dep the memo wouldn't recompute and the
    // character would appear to be swallowed. `rebuyPresets` is read inside
    // too (the rebuy chip amounts).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, inputDrafts, rebuyPresets]);

  // ===================== Spreadsheet ROW (memo) =====================
  const tableBody = useMemo(() => {
    return players.map((p) => {
      const cashedOut = p.cashOut !== null;
      const net = (p.cashOut ?? 0) - p.buyIn - p.foodSpend;
      return (
        <tr
          key={p.name}
          className={`group border-b border-white/5 last:border-b-0 transition-colors ${
            cashedOut ? "opacity-60 bg-black/20" : "hover:bg-white/[0.03]"
          }`}
        >
          {/* Player */}
          <td className="px-3 md:px-4 py-4 sticky left-0 bg-[#0E1117] group-hover:bg-[#161a22] z-10">
            <div className="flex items-center gap-2.5 min-w-0">
              <PlayerAvatar
                name={p.name}
                avatarUrl={p.avatar_url}
                size={52}
                className="rounded-full border border-white/10 shrink-0"
              />
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-lg font-bold truncate">{p.name}</span>
              </div>
            </div>
          </td>

          {/* Buy-in */}
          <td className="px-2 py-4">
            <div className="relative w-28 ml-auto">
              <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm">
                £
              </span>
              <input
                type="text"
                inputMode="decimal"
                pattern="[0-9]*[.,]?[0-9]*"
                aria-label={`Buy-in for ${p.name}`}
                value={displayMoney(p.name, "buyIn", p.buyIn)}
                onChange={(e) => setPlayerInput(p.name, "buyIn", e.target.value)}
                onBlur={() => { clearDraft(p.name, "buyIn"); commitBuyInChange(p.name); }}
                placeholder="0"
                className="w-full bg-black/40 border border-white/10 rounded-md py-1 pl-5 pr-2 font-bold text-base md:text-lg text-[#39FF14] focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14] transition-all text-right tabular-nums"
              />
            </div>
          </td>

          {/* Rebuy chips */}
          <td className="px-2 py-4">
            {!cashedOut && (
              <div className="flex gap-1 justify-center">
                {rebuyPresets.map((amt) => (
                  <button
                    key={amt}
                    onClick={() => rebuyPlayer(p.name, amt)}
                    title={`Add £${amt} to buy-in`}
                    className="text-sm font-bold tracking-wider uppercase px-2 py-1 rounded-xl bg-[#39FF14]/5 hover:bg-[#39FF14]/15 border border-[#39FF14]/20 hover:border-[#39FF14]/50 text-[#39FF14] transition-colors flex items-center gap-0.5"
                  >
                    <Plus size={9} />
                    {formatMoney(amt)}
                  </button>
                ))}
              </div>
            )}
          </td>

          {/* Food */}
          <td className="px-2 py-4">
            <div className="relative w-28 ml-auto">
              <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm">
                £
              </span>
              <input
                type="text"
                inputMode="decimal"
                pattern="[0-9]*[.,]?[0-9]*"
                aria-label={`Food for ${p.name}`}
                value={displayMoney(p.name, "foodSpend", p.foodSpend)}
                onChange={(e) => setPlayerInput(p.name, "foodSpend", e.target.value)}
                onBlur={() => clearDraft(p.name, "foodSpend")}
                placeholder="0"
                className="w-full bg-black/40 border border-white/10 rounded-md py-1 pl-5 pr-2 font-bold text-base md:text-lg text-yellow-400 focus:outline-none focus:border-yellow-400 focus:ring-1 focus:ring-yellow-400 transition-all text-right tabular-nums"
              />
            </div>
          </td>

          {/* Cash Out */}
          <td className="px-2 py-4">
            <div className="relative w-28 ml-auto">
              <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm">
                £
              </span>
              <input
                type="text"
                inputMode="decimal"
                pattern="[0-9]*[.,]?[0-9]*"
                aria-label={`Cash out for ${p.name}`}
                value={displayMoney(p.name, "cashOut", p.cashOut)}
                onChange={(e) => setPlayerInput(p.name, "cashOut", e.target.value)}
                onBlur={() => { clearDraft(p.name, "cashOut"); commitCashOutChange(p.name); }}
                placeholder="—"
                className="w-full bg-black/40 border border-white/10 rounded-md py-1 pl-5 pr-2 font-bold text-base md:text-lg text-white focus:outline-none focus:border-red-400 focus:ring-1 focus:ring-red-400 transition-all text-right tabular-nums"
              />
            </div>
          </td>

          {/* Net */}
          <td className="px-2 py-4 text-right">
            {cashedOut ? (
              <span
                className={`text-lg font-black tabular-nums ${
                  net >= 0 ? "text-[#39FF14]" : "text-red-400"
                }`}
              >
                {formatMoney(net, { signed: true })}
              </span>
            ) : (
              <span className="text-sm font-mono text-white/50 tabular-nums">{formatMoney(-p.buyIn)}</span>
            )}
          </td>

          {/* Action */}
          <td className="px-2 py-4 pr-3 md:pr-4">
            <div className="flex justify-end">
              {cashedOut ? (
                <button
                  onClick={() => undoBust(p.name)}
                  title="Undo cash-out"
                  className="text-xs flex items-center gap-1 bg-red-500/10 hover:bg-red-500/20 text-red-400 font-bold px-2 py-1 rounded-xl uppercase tracking-wider border border-red-500/30"
                >
                  <Undo2 size={10} /> Undo
                </button>
              ) : (
                <button
                  onClick={() => bustPlayer(p.name)}
                  title="Mark as busted (cash-out £0)"
                  className="text-xs flex items-center gap-1 bg-white/5 text-white/60 hover:bg-red-500/15 hover:text-red-400 hover:border-red-500/30 font-bold px-2 py-1 rounded-xl uppercase tracking-wider border border-white/10 transition-colors"
                >
                  <Skull size={10} /> Bust
                </button>
              )}
            </div>
          </td>
        </tr>
      );
    });
    // `inputDrafts` is required here for the same reason as the mobile cards:
    // decimal keystrokes that don't move the parsed number must still trigger
    // a re-render or they get swallowed in the input. `rebuyPresets` is read
    // inside too (the rebuy chip amounts).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, inputDrafts, rebuyPresets]);

  // The "no players" fallback only fires when the URL is empty AND we don't
  // have a restored snapshot — otherwise a hard refresh that loses the
  // query string but kept the sessionStorage snapshot would dump the user
  // back to the create-game CTA and lose their session.
  if (noPlayers) return <NoPlayersScreen />;

  if (showResults) {
    return (
      <ResultsScreen
        gameId={gameId}
        players={players}
        venue={venue}
        isTest={isTest}
        saved={gameSaved}
        chipDiscrepancyPence={chipDiscrepancyPence}
        onBackToTable={() => {
          setShowResults(false);
          sync.resume();
        }}
      />
    );
  }

  return (
    <main className="flex-1 md:min-h-0 md:overflow-hidden text-[#FAFAFA] flex flex-col xl:flex-row gap-3 px-3 md:px-6 xl:px-8 py-3">
      {isTest && <TestGameBanner />}
      {/* LEFT COLUMN — Timer + Audit + End.
          E9: below `xl`, this moves visually AFTER the player roster (order
          classes only — DOM position is unchanged, so xl:+ is untouched) so
          the host sees players first instead of scrolling past the timer,
          audit and log every time. */}
      <aside className="order-2 xl:order-1 xl:w-[340px] shrink-0 flex flex-col gap-3 min-h-0">
        {/* Timer Card with gradient drain. Below `xl` this whole card, plus
            TableAudit and EventLog, fold away behind the compact strip in
            the player section above — expanded here only when toggled, or
            unconditionally at `xl` and up (desktop/tablet is unchanged). */}
        <div
          id="live-timer-details"
          className={`${showTimerDetails ? "flex" : "hidden"} xl:flex flex-col gap-3 min-h-0`}
        >
        <div
          className={`relative rounded-2xl border overflow-hidden shrink-0 transition-colors ${
            expired
              ? "border-red-500/60"
              : lowTime
                ? "border-yellow-400/60"
                : "border-white/10"
          }`}
          style={{ minHeight: 240 }}
        >
          {/* Gradient drain — anchored bottom, shrinks upward as time depletes */}
          <div
            aria-hidden
            className={`absolute inset-x-0 bottom-0 transition-[height] duration-1000 ease-linear pointer-events-none ${
              expired ? "bg-red-500/20" : lowTime ? "bg-yellow-400/[0.18]" : "bg-[#39FF14]/15"
            }`}
            style={{ height: `${fillPct}%` }}
          />
          {/* Subtle moving sheen on the drain edge */}
          <div
            aria-hidden
            className="absolute inset-x-0 h-[2px] pointer-events-none transition-all duration-1000 ease-linear"
            style={{
              bottom: `${fillPct}%`,
              background:
                expired
                  ? "linear-gradient(90deg, transparent, rgba(239,68,68,0.8), transparent)"
                  : lowTime
                    ? "linear-gradient(90deg, transparent, rgba(250,204,21,0.8), transparent)"
                    : "linear-gradient(90deg, transparent, rgba(57,255,20,0.8), transparent)",
              boxShadow: expired
                ? "0 0 12px rgba(239,68,68,0.6)"
                : lowTime
                  ? "0 0 12px rgba(250,204,21,0.6)"
                  : "0 0 12px rgba(57,255,20,0.6)",
            }}
          />
          {/* Background base */}
          <div className="absolute inset-0 bg-white/5 backdrop-blur-xl pointer-events-none -z-10" />

          {/* Card content */}
          <div className="relative z-10 p-5 flex flex-col items-center justify-center h-full min-h-[240px]">
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
              <button
                onClick={() => setShowHelp(true)}
                className="text-white/40 hover:text-white transition-colors p-1"
                title="Keyboard shortcuts (?)"
                aria-label="Show keyboard shortcuts"
              >
                <Keyboard size={15} />
              </button>
              <button
                onClick={openConfig}
                className="text-white/40 hover:text-white inline-flex items-center justify-center w-11 h-11 rounded-md hover:bg-white/5 transition-colors"
                title="Edit configuration (B)"
                aria-label="Edit configuration"
              >
                <Settings size={20} />
              </button>
            </div>

            {onBreak ? (
              <p className="text-2xl font-black tracking-[0.3em] uppercase mb-1 pl-[0.3em] text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.6)]">
                Break
              </p>
            ) : (
              <p className="text-white/50 font-bold tracking-widest uppercase text-xs mb-1">
                Level {blindLevel}
                {schedule && <span className="text-cyan-400/60"> · Auto</span>}
              </p>
            )}
            <div
              className={`text-5xl md:text-6xl font-black tracking-tighter drop-shadow-lg tabular-nums mb-1 ${
                expired ? "text-red-500 animate-pulse" : lowTime ? "text-yellow-300" : "text-white"
              }`}
            >
              {formatTime(timeLeft)}
            </div>
            <p className={`text-lg font-black tracking-widest ${onBreak ? "text-cyan-300/40" : "text-cyan-300"}`}>
              {formatMoney(smallBlind)} / {formatMoney(bigBlind)}
            </p>
            <p className="text-xs font-bold tracking-widest text-white/50 uppercase mt-1 flex items-center gap-1">
              <ArrowUp size={9} className="text-cyan-400/70" />
              Next: {nextLevelText(schedule, smallBlind, bigBlind, formatMoney)}
            </p>

            <div className="flex gap-2 w-full mt-4">
              <button
                onClick={toggleTimer}
                className={`flex-1 py-2.5 rounded-xl flex items-center justify-center gap-2 text-base font-bold tracking-widest uppercase transition-all ${
                  isRunning
                    ? "bg-red-500/20 text-red-400 border border-red-500/50 hover:bg-red-500/30"
                    : expired
                      ? "bg-cyan-400/20 text-cyan-300 border border-cyan-400/50 hover:bg-cyan-400/30"
                      : "bg-[#39FF14]/20 text-[#39FF14] border border-[#39FF14]/50 hover:bg-[#39FF14]/30"
                }`}
                title={
                  expired
                    ? schedule
                      ? "Start the next scheduled level"
                      : "Double the blinds and start the next level"
                    : undefined
                }
              >
                {isRunning ? (
                  <Pause size={16} />
                ) : expired ? (
                  <ArrowUp size={16} />
                ) : (
                  <Play fill="currentColor" size={16} />
                )}
                {isRunning ? "Pause" : expired ? "Next Level" : "Start"}
              </button>
              <button
                onClick={resetTimer}
                className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
                title="Reset (R)"
                aria-label="Reset timer"
              >
                <RotateCcw size={20} />
              </button>
              <SoundControl className="w-11 h-11 flex items-center justify-center rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors" />
            </div>
          </div>
        </div>

        <TableAudit players={players} sessionSeconds={sessionSeconds} />

        <EventLog events={events} onSelect={(ev) => setFixingId(ev.id)} />
        </div>

        {chips && (
          <ChipBalanceFlag
            players={players}
            onOpen={() => setHostTool({ kind: "chips", initialSet: chips.set })}
          />
        )}
        <ChipRequestsPanel
          gameId={gameId}
          chipSet={chips?.set ?? loadRememberedChipSet()}
          players={players}
          onApplyFinalCount={applyChipRequestFinalCount}
          onApplyExchange={applyChipRequestExchange}
        />
        {/* E9: below `xl` this moves into the sticky bottom bar (next to the
            In/Out totals) instead of sitting here, where it'd be buried
            under the (collapsed) timer/audit/log and the player list.
            Desktop/tablet (xl:+) keeps it exactly as it was. */}
        <button
          onClick={calculateResults}
          disabled={finalizing}
          className="hidden xl:block w-full py-3 rounded-xl border-2 border-[#39FF14]/50 bg-[#39FF14]/10 text-[#39FF14] font-black tracking-widest uppercase hover:bg-[#39FF14]/20 hover:shadow-[0_0_30px_rgba(57,255,20,0.3)] transition-all text-base shrink-0 disabled:opacity-50 disabled:pointer-events-none"
        >
          End Game
        </button>
      </aside>

      {/* RIGHT — Player roster
          Mobile (< md): stacked cards, one per player. Inputs sit in a
          3-column grid so Buy-in / Food / Cash Out line up the way you'd
          read them on a sheet of paper.
          Tablet+ (md:): original spreadsheet table with sticky player col. */}
      <section className="order-1 xl:order-2 md:flex-1 md:min-h-0 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden flex flex-col">
        <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between shrink-0 bg-black/30">
          <h2 className="text-base md:text-lg font-black tracking-widest uppercase text-white/70">Live Table</h2>
          <div className="flex items-center gap-3">
            <LiveGameSaveIndicator status={syncStatus} onResolve={() => sync.reprompt()} />
            <span className="text-xs font-mono tracking-widest uppercase text-white/50">
              {players.length} players
            </span>
            <button
              onClick={() =>
                seating
                  ? setHostTool({ kind: "seats", animate: false })
                  : drawSeatsNow()
              }
              title={seating ? "Show the seat draw" : "Randomly draw seats and the first dealer"}
              className="hidden md:inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 font-bold text-xs uppercase tracking-widest transition-colors"
            >
              <Armchair size={12} /> Seats
            </button>
            <button
              onClick={() =>
                setHostTool({ kind: "chips", initialSet: chips?.set ?? loadRememberedChipSet() })
              }
              title="Count chips to fill in cash-outs"
              className="hidden md:inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 font-bold text-xs uppercase tracking-widest transition-colors"
            >
              <Coins size={12} /> Chips
            </button>
            <span className="hidden md:inline-flex">
              <TvCastButton gameId={gameId} />
            </span>
            <button
              onClick={openAddPlayer}
              title="Add a player who arrived late"
              className="hidden md:inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-[#39FF14]/5 hover:bg-[#39FF14]/15 border border-[#39FF14]/20 hover:border-[#39FF14]/50 text-[#39FF14] font-bold text-xs uppercase tracking-widest transition-colors"
            >
              <UserPlus size={12} /> Add
            </button>
            {/* Phones only — Seats/Chips/TV/Add above are `hidden md:inline-flex`,
                so below md they'd otherwise vanish with no replacement. */}
            <MoreMenu
              expired={expired}
              onNextLevel={advanceToNextLevel}
              onSeats={() => (seating ? setHostTool({ kind: "seats", animate: false }) : drawSeatsNow())}
              onChips={() => setHostTool({ kind: "chips", initialSet: chips?.set ?? loadRememberedChipSet() })}
              onAddPlayer={openAddPlayer}
              onTv={() => setShowTv(true)}
            />
          </div>
        </div>

        {/* Sticky-free compact blinds + time-left strip (E9): shown above the
            player list on phones and narrow tablets so the host sees the
            clock at a glance without opening the (now-collapsed) Timer card.
            Tapping it toggles `showTimerDetails`, which reveals the full
            Timer/Audit/Log block in the aside below. Desktop/tablet (xl:+)
            doesn't need this — that block is always visible there. */}
        <button
          type="button"
          onClick={() => setShowTimerDetails((v) => !v)}
          aria-expanded={showTimerDetails}
          aria-controls="live-timer-details"
          className={`xl:hidden w-full px-3 py-2 flex items-center justify-between gap-2 border-b shrink-0 transition-colors ${
            expired
              ? "border-red-500/30 bg-red-500/10"
              : lowTime
                ? "border-yellow-400/30 bg-yellow-400/10"
                : "border-[#39FF14]/20 bg-[#39FF14]/10"
          }`}
        >
          <span className="flex items-center gap-2 text-sm font-black tabular-nums text-white/80 min-w-0 truncate">
            <Clock
              size={14}
              className={`shrink-0 ${expired ? "text-red-400" : lowTime ? "text-yellow-300" : "text-[#39FF14]"}`}
            />
            {formatMoney(smallBlind)} / {formatMoney(bigBlind)}{" "}
            <span className={expired ? "text-red-400" : lowTime ? "text-yellow-300" : "text-[#39FF14]"}>
              {formatTime(timeLeft)}
            </span>
          </span>
          <span className="flex items-center gap-1 text-xs font-black uppercase tracking-widest text-white/55 shrink-0">
            {showTimerDetails ? "Hide" : "Show"} timer & log
            <ChevronDown size={11} className={`transition-transform ${showTimerDetails ? "rotate-180" : ""}`} />
          </span>
        </button>

        {/* Mobile cards */}
        <div className="md:hidden p-3 flex flex-col gap-2 overflow-y-auto">
          {mobileCards}
        </div>

        {/* Desktop table */}
        <div className="hidden md:block md:flex-1 md:min-h-0 overflow-x-auto md:overflow-auto">
          <table className="w-full min-w-[640px] border-collapse">
            <thead className="sticky top-0 z-20 bg-black/60 backdrop-blur-md">
              <tr className="border-b border-white/10 text-sm font-bold uppercase tracking-widest text-white/40">
                <th className="text-left px-3 md:px-4 py-2.5 sticky left-0 bg-black/60 z-30">
                  <div className="flex items-center gap-2">
                    <CircleDollarSign size={11} className="text-white/30" /> Player
                  </div>
                </th>
                <th className="text-right px-2 py-2.5">Buy-in</th>
                <th className="text-center px-2 py-2.5">Rebuy</th>
                <th className="text-right px-2 py-2.5">
                  <span className="inline-flex items-center gap-1">
                    <Pizza size={11} className="text-yellow-400/70" /> Food
                  </span>
                </th>
                <th className="text-right px-2 py-2.5">
                  <span className="inline-flex items-center gap-1">
                    <ArrowRightSquare size={11} className="text-red-400/70" /> Cash Out
                  </span>
                </th>
                <th className="text-right px-2 py-2.5">Profit</th>
                <th className="text-right px-2 py-2.5 pr-3 md:pr-4">Action</th>
              </tr>
            </thead>
            <tbody>{tableBody}</tbody>
          </table>
        </div>
      </section>

      {showConfig && (
        <AdvanceLevelDialog
          smallBlind={smallBlind}
          bigBlind={bigBlind}
          blindLevel={blindLevel}
          fromSchedule={editScheduleIndex !== null}
          editSmallBlind={editSmallBlind}
          editBigBlind={editBigBlind}
          editTimerMinutes={editTimerMinutes}
          onSmallBlind={setEditSmallBlind}
          onBigBlind={setEditBigBlind}
          onTimerMinutes={setEditTimerMinutes}
          onApply={applyConfig}
          onClose={() => setShowConfig(false)}
        />
      )}

      {/* E2: confirm before End Game finalizes and saves to history. */}
      {showEndGameConfirm && (
        <EndGameConfirmDialog
          playerCount={players.length}
          pot={totalBuyIns}
          onConfirm={() => {
            setShowEndGameConfirm(false);
            finalizeGame();
          }}
          onClose={() => setShowEndGameConfirm(false)}
        />
      )}

      {/* B6: chip-count mismatch — "who's wrong?" instead of a silent
          Auto-Balance. Resolving it (by hand, or the last-resort even
          split) applies the cash-outs and goes straight to End Game
          confirm, same as the old flow did once the totals matched. */}
      <AnimatePresence>
        {showChipMismatchSheet && (
          <ChipMismatchSheet
            players={players}
            onResolved={(cashOuts, discrepancyPence) => {
              setPlayers((prev) =>
                prev.map((p) => (p.name in cashOuts ? { ...p, cashOut: cashOuts[p.name] } : p)),
              );
              setChipDiscrepancyPence(discrepancyPence);
              setShowChipMismatchSheet(false);
              setShowEndGameConfirm(true);
            }}
            onClose={() => setShowChipMismatchSheet(false)}
          />
        )}
      </AnimatePresence>

      {/* Late arrivals */}
      {showAddPlayer && (
        <AddPlayerDialog
          candidates={addCandidates}
          name={addName}
          buyIn={addBuyIn}
          onName={setAddName}
          onBuyIn={setAddBuyIn}
          onSubmit={addPlayerMidGame}
          onClose={() => setShowAddPlayer(false)}
        />
      )}

      {/* Host tools */}
      <AnimatePresence>
        {hostTool?.kind === "seats" && seating && (
          <SeatDrawReveal
            key={seating.drawnAt}
            draw={seating}
            players={players}
            animate={hostTool.animate}
            onRedraw={drawSeatsNow}
            onClose={() => setHostTool(null)}
          />
        )}
      </AnimatePresence>
      {hostTool?.kind === "chips" && (
        <ChipCounter
          players={players}
          chips={chips}
          initialSet={hostTool.initialSet}
          onChange={applyChipCounts}
          onClose={() => setHostTool(null)}
        />
      )}

      {showHelp && <ShortcutsDialog onClose={() => setShowHelp(false)} />}

      {/* Tap an event in the log to fix it */}
      <AnimatePresence>
        {fixingId !== null && events.some((e) => e.id === fixingId) && (
          <EventCorrectionSheet
            key={fixingId}
            event={events.find((e) => e.id === fixingId)!}
            events={events}
            players={players}
            onApply={(kind, amount) => applyCorrection(fixingId, kind, amount)}
            onClose={() => setFixingId(null)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showTv && <TvCastSheet gameId={gameId} onClose={() => setShowTv(false)} />}
      </AnimatePresence>

      <UndoBanner banner={undoBanner} onDismiss={() => setUndoBanner(null)} />

      {/* Below xl (the tab bar is already hidden on this route): one sticky
          footer holding both new rows — In/Out totals + End Game (E9), and
          on phones only the existing timer quick-controls underneath it.
          They share this single sticky container instead of each owning
          their own `position: sticky`, which would otherwise have both
          fighting to sit at the viewport's bottom edge at once. */}
      <div className="xl:hidden sticky bottom-0 z-40 -mx-3 md:-mx-6 -mb-3 mt-1 bg-[#0E1117]/90 backdrop-blur-xl shadow-[0_-12px_40px_rgba(0,0,0,0.55)] pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center gap-2.5 px-3 py-2 border-t border-white/10">
          <span className="flex-1 min-w-0 text-xs font-bold tabular-nums text-white/70 truncate">
            In <span className="text-[#39FF14]">{formatMoney(totalBuyIns)}</span>
            {" · "}Out <span className="text-white/90">{formatMoney(totalCashOuts)}</span>
          </span>
          <button
            type="button"
            onClick={calculateResults}
            disabled={finalizing}
            className="shrink-0 px-4 min-h-10 rounded-lg border border-[#39FF14]/40 bg-[#39FF14]/10 text-[#39FF14] font-black text-xs uppercase tracking-widest hover:bg-[#39FF14]/20 transition-colors disabled:opacity-50 disabled:pointer-events-none"
          >
            End Game
          </button>
        </div>
        {/* Phones only — tablets (md-xl) already show Seats/Chips/TV/Add
            inline in the roster header, so they don't need this row too. */}
        <div className="md:hidden">
          <MobileActionBar
            bare
            isRunning={isRunning}
            expired={expired}
            lowTime={lowTime}
            onBreak={onBreak}
            blindLevel={blindLevel}
            clock={formatTime(timeLeft)}
            blinds={`${formatMoney(smallBlind)} / ${formatMoney(bigBlind)}`}
            onToggle={toggleTimer}
            onAdd={openAddPlayer}
            onSeats={() => (seating ? setHostTool({ kind: "seats", animate: false }) : drawSeatsNow())}
            onChips={() => setHostTool({ kind: "chips", initialSet: chips?.set ?? loadRememberedChipSet() })}
            onTv={() => setShowTv(true)}
          />
        </div>
      </div>
    </main>
  );
}
