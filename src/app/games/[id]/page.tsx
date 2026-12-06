"use client";

import { useState, useEffect, Suspense, useRef, useMemo, useSyncExternalStore } from "react";
import { useSearchParams, useParams } from "next/navigation";
import Link from "next/link";
import {
  Play,
  Pause,
  RotateCcw,
  Pizza,
  CircleDollarSign,
  Check,
  X,
  Settings,
  ArrowRightSquare,
  Plus,
  Skull,
  Crown,
  Keyboard,
  ArrowUp,
  Undo2,
  Volume2,
  VolumeX,
  Users,
  UserPlus,
  Armchair,
  Coins,
} from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import MoneySlider from "@/components/MoneySlider";
import LiveGameSaveIndicator from "@/components/LiveGameSaveIndicator";
import LeaderboardShifts from "@/components/LeaderboardShifts";
import {
  clearLiveGameId,
  saveLiveGameState,
  loadLiveGameState,
  type LiveGameSnapshot,
} from "@/lib/live-game-store";
import {
  LiveGameSyncController,
  getLiveGameDeviceId,
  loadLiveGameFromCloud,
  type LiveSyncConflict,
} from "@/lib/live-games-db";
import { useIsMounted } from "@/lib/use-hydration";
import {
  playLevelUpSound,
  playBustSound,
  playRebuySound,
  playFinalizeSound,
  playStartSound,
  playCashOutSound,
  playMismatchSound,
  playUndoSound,
  preloadGameSounds,
} from "@/lib/sound-pack";
import { supabase } from "@/lib/supabase";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { saveFinalizedGame } from "@/lib/games-db";
import { clearGameStoreCache } from "@/lib/game-store";
import { DEFAULT_VENUE } from "@/lib/local-store";
import { TEST_GAME_PARAM, markTestGameEnded } from "@/lib/test-games";
import TestGameBanner from "@/components/TestGameBanner";
import ChipCounter, { ChipBalanceFlag } from "@/components/host-tools/ChipCounter";
import { SeatDrawReveal } from "@/components/host-tools/SeatDraw";
import { drawSeats, type SeatDraw } from "@/lib/seat-draw";
import { loadRememberedChipSet, type ChipCountState, type ChipDenom } from "@/lib/chip-count";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";

type PlayerState = {
  name: string;
  avatar_url?: string;
  buyIn: number;
  foodSpend: number;
  cashOut: number | null;
};

type GameEvent = {
  id: number;
  type: LiveGameSnapshot["events"][number]["type"];
  player?: string;
  amount?: number;
  label: string;
  ts: Date;
};

// £25 is the group's usual buy-in and rebuy.
const REBUY_PRESETS = [10, 25, 50];

function calculateSessionDuration(events: { type: string; ts: Date | string }[]): number {
  const startEvent = events.find((e) => e.type === "start");
  const startedAt = startEvent ? new Date(startEvent.ts).getTime() : Date.now();
  return Math.max(1, Math.round((Date.now() - startedAt) / 60_000));
}

function LoadingSession() {
  return (
    <div className="flex-1 flex items-center justify-center text-[#39FF14] font-black text-2xl tracking-widest animate-pulse">
      LOADING SESSION...
    </div>
  );
}

const CONFLICT_TOAST_ID = "live-game-conflict";

function ActiveGameContent() {
  const routeParams = useParams<{ id?: string }>();
  const gameId =
    typeof routeParams?.id === "string"
      ? routeParams.id
      : Array.isArray(routeParams?.id)
        ? routeParams.id[0]
        : "";
  // sessionStorage and the cloud only exist in the browser, so resolve the
  // starting snapshot after hydration. Rendering it during SSR would make
  // the server and client trees disagree on a refresh mid-game.
  const isMounted = useIsMounted();
  if (!isMounted || !gameId) return <LoadingSession />;
  return <LiveGameBootstrap key={gameId} gameId={gameId} />;
}

type Boot =
  | { phase: "loading" }
  | { phase: "ready"; snapshot: LiveGameSnapshot | null; key: number };

/**
 * Picks the snapshot the live board starts from and owns the cloud autosave.
 *
 *  - Local sessionStorage copy present: render it immediately, then compare
 *    with the cloud in the background. If the cloud copy is newer (edited on
 *    another device), remount the board with it.
 *  - Nothing local (closed tab, iOS relaunch, phone): show the loader while
 *    the cloud is checked (bounded by a timeout), then restore from it, or
 *    fall back to the URL params for a brand-new game.
 */
function LiveGameBootstrap({ gameId }: { gameId: string }) {
  const [initialLocal] = useState(() => loadLiveGameState(gameId));
  const [boot, setBoot] = useState<Boot>(() =>
    initialLocal
      ? { phase: "ready", snapshot: initialLocal, key: 0 }
      : { phase: "loading" },
  );
  const [sync] = useState(
    () =>
      new LiveGameSyncController({
        client: createSupabaseBrowserClient(),
        gameId,
        deviceId: getLiveGameDeviceId(),
      }),
  );

  useEffect(() => {
    sync.start();
    return () => sync.stop();
  }, [sync]);

  // Swap the board onto a cloud snapshot (restore or "Load latest").
  const adoptRef = useRef<(row: { state: LiveGameSnapshot; updatedAtMs: number }) => void>(
    () => {},
  );
  useEffect(() => {
    adoptRef.current = (row) => {
      saveLiveGameState(gameId, row.state);
      sync.setBaseline({ known: true, remoteMs: row.updatedAtMs, adopted: true });
      setBoot((b) => ({
        phase: "ready",
        snapshot: row.state,
        key: b.phase === "ready" ? b.key + 1 : 0,
      }));
    };
  }, [gameId, sync]);

  // Reconcile with the cloud once per open.
  useEffect(() => {
    let cancelled = false;
    const client = createSupabaseBrowserClient();
    void (async () => {
      const res = await loadLiveGameFromCloud(client, gameId, initialLocal ? 8000 : 6000);
      if (cancelled) return;
      if (res.status === "found") {
        const localStamp = initialLocal?.updatedAt ?? 0;
        if (!initialLocal || res.row.updatedAtMs > localStamp) {
          adoptRef.current(res.row);
          toast.success("Restored your game from the cloud");
          return;
        }
        sync.setBaseline({ known: true, remoteMs: res.row.updatedAtMs });
      } else {
        sync.setBaseline({ known: res.status === "none", remoteMs: null });
      }
      setBoot((b) => (b.phase === "loading" ? { phase: "ready", snapshot: null, key: 0 } : b));
    })();
    return () => {
      cancelled = true;
    };
  }, [gameId, initialLocal, sync]);

  // Another device changed or ended this game: ask, never overwrite silently.
  useEffect(() => {
    const client = createSupabaseBrowserClient();
    const loadLatest = async () => {
      toast.dismiss(CONFLICT_TOAST_ID);
      const res = await loadLiveGameFromCloud(client, gameId, 8000);
      if (res.status === "found") {
        adoptRef.current(res.row);
        toast.success("Loaded the latest version from the cloud");
      } else if (res.status === "none") {
        toast.error("There's no cloud copy to load. It was ended on another device.");
      } else {
        toast.error("Couldn't reach the cloud. Try again in a moment.");
      }
    };
    const prompt = (c: LiveSyncConflict) => {
      if (c.reason === "changed-elsewhere") {
        toast.warning("This game was updated on another device", {
          id: CONFLICT_TOAST_ID,
          duration: Infinity,
          description:
            "Load the latest version, or keep this screen's version and overwrite the cloud copy.",
          action: { label: "Load latest", onClick: () => void loadLatest() },
          cancel: { label: "Keep mine", onClick: () => sync.resolveKeepLocal() },
        });
      } else {
        toast.warning("This game was ended on another device", {
          id: CONFLICT_TOAST_ID,
          duration: Infinity,
          description:
            "Keep saving here to bring it back, or carry on with a copy on this device only.",
          action: { label: "Keep saving", onClick: () => sync.resolveKeepLocal() },
          cancel: { label: "Not now", onClick: () => {} },
        });
      }
    };
    sync.setConflictHandler(prompt);
    return () => {
      sync.setConflictHandler(null);
      toast.dismiss(CONFLICT_TOAST_ID);
    };
  }, [gameId, sync]);

  if (boot.phase === "loading") return <LoadingSession />;
  return (
    <LiveGameBoard
      key={boot.key}
      gameId={gameId}
      restored={boot.snapshot}
      sync={sync}
    />
  );
}

function LiveGameBoard({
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

  const initialMinutes = parseInt(timerQuery, 10);
  // A game restored on another device opens as a bare /games/<id>, so the
  // venue travels inside the snapshot too.
  const venue = venueQuery || restored?.meta?.venue || DEFAULT_VENUE;
  // Admin test game: never saved to `games` (see src/lib/test-games.ts).
  const isTest = restored ? restored.meta?.test === true : searchParams.get(TEST_GAME_PARAM) === "1";

  // `restored` (from LiveGameBootstrap) overrides the URL-derived initial
  // state so a refresh, a reopened tab, or another device resumes buy-ins,
  // busts, rebuys, the event log, blinds and the timer instead of resetting.

  // Timer State — wall-clock based (see LiveGameSnapshot.timer). While
  // running, `endsAt` is when the level ends and the display is derived from
  // `endsAt - now`; `now` is just a re-render clock. Phones freeze timers
  // when the screen is off, so counting ticks drifted (or stopped); deriving
  // from timestamps means the clock is right the moment the screen wakes, a
  // reload resumes a running level, and an expiry that happened while asleep
  // is caught on wake.
  const [maxTime, setMaxTime] = useState(restored?.timer.maxTime ?? initialMinutes * 60);
  const [timerInit] = useState(() => {
    const t = restored?.timer;
    const at = Date.now();
    if (!t) return { endsAt: null, remainingMs: maxTime * 1000, at };
    if (t.isRunning && typeof t.endsAt === "number" && Number.isFinite(t.endsAt)) {
      // Still running: carry on. Already ended while nobody was looking:
      // land on the expired state ("Next Level") rather than resuming.
      return t.endsAt > at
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

  // Blind State
  const [blindLevel, setBlindLevel] = useState(restored?.blinds.blindLevel ?? 1);
  const [smallBlind, setSmallBlind] = useState(
    restored?.blinds.smallBlind ?? parseFloat(sbQuery),
  );
  const [bigBlind, setBigBlind] = useState(
    restored?.blinds.bigBlind ?? parseFloat(bbQuery),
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
      const { [k]: _, ...rest } = d;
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
  const [showHelp, setShowHelp] = useState(false);
  // "Add player" dialog (late arrivals), see addPlayerMidGame.
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [addName, setAddName] = useState("");
  const [addBuyIn, setAddBuyIn] = useState("");
  // Host tools (src/components/host-tools): seat draw and chip counter.
  // Both results ride in the snapshot so a reload or spectator sees them.
  const [seating, setSeating] = useState<SeatDraw | undefined>(restored?.seating);
  const [chips, setChips] = useState<ChipCountState | undefined>(restored?.chips);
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
  const addEvent = (ev: Omit<GameEvent, "id" | "ts">) => {
    setEvents((prev) => [
      { ...ev, id: nextEventId.current++, ts: new Date() },
      ...prev,
    ]);
  };
  const isMutedRef = useRef(false);
  const [isMuted, setIsMuted] = useState(false);
  const [sessionSeconds, setSessionSeconds] = useState(0);

  // All sound cues now live in lib/sound-pack.ts; here we just wrap them
  // with the mute toggle so the call sites stay terse.
  const muted = () => isMutedRef.current;
  const playMoneySound = () => playLevelUpSound({ muted: muted() });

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
    const t = setTimeout(() => playStartSound({ muted: muted() }), 250);
    return () => clearTimeout(t);
  }, [restored]);

  // Everyone in the `players` table — avatars for the table, and the
  // picker in the "Add player" dialog.
  const [knownPlayers, setKnownPlayers] = useState<{ name: string; avatar_url?: string }[]>([]);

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
      meta: isTest ? { venue, test: true } : { venue },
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
    };
    lastSnapshotRef.current = snapshot;
    if (changed) saveLiveGameState(gameId, snapshot);
    sync.update(snapshot);
    // `timeLeft` is deliberately not a dependency: it moves every second
    // while running, but `endsAt` already pins the running clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, players, events, maxTime, smallBlind, bigBlind, blindLevel, showResults, endsAt, remainingMs, noPlayers, venue, isTest, restored, sync, seating, chips]);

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

  const formatSessionTime = (s: number) => {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  // Timer clock. The interval only re-renders; the time itself comes from
  // `endsAt`. Browsers throttle or freeze intervals while the screen is off
  // or the tab is hidden, so also re-check the moment the page is visible
  // again. An expiry that happened while asleep is caught there, and the
  // toast says how long ago it was. All setState calls happen inside the
  // callbacks, never in the effect body (react-hooks/set-state-in-effect).
  useEffect(() => {
    if (endsAt === null) return;
    const check = () => {
      const t = Date.now();
      if (t < endsAt) {
        setNow(t);
        return;
      }
      setEndsAt(null);
      setRemainingMs(0);
      setNow(t);
      playMoneySound();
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
    // playMoneySound reads the mute ref; it doesn't need to re-arm the clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [endsAt]);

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
  const timerKeysRef = useRef<{ toggle: () => void; reset: () => void }>({
    toggle: () => {},
    reset: () => {},
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Always allow Escape to close modals
      if (e.key === "Escape") {
        if (showConfig) { setShowConfig(false); return; }
        if (showHelp) { setShowHelp(false); return; }
        if (showAddPlayer) { setShowAddPlayer(false); return; }
      }

      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }
      if (showResults || showConfig || showAddPlayer || hostTool) return;

      if (e.code === "Space") {
        e.preventDefault();
        // Same as the button: next level if expired, otherwise start/pause.
        timerKeysRef.current.toggle();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        timerKeysRef.current.reset();
      } else if (e.key === "b" || e.key === "B") {
        e.preventDefault();
        setEditSmallBlind(Number((smallBlind * 2).toFixed(2)));
        setEditBigBlind(Number((bigBlind * 2).toFixed(2)));
        setEditTimerMinutes(Math.round(maxTime / 60));
        setShowConfig(true);
      } else if (e.key === "?") {
        e.preventDefault();
        setShowHelp((h) => !h);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [showResults, showConfig, showHelp, showAddPlayer, hostTool, maxTime, smallBlind, bigBlind]);

  // When the timer is expired, "Start" auto-advances to the next blind level
  // (doubles SB/BB, keeps the same level duration) and resumes — saves a trip
  // to the config dialog when you just want to keep the game moving.
  const advanceToNextLevel = () => {
    const nextSb = Number((smallBlind * 2).toFixed(2));
    const nextBb = Number((bigBlind * 2).toFixed(2));
    setSmallBlind(nextSb);
    setBigBlind(nextBb);
    loadLevel(maxTime, true);
    setBlindLevel((prev) => prev + 1);
    toast.success(`Level up — blinds now £${nextSb.toFixed(2)} / £${nextBb.toFixed(2)}`);
    addEvent({
      type: "level",
      label: `Level ${blindLevel + 1} · £${nextSb.toFixed(2)}/£${nextBb.toFixed(2)}`,
    });
  };

  const toggleTimer = () => {
    if (timeLeft === 0) {
      advanceToNextLevel();
      return;
    }
    if (isRunning) pauseTimer();
    else startTimer();
  };
  const resetTimer = () => loadLevel(maxTime, false);

  // The keyboard listener is registered once per modal/blind change; it
  // reaches the current timer handlers through this ref so it never acts on
  // a stale `endsAt`.
  useEffect(() => {
    timerKeysRef.current = { toggle: toggleTimer, reset: resetTimer };
  });
  const openConfig = () => {
    setEditSmallBlind(Number((smallBlind * 2).toFixed(2)));
    setEditBigBlind(Number((bigBlind * 2).toFixed(2)));
    setEditTimerMinutes(Math.round(maxTime / 60));
    setShowConfig(true);
  };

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
    setShowConfig(false);
    toast.success(`Level advanced — now £${sb.toFixed(2)} / £${bb.toFixed(2)}`);
    addEvent({ type: "level", label: `Level ${blindLevel + 1} · £${sb.toFixed(2)}/£${bb.toFixed(2)}` });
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
    setPlayers((prev) =>
      prev.map((p) => {
        if (p.name !== name) return p;
        // Clamp to >= 0 across the board — there's no legitimate negative
        // buy-in, cash-out, or food spend, and accepting one silently lets
        // the chip-mismatch check downstream paper over a typo by
        // proportional rescaling.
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

  const bustPlayer = (name: string) => {
    setPlayers((prev) => prev.map((p) => (p.name === name ? { ...p, cashOut: 0 } : p)));
    clearDraft(name, "cashOut");
    playBustSound({ muted: muted() });
    toast(`${name} busted out — cash-out set to £0.`, { icon: "💀" });
    addEvent({ type: "bust", player: name, label: `${name} busted out` });
  };

  const undoBust = (name: string) => {
    setPlayers((prev) => prev.map((p) => (p.name === name ? { ...p, cashOut: null } : p)));
    clearDraft(name, "cashOut");
    playUndoSound({ muted: muted() });
    // Keep the cashout tracker in sync — undoing a bust resets the
    // input to empty, so the next legitimate cashout should fire a
    // fresh sound and not be suppressed as "already logged".
    setLastLoggedCashOuts((s) => ({ ...s, [name]: null }));
    addEvent({ type: "undo", player: name, label: `${name} bust undone` });
  };

  const rebuyPlayer = (name: string, amount: number) => {
    setPlayers((prev) =>
      prev.map((p) =>
        p.name === name ? { ...p, buyIn: Number((p.buyIn + amount).toFixed(2)) } : p
      )
    );
    clearDraft(name, "buyIn");
    playRebuySound({ muted: muted() });
    addEvent({ type: "rebuy", player: name, amount, label: `${name} rebuyed +£${amount}` });
    // Preset rebuys already log themselves, so the onBlur on the buy-in
    // input must not double-log the same delta. Sync the tracker now.
    setLastLoggedBuyIns((s) => ({
      ...s,
      [name]: Number(((s[name] ?? 0) + amount).toFixed(2)),
    }));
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
      playCashOutSound({ muted: muted() });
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
    playRebuySound({ muted: muted() });
    if (prev === 0 && next > 0) {
      addEvent({
        type: "buyin",
        player: name,
        amount: next,
        label: `${name} bought in for £${next.toFixed(2)}`,
      });
    } else {
      const sign = delta > 0 ? "+" : "−";
      addEvent({
        type: "buyin",
        player: name,
        amount: delta,
        label: `${name} buy-in ${sign}£${Math.abs(delta).toFixed(2)} (now £${next.toFixed(2)})`,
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
          ? `${name} joined · bought in for £${amount.toFixed(2)}`
          : `${name} joined the game`,
    });
    playRebuySound({ muted: muted() });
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
    playStartSound({ muted: muted() });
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
    for (const name of Object.keys(cashOuts)) clearDraft(name, "cashOut");
    // Keep the cash-out cue tracker in step so blurring the table input
    // later doesn't replay it.
    setLastLoggedCashOuts((s) => ({ ...s, ...cashOuts }));
  };

  const totalBuyIns = players.reduce((sum, p) => sum + p.buyIn, 0);
  const totalCashOuts = players.reduce((sum, p) => sum + (p.cashOut || 0), 0);

  const stillIn = players.filter((p) => p.cashOut === null);
  const chipLeader =
    stillIn.length > 0
      ? stillIn.reduce((best, p) => (p.buyIn > best.buyIn ? p : best), stillIn[0])
      : null;

  const calculateResults = () => {
    const missing = players.filter((p) => p.cashOut === null);
    if (missing.length > 0) {
      toast.error(
        `Missing Cash Out values for: ${missing.map((m) => m.name).join(", ")}. If they busted, hit BUST.`
      );
      return;
    }

    if (Math.abs(totalBuyIns - totalCashOuts) > 0.01) {
      // Stable toast id so a rapid double-tap of the "Auto-Balance" action
      // can't run the rescale twice — sonner's `id` deduplicates concurrent
      // toasts with the same key, and we dismiss after the action fires so
      // a follow-up tap has nothing to click.
      const toastId = "chip-mismatch";
      playMismatchSound({ muted: muted() });
      toast.error(
        `CHIP MISMATCH ALERT! \nBuy-ins: £${totalBuyIns.toFixed(2)} | Cash Outs: £${totalCashOuts.toFixed(2)} \nDifference: £${Math.abs(totalBuyIns - totalCashOuts).toFixed(2)}`,
        {
          id: toastId,
          duration: 12000,
          action: {
            label: "Auto-Balance",
            onClick: () => {
              // Scale all cash-outs so total matches total buy-ins
              const targetCashOut = totalBuyIns;
              const currentCashOut = totalCashOuts;
              if (currentCashOut <= 0) return;
              const scale = targetCashOut / currentCashOut;
              setPlayers((prev) =>
                prev.map((p) =>
                  p.cashOut !== null
                    ? { ...p, cashOut: Number((p.cashOut * scale).toFixed(2)) }
                    : p
                )
              );
              toast.dismiss(toastId);
              toast.success("Cash-outs auto-balanced — please verify and re-finalize.");
            },
          },
        }
      );
      return;
    }

    setShowResults(true);
    playFinalizeSound({ muted: muted() });

    // Persist the finalized game to Supabase so it shows up in History.
    // Run BEFORE clearing the live snapshot — on failure we keep the
    // sessionStorage state intact so a refresh or "Resume Live Session"
    // recovers the data and the user can retry End Game. The success
    // branch is what wipes the snapshot.
    if (isTest) {
      // Test game: keep the final snapshot in `live_games` for
      // /admin/test-games; never save to `games`, no poll, no pushes.
      if (lastSnapshotRef.current) sync.update(markTestGameEnded(lastSnapshotRef.current));
      void sync.pauseAndFlush().catch(() => {}).then(() => clearLiveGameId());
      toast.success("Test game ended. Not saved to history or stats.");
      return;
    }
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
          playedAt: new Date(),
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
        });
        clearGameStoreCache();
        clearLiveGameId();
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
      }
    })();

    // Fire-and-forget the next monthly poll. The endpoint is idempotent
    // (skip if a poll already exists for the computed boundary pair) and
    // admin-gated, so non-admin viewers will just get a 403 we silently
    // swallow. Don't await — we don't want the end-of-game UI to wait on
    // a server round-trip.
    void fetch("/api/polls/create-monthly", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    })
      .then((r) => r.json())
      .then((j) => {
        if (j?.ok && j.created) {
          toast.success("Next month's poll created.");
        }
      })
      .catch(() => {/* swallow — best-effort */});
  };

  const fillPct = Math.max(0, Math.min(100, (timeLeft / (maxTime || 1)) * 100));
  const lowTime = timeLeft > 0 && timeLeft < 60;
  const expired = timeLeft === 0;

  // ===================== Mobile Cards (memo) =====================
  // A per-player card view used on portrait phones. Same handlers as the
  // table below — inputs, rebuy chips, bust/undo button — laid out for
  // touch instead of a 7-column scrollable spreadsheet. Tablet+ keeps the
  // table because it's the right shape on a wide screen.
  const mobileCards = useMemo(() => {
    return players.map((p) => {
      const cashedOut = p.cashOut !== null;
      const isLeader = chipLeader?.name === p.name && stillIn.length > 1;
      const net = (p.cashOut ?? 0) - p.buyIn - p.foodSpend;
      return (
        <div
          key={p.name}
          className={`rounded-xl border p-3 flex flex-col gap-3 transition-colors ${
            cashedOut
              ? "bg-black/30 border-white/5 opacity-75"
              : "bg-white/[0.03] border-white/10"
          }`}
        >
          {/* Header — avatar + name + bust/undo */}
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
                {/* Always render the crown so the layout doesn't
                    reflow when the leader changes — invisible for
                    everyone except the current leader. */}
                <Crown
                  size={12}
                  className={`shrink-0 ${
                    isLeader
                      ? "text-yellow-400 drop-shadow-[0_0_6px_rgba(250,204,21,0.6)]"
                      : "invisible"
                  }`}
                />
              </div>
              <span className={`text-xs ${cashedOut ? "text-white/40" : "text-[#39FF14]/70"} tabular-nums`}>
                {cashedOut ? "Cashed out" : `£${p.buyIn.toFixed(2)} in`}
              </span>
            </div>
            {cashedOut ? (
              <button
                onClick={() => undoBust(p.name)}
                title="Undo cash-out"
                className="inline-flex items-center gap-1 px-3 min-h-9 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 font-bold text-xs uppercase tracking-widest border border-red-500/30 transition-colors shrink-0"
              >
                <Undo2 size={11} /> Undo
              </button>
            ) : (
              <button
                onClick={() => bustPlayer(p.name)}
                title="Mark as busted (cash-out £0)"
                className="inline-flex items-center gap-1 px-3 min-h-9 rounded-lg bg-white/5 hover:bg-red-500/15 hover:text-red-400 hover:border-red-500/30 text-white/60 font-bold text-xs uppercase tracking-widest border border-white/10 transition-colors shrink-0"
              >
                <Skull size={11} /> Bust
              </button>
            )}
          </div>

          {/* Money inputs — 3 columns so they line up vertically */}
          <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold tracking-widest uppercase text-white/40">Buy-in</span>
              <div className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm pointer-events-none">£</span>
                <input
                  type="text"
                  inputMode="decimal"
                  pattern="[0-9]*[.,]?[0-9]*"
                  value={displayMoney(p.name, "buyIn", p.buyIn)}
                  onChange={(e) => setPlayerInput(p.name, "buyIn", e.target.value)}
                  onBlur={() => { clearDraft(p.name, "buyIn"); commitBuyInChange(p.name); }}
                  placeholder="0"
                  className="w-full bg-black/40 border border-white/10 rounded-md py-2 pl-5 pr-2 font-bold text-base text-[#39FF14] focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14] transition-all text-right tabular-nums"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold tracking-widest uppercase text-white/40">
                <Pizza size={10} className="text-yellow-400/70" /> Food
              </span>
              <div className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm pointer-events-none">£</span>
                <input
                  type="text"
                  inputMode="decimal"
                  pattern="[0-9]*[.,]?[0-9]*"
                  value={displayMoney(p.name, "foodSpend", p.foodSpend)}
                  onChange={(e) => setPlayerInput(p.name, "foodSpend", e.target.value)}
                  onBlur={() => clearDraft(p.name, "foodSpend")}
                  placeholder="0"
                  className="w-full bg-black/40 border border-white/10 rounded-md py-2 pl-5 pr-2 font-bold text-base text-yellow-400 focus:outline-none focus:border-yellow-400 focus:ring-1 focus:ring-yellow-400 transition-all text-right tabular-nums"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[10px] font-bold tracking-widest uppercase text-white/40">Cash Out</span>
              <div className="relative">
                <span className="absolute left-2 top-1/2 -translate-y-1/2 font-bold text-white/40 text-sm pointer-events-none">£</span>
                <input
                  type="text"
                  inputMode="decimal"
                  pattern="[0-9]*[.,]?[0-9]*"
                  value={displayMoney(p.name, "cashOut", p.cashOut)}
                  onChange={(e) => setPlayerInput(p.name, "cashOut", e.target.value)}
                  onBlur={() => { clearDraft(p.name, "cashOut"); commitCashOutChange(p.name); }}
                  placeholder="—"
                  className="w-full bg-black/40 border border-white/10 rounded-md py-2 pl-5 pr-2 font-bold text-base text-white focus:outline-none focus:border-red-400 focus:ring-1 focus:ring-red-400 transition-all text-right tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Rebuy presets + running net */}
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/5">
            {!cashedOut ? (
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold tracking-widest uppercase text-white/40 mr-1">Rebuy</span>
                {REBUY_PRESETS.map((amt) => (
                  <button
                    key={amt}
                    onClick={() => rebuyPlayer(p.name, amt)}
                    title={`Add £${amt} to buy-in`}
                    className="inline-flex items-center gap-0.5 text-xs font-bold tracking-wider uppercase px-2.5 py-1.5 min-h-9 rounded-lg bg-[#39FF14]/5 hover:bg-[#39FF14]/15 border border-[#39FF14]/20 hover:border-[#39FF14]/50 text-[#39FF14] transition-colors"
                  >
                    <Plus size={9} />
                    {amt}
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-[10px] font-bold tracking-widest uppercase text-white/30">
                — settled —
              </span>
            )}
            <span
              className={`text-lg font-black tabular-nums shrink-0 ${
                cashedOut ? (net >= 0 ? "text-[#39FF14]" : "text-red-400") : "text-white/30"
              }`}
            >
              {cashedOut
                ? `${net >= 0 ? "+" : ""}£${net.toFixed(2)}`
                : `−£${p.buyIn.toFixed(2)}`}
            </span>
          </div>
        </div>
      );
    });
    // `inputDrafts` matters: the inputs render via displayMoney(), which reads
    // the draft buffer. A keystroke that changes the draft but not the parsed
    // number (the "." in "6.", the trailing "0" in "6.30") leaves `players`
    // untouched, so without this dep the memo wouldn't recompute and the
    // character would appear to be swallowed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, chipLeader?.name, stillIn.length, inputDrafts]);

  // ===================== Spreadsheet ROW (memo) =====================
  const tableBody = useMemo(() => {
    return players.map((p) => {
      const cashedOut = p.cashOut !== null;
      const isLeader = chipLeader?.name === p.name && stillIn.length > 1;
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
                {/* Always render the crown so the column width doesn't
                    jump when the leader changes mid-game. */}
                <Crown
                  size={12}
                  className={`shrink-0 ${
                    isLeader
                      ? "text-yellow-400 drop-shadow-[0_0_6px_rgba(250,204,21,0.6)]"
                      : "invisible"
                  }`}
                />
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
                value={displayMoney(p.name, "buyIn", p.buyIn)}
                onChange={(e) => setPlayerInput(p.name, "buyIn", e.target.value)}
                // The compiler can't tell that this only runs on blur — false
                // positive. Identical handler in the mobile-card useMemo is
                // unflagged. Safe because commitBuyInChange's ref touches all
                // happen inside the actual blur event.
                // eslint-disable-next-line react-hooks/refs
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
                {REBUY_PRESETS.map((amt) => (
                  <button
                    key={amt}
                    // Same false positive as the buy-in onBlur above —
                    // rebuyPlayer's ref touches only run on click.
                    // eslint-disable-next-line react-hooks/refs
                    onClick={() => rebuyPlayer(p.name, amt)}
                    title={`Add £${amt} to buy-in`}
                    className="text-sm font-bold tracking-wider uppercase px-2 py-1 rounded-xl bg-[#39FF14]/5 hover:bg-[#39FF14]/15 border border-[#39FF14]/20 hover:border-[#39FF14]/50 text-[#39FF14] transition-colors flex items-center gap-0.5"
                  >
                    <Plus size={9} />
                    {amt}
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
                {net >= 0 ? "+" : ""}£{net.toFixed(2)}
              </span>
            ) : (
              <span className="text-sm font-mono text-white/25 tabular-nums">-£{p.buyIn.toFixed(2)}</span>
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
    // a re-render or they get swallowed in the input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, chipLeader?.name, stillIn.length, inputDrafts]);

  // The "no players" fallback only fires when the URL is empty AND we don't
  // have a restored snapshot — otherwise a hard refresh that loses the
  // query string but kept the sessionStorage snapshot would dump the user
  // back to the create-game CTA and lose their session.
  if (noPlayers) {
    return (
      <main className="flex-1 min-h-0 flex items-center justify-center px-6 py-10 text-[#FAFAFA]">
        <div className="max-w-md w-full text-center bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#39FF14]/10 border border-[#39FF14]/20 mb-5">
            <Users className="text-[#39FF14]" size={28} />
          </div>
          <h2 className="text-2xl font-black tracking-tight uppercase mb-2">No Players</h2>
          <p className="text-white/50 mb-6 text-base">This session has no players configured. Set up a new game to start tracking.</p>
          <Link
            href="/games/create"
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#39FF14] text-black font-black tracking-widest uppercase rounded-2xl shadow-[0_0_30px_rgba(57,255,20,0.4)] hover:shadow-[0_0_40px_rgba(57,255,20,0.6)] transition-shadow"
          >
            <Plus size={18} />
            Configure Session
          </Link>
        </div>
      </main>
    );
  }

  if (showResults) {
    // Food is intentionally excluded from the finalized ranking — it
    // settles separately at the table, not as part of the chip pot.
    const ranked = [...players]
      .map((p) => ({ ...p, net: (p.cashOut || 0) - p.buyIn }))
      .sort((a, b) => b.net - a.net);

    return (
      <main className="flex-1 min-h-0 overflow-auto px-6 xl:px-12 py-6 text-[#FAFAFA]">
        {isTest && <TestGameBanner ended />}
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center gap-4 mb-6">
            <div className="p-3 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/20">
              <Check className="text-[#39FF14]" size={24} />
            </div>
            <div>
              <h1 className="text-2xl md:text-3xl font-black tracking-tight uppercase leading-none">
                Game Finalized
              </h1>
              <p className="text-white/50 mt-1 text-base">Final settlement report.</p>
            </div>
          </div>

          {/* Mobile portrait can't fit the money columns side-by-side.
              Wrapping in a horizontal scroll container with a min-width
              keeps every column readable instead of being crushed
              off-screen. */}
          <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden shadow-2xl">
            <div className="overflow-x-auto">
              <div className="min-w-[560px]">
                <div className="grid grid-cols-4 gap-4 px-5 py-3 border-b border-white/10 bg-black/40 text-sm font-bold text-white/40 uppercase tracking-wider">
                  <div>Player</div>
                  <div className="text-right">Buy-in</div>
                  <div className="text-right">Cash Out</div>
                  <div className="text-right text-[#39FF14]">Game Profit</div>
                </div>
                <div className="divide-y divide-white/5">
                  {ranked.map((p, i) => (
                    <div
                      key={p.name}
                      className="grid grid-cols-4 gap-4 px-5 py-3 items-center hover:bg-white/5 transition-colors"
                    >
                      <div className="font-bold flex items-center gap-2">
                        {/* Crown is always in the DOM so the column
                            width doesn't jump when the leader changes
                            between players. */}
                        <Crown
                          size={14}
                          className={`shrink-0 ${i === 0 ? "text-yellow-400" : "invisible"}`}
                        />
                        <span>{p.name}</span>
                      </div>
                      <div className="text-right text-white/70 text-base">£{p.buyIn.toFixed(2)}</div>
                      <div className="text-right text-white/70 text-base">£{(p.cashOut || 0).toFixed(2)}</div>
                      <div
                        className={`text-right font-black text-xl ${
                          p.net >= 0 ? "text-[#39FF14]" : "text-red-400"
                        }`}
                      >
                        {p.net > 0 ? "+" : ""}£{p.net.toFixed(2)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 flex justify-end gap-3">
            <button
              onClick={() => {
                setShowResults(false);
                sync.resume();
              }}
              className="px-5 py-3 bg-white/5 hover:bg-white/10 transition-colors rounded-xl font-bold tracking-widest uppercase border border-white/10 text-base"
            >
              Back to Table
            </button>
            {/* The snapshot is cleared on a successful save in
                calculateResults — if the save failed, we DON'T want to
                clear here, otherwise the user loses the in-memory data
                they could otherwise recover via "Resume Live Session". */}
            <Link href="/">
              <button className="px-6 py-3 bg-[#39FF14]/10 border border-[#39FF14]/40 text-[#39FF14] hover:bg-[#39FF14]/20 transition-colors rounded-xl font-black tracking-widest uppercase shadow-xl text-base">
                Return to Dashboard
              </button>
            </Link>
          </div>

          <LeaderboardShifts gameId={gameId} players={players} location={venue} />
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 md:min-h-0 md:overflow-hidden text-[#FAFAFA] flex flex-col xl:flex-row gap-3 px-3 md:px-6 xl:px-8 py-3">
      {isTest && <TestGameBanner />}
      {/* LEFT COLUMN — Timer + Audit + End */}
      <aside className="xl:w-[340px] shrink-0 flex flex-col gap-3 min-h-0">
        {/* Timer Card with gradient drain */}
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
                className="text-white/40 hover:text-white transition-colors p-1"
                title="Edit configuration (B)"
              >
                <Settings size={16} />
              </button>
            </div>

            <p className="text-white/50 font-bold tracking-widest uppercase text-xs mb-1">
              Level {blindLevel}
            </p>
            <div
              className={`text-5xl md:text-6xl font-black tracking-tighter drop-shadow-lg tabular-nums mb-1 ${
                expired ? "text-red-500 animate-pulse" : lowTime ? "text-yellow-300" : "text-white"
              }`}
            >
              {formatTime(timeLeft)}
            </div>
            <p className="text-lg font-black text-cyan-300 tracking-widest">
              £{smallBlind.toFixed(2)} / £{bigBlind.toFixed(2)}
            </p>
            <p className="text-[11px] font-bold tracking-widest text-white/40 uppercase mt-1 flex items-center gap-1">
              <ArrowUp size={9} className="text-cyan-400/70" />
              Next: £{(smallBlind * 2).toFixed(2)} / £{(bigBlind * 2).toFixed(2)}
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
                title={expired ? "Double the blinds and start the next level" : undefined}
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
                className="w-12 flex items-center justify-center rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
                title="Reset (R)"
              >
                <RotateCcw size={16} />
              </button>
              <button
                onClick={() => {
                  const next = !isMutedRef.current;
                  isMutedRef.current = next;
                  setIsMuted(next);
                }}
                className="w-12 flex items-center justify-center rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
                title={isMuted ? "Unmute sound" : "Mute sound"}
              >
                {isMuted ? <VolumeX size={16} className="text-white/30" /> : <Volume2 size={16} className="text-white/70" />}
              </button>
            </div>
          </div>
        </div>

        {/* Audit */}
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-4 shadow-lg shrink-0">
          <div className="flex items-center justify-between mb-2.5">
            <h3 className="text-white/50 font-bold tracking-widest uppercase text-xs">
              Table Audit
            </h3>
            {chipLeader && stillIn.length > 1 && (
              <span className="flex items-center gap-1 text-xs font-bold tracking-widest uppercase text-yellow-400">
                <Crown size={10} /> {chipLeader.name}
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-sm">
              <span className="text-white/60">Buy-ins</span>
              <span className="font-bold text-[#39FF14]">£{totalBuyIns.toFixed(2)}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-white/60">Cashed Out</span>
              <span className="font-bold text-white">£{totalCashOuts.toFixed(2)}</span>
            </div>
            <div className="pt-2 border-t border-white/10 flex justify-between items-center">
              <span className="text-xs font-bold uppercase tracking-wider text-white/50">
                Chips on Table
              </span>
              <span className="font-black text-lg text-cyan-400 tabular-nums">
                £{(totalBuyIns - totalCashOuts).toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between items-center text-xs tracking-widest uppercase font-bold text-white/30">
              <span>Still In</span>
              <span>{stillIn.length} / {players.length}</span>
            </div>
            <div className="flex justify-between items-center text-xs tracking-widest uppercase font-bold text-white/30 pt-1">
              <span>Session</span>
              <span className="font-mono">{formatSessionTime(sessionSeconds)}</span>
            </div>
          </div>
        </div>

        {/* Event Log */}
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden md:flex-1 md:min-h-0 flex flex-col max-h-[280px] md:max-h-none">
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between shrink-0">
            <h3 className="text-base md:text-lg font-black tracking-widest uppercase text-white/70">Events</h3>
            <span className="text-xs font-mono text-white/30">{events.length}</span>
          </div>
          <div role="log" aria-live="polite" aria-label="Game events" className="md:flex-1 md:min-h-0 overflow-auto p-2 flex flex-col gap-1">
            {events.map((ev) => {
              const color =
                ev.type === "rebuy" ? "text-[#39FF14]" :
                ev.type === "buyin" ? "text-[#39FF14]" :
                ev.type === "join" ? "text-cyan-300" :
                ev.type === "bust" ? "text-red-400" :
                ev.type === "level" ? "text-cyan-400" :
                ev.type === "undo" ? "text-yellow-400" :
                "text-white/40";
              const icon =
                ev.type === "rebuy" ? "+" :
                ev.type === "buyin" ? "£" :
                ev.type === "join" ? "→" :
                ev.type === "bust" ? "✕" :
                ev.type === "level" ? "▲" :
                ev.type === "undo" ? "↩" : ev.type === "seats" ? "◎" : "·";
              return (
                <div key={ev.id} className="flex items-start gap-2 px-2 py-1.5 rounded-lg hover:bg-white/[0.03] transition-colors">
                  <span className={`text-sm font-black ${color} shrink-0 w-4 text-center`}>{icon}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-white/70 truncate">{ev.label}</p>
                  </div>
                  <span className="text-xs font-mono text-white/20 shrink-0">
                    {ev.ts.getHours().toString().padStart(2,"0")}:{ev.ts.getMinutes().toString().padStart(2,"0")}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {chips && (
          <ChipBalanceFlag
            players={players}
            onOpen={() => setHostTool({ kind: "chips", initialSet: chips.set })}
          />
        )}
        <button
          onClick={calculateResults}
          className="w-full py-3 rounded-xl border-2 border-[#39FF14]/50 bg-[#39FF14]/10 text-[#39FF14] font-black tracking-widest uppercase hover:bg-[#39FF14]/20 hover:shadow-[0_0_30px_rgba(57,255,20,0.3)] transition-all text-base shrink-0"
        >
          End Game
        </button>
      </aside>

      {/* RIGHT — Player roster
          Mobile (< md): stacked cards, one per player. Inputs sit in a
          3-column grid so Buy-in / Food / Cash Out line up the way you'd
          read them on a sheet of paper.
          Tablet+ (md:): original spreadsheet table with sticky player col. */}
      <section className="md:flex-1 md:min-h-0 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden flex flex-col">
        <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between shrink-0 bg-black/30">
          <h2 className="text-base md:text-lg font-black tracking-widest uppercase text-white/70">Live Table</h2>
          <div className="flex items-center gap-3">
            <LiveGameSaveIndicator status={syncStatus} onResolve={() => sync.reprompt()} />
            <span className="text-xs font-mono tracking-widest uppercase text-white/30">
              {players.length} players
            </span>
            <button
              onClick={() =>
                seating
                  ? setHostTool({ kind: "seats", animate: false })
                  : drawSeatsNow()
              }
              title={seating ? "Show the seat draw" : "Randomly draw seats and the first dealer"}
              className="inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 font-bold text-xs uppercase tracking-widest transition-colors"
            >
              <Armchair size={12} /> Seats
            </button>
            <button
              onClick={() =>
                setHostTool({ kind: "chips", initialSet: chips?.set ?? loadRememberedChipSet() })
              }
              title="Count chips to fill in cash-outs"
              className="inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/70 font-bold text-xs uppercase tracking-widest transition-colors"
            >
              <Coins size={12} /> Chips
            </button>
            <button
              onClick={openAddPlayer}
              title="Add a player who arrived late"
              className="inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-[#39FF14]/5 hover:bg-[#39FF14]/15 border border-[#39FF14]/20 hover:border-[#39FF14]/50 text-[#39FF14] font-bold text-xs uppercase tracking-widest transition-colors"
            >
              <UserPlus size={12} /> Add
            </button>
          </div>
        </div>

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

      {/* Edit Config Modal */}
      {showConfig && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="config-dialog-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 bg-black/80 backdrop-blur-md z-[100] flex items-center justify-center p-6"
          onClick={() => setShowConfig(false)}
        >
          <motion.div
            initial={{ scale: 0.95 }}
            animate={{ scale: 1 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0E1117] border border-white/10 rounded-3xl max-w-sm w-full p-6 md:p-7 relative shadow-[0_0_50px_rgba(0,0,0,0.5)] max-h-[90vh] overflow-y-auto"
          >
            <button
              onClick={() => setShowConfig(false)}
              className="absolute top-5 right-5 text-white/50 hover:text-white inline-flex items-center justify-center w-9 h-9 rounded-md hover:bg-white/5 transition-colors"
              aria-label="Close"
            >
              <X size={22} />
            </button>

            <h2 id="config-dialog-title" className="text-2xl font-black tracking-tight mb-1 uppercase pr-10">Advance Level</h2>
            <p className="text-white/50 mb-1 text-base">Pre-filled at 2× current blinds.</p>
            <p className="text-xs text-white/30 font-mono uppercase tracking-widest mb-5">
              currently £{smallBlind.toFixed(2)} / £{bigBlind.toFixed(2)} · level {blindLevel}
            </p>

            <div className="space-y-5">
              <div className="flex gap-3">
                <div className="flex-1">
                  <label className="block text-xs font-bold text-white/50 uppercase mb-1.5">
                    Small Blind (£)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9]*[.,]?[0-9]*"
                    value={editSmallBlind}
                    onChange={(e) => setEditSmallBlind(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-white font-bold focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all"
                  />
                </div>
                <div className="flex-1">
                  <label className="block text-xs font-bold text-white/50 uppercase mb-1.5">
                    Big Blind (£)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    pattern="[0-9]*[.,]?[0-9]*"
                    value={editBigBlind}
                    onChange={(e) => setEditBigBlind(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-white font-bold focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-white/50 uppercase mb-1.5">
                  Timer (Minutes)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={editTimerMinutes}
                  onChange={(e) => setEditTimerMinutes(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-white font-bold focus:outline-none focus:border-yellow-400 focus:ring-1 focus:ring-yellow-400 transition-all"
                />
              </div>
            </div>

            <button
              onClick={applyConfig}
              className="mt-6 w-full py-3 rounded-xl bg-cyan-400/20 border border-cyan-400/50 text-cyan-400 font-black tracking-widest uppercase hover:bg-cyan-400/30 transition-all shadow-lg"
            >
              Apply & Advance Level
            </button>
          </motion.div>
        </motion.div>
      )}

      {/* Add Player Modal — late arrivals */}
      {showAddPlayer && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-player-dialog-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 bg-black/80 backdrop-blur-md z-[100] flex items-center justify-center p-6"
          onClick={() => setShowAddPlayer(false)}
        >
          <motion.form
            initial={{ scale: 0.95 }}
            animate={{ scale: 1 }}
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              addPlayerMidGame();
            }}
            className="bg-[#0E1117] border border-white/10 rounded-3xl max-w-sm w-full p-6 md:p-7 relative shadow-[0_0_50px_rgba(0,0,0,0.5)] max-h-[90vh] overflow-y-auto"
          >
            <button
              type="button"
              onClick={() => setShowAddPlayer(false)}
              className="absolute top-5 right-5 text-white/50 hover:text-white inline-flex items-center justify-center w-9 h-9 rounded-md hover:bg-white/5 transition-colors"
              aria-label="Close"
            >
              <X size={22} />
            </button>

            <h2 id="add-player-dialog-title" className="text-2xl font-black tracking-tight mb-1 uppercase pr-10 flex items-center gap-2">
              <UserPlus size={20} className="text-[#39FF14]" /> Add Player
            </h2>
            <p className="text-white/50 mb-5 text-base">
              Joins the table now. Their buy-in goes in the event log with the time.
            </p>

            <div className="space-y-5">
              {addCandidates.length > 0 && (
                <div>
                  <span className="block text-xs font-bold text-white/50 uppercase mb-1.5">Regulars</span>
                  <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                    {addCandidates.map((k) => {
                      const picked = addName.trim().toLowerCase() === k.name.toLowerCase();
                      return (
                        <button
                          type="button"
                          key={k.name}
                          onClick={() => setAddName(k.name)}
                          aria-pressed={picked}
                          className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full border text-sm font-bold transition-colors ${
                            picked
                              ? "bg-[#39FF14]/15 border-[#39FF14]/60 text-[#39FF14]"
                              : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10"
                          }`}
                        >
                          <PlayerAvatar
                            name={k.name}
                            avatarUrl={k.avatar_url}
                            size={22}
                            className="rounded-full shrink-0"
                          />
                          {k.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="add-player-name" className="block text-xs font-bold text-white/50 uppercase mb-1.5">
                  Name
                </label>
                <input
                  id="add-player-name"
                  type="text"
                  autoComplete="off"
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  placeholder="Pick above or type a name"
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-white font-bold focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14] transition-all"
                />
              </div>

              <div>
                <label htmlFor="add-player-buyin" className="block text-xs font-bold text-white/50 uppercase mb-1.5">
                  Buy-in (£)
                </label>
                <input
                  id="add-player-buyin"
                  type="text"
                  inputMode="decimal"
                  pattern="[0-9]*[.,]?[0-9]*"
                  value={addBuyIn}
                  onChange={(e) => setAddBuyIn(e.target.value)}
                  placeholder="0"
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2.5 text-[#39FF14] font-bold focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14] transition-all tabular-nums"
                />
                <MoneySlider
                  label="Buy-in for the new player"
                  value={parseFloat(addBuyIn.replace(",", ".")) || 0}
                  onChange={(v) => setAddBuyIn(v === 0 ? "" : String(v))}
                />
              </div>
            </div>

            <button
              type="submit"
              className="mt-6 w-full py-3 rounded-xl bg-[#39FF14]/15 border border-[#39FF14]/50 text-[#39FF14] font-black tracking-widest uppercase hover:bg-[#39FF14]/25 hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-all shadow-lg"
            >
              Add to Table
            </button>
          </motion.form>
        </motion.div>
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

      {/* Help Modal */}
      {showHelp && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-dialog-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="fixed inset-0 bg-black/80 backdrop-blur-md z-[100] flex items-center justify-center p-6"
          onClick={() => setShowHelp(false)}
        >
          <motion.div
            initial={{ scale: 0.95 }}
            animate={{ scale: 1 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#0E1117] border border-white/10 rounded-3xl max-w-sm w-full p-6 md:p-7 relative max-h-[90vh] overflow-y-auto"
          >
            <button
              onClick={() => setShowHelp(false)}
              className="absolute top-5 right-5 text-white/50 hover:text-white inline-flex items-center justify-center w-9 h-9 rounded-md hover:bg-white/5 transition-colors"
              aria-label="Close"
            >
              <X size={22} />
            </button>
            <h2 id="help-dialog-title" className="text-xl font-black tracking-tight mb-5 uppercase flex items-center gap-3 pr-10">
              <Keyboard size={20} className="text-[#39FF14]" /> Shortcuts
            </h2>
            <ul className="space-y-2.5 text-base">
              {[
                ["Space", "Start / pause the timer"],
                ["R", "Reset the current level timer"],
                ["B", "Open level-advance dialog"],
                ["?", "Toggle this help"],
              ].map(([key, label]) => (
                <li key={key} className="flex items-center justify-between gap-4">
                  <span className="text-white/70">{label}</span>
                  <kbd className="font-mono text-sm font-bold tracking-wider px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[#39FF14] uppercase">
                    {key}
                  </kbd>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </main>
  );
}

export default function ActiveGamePage() {
  return (
    <Suspense fallback={<LoadingSession />}>
      <ActiveGameContent />
    </Suspense>
  );
}
