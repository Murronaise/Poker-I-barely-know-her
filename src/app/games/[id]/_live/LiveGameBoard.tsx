"use client";

import { symbolHere, venueHere } from "@/lib/groups/settings";
import { useCallback, useState, useEffect, useRef, useMemo, useSyncExternalStore, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { useSearchParams } from "next/navigation";
import { useRouter } from "@/lib/groups/nav";
import Link from "@/lib/groups/nav";
import {
  Play,
  Pause,
  Pizza,
  CircleDollarSign,
  Settings,
  ArrowRightSquare,
  Keyboard,
  ArrowUp,
  UserPlus,
  Armchair,
  Coins,
  Clock,
  ChevronDown,
  Spade,
  BookOpen,
  Crown,
  Palette,
  Brass,
  MoreHorizontal,
  ChevronLeft,
} from "@/components/icons";
import LiveGameSaveIndicator from "@/components/LiveGameSaveIndicator";
import {
  clearLiveGameId,
  clearLiveGameState,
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
import { isGameSaved, playedAtFromEvents, saveFinalizedGame } from "@/lib/games-db";
import { notifyPersonalBests } from "@/lib/personal-best-client";
import { clearGameStoreCache } from "@/lib/game-store";
import { TEST_GAME_PARAM, endAsTest, markTestGameEnded } from "@/lib/test-games";
import { addPlayerBuyInText, resolveDefaultBuyIn, startingRoster } from "@/lib/live-buyin";
import { checkGuestName } from "@/lib/guests";
import TestGameBanner from "@/components/TestGameBanner";
import ChipCounter, { ChipBalanceFlag } from "@/components/host-tools/ChipCounter";
import ChipsToHandOutSheet from "@/components/host-tools/ChipsToHandOutSheet";
import TvCastButton, { TvCastSheet } from "@/components/host-tools/TvCast";
import { SeatDrawReveal } from "@/components/host-tools/SeatDraw";
import { drawSeats, type SeatDraw } from "@/lib/seat-draw";
import { hasRememberedChipSet, loadRememberedChipSet, rememberChipSet, repriceCounts, hasCounts, stackPence, type ChipCountState, type ChipDenom } from "@/lib/chip-count";
import { applyExchangeToRow, describeExchangeEvent, rebuyAskFor, type ChipCountMap } from "@/lib/chip-requests";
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
import PhoneTable from "./PhoneTable";
import ActionBar from "./ActionBar";
import { PlayerTableRow, type PlayerRowHandlers } from "./PlayerRosterRows";
import EventCorrectionSheet from "./EventCorrectionSheet";
import ChipMismatchSheet from "./ChipMismatchSheet";
import CountUpSheet from "./CountUpSheet";
import { countUp } from "./countUp";
import HandHelperSheet from "./HandHelperSheet";
import { createHandHelperDraft, type HandHelperState } from "./handHelper";
import WhoWinsSheet from "./WhoWinsSheet";
import SidePotsSheet, { createSidePotsDraft, type SidePotsDraft } from "./SidePotsSheet";
import { createShowdown, type ShowdownState } from "./showdown";
import { findNightHand, nightHandLabel, type NightHand } from "@/lib/hand-of-the-night";
import ChipRequestsPanel from "./ChipRequestsPanel";
import RebuyAsks, { PRETEND } from "./RebuyAsks";
import { usePendingChipRequests, type ChipCountRequestRow } from "@/lib/chip-requests-db";
import MoreMenu, { type TableTool } from "./MoreMenu";
import { BombPotBanner, BombPotSheet, useBombPots } from "./BombPots";
import FoodSplitSheet from "./FoodSplitSheet";
import SwapChipsSheet from "./SwapChipsSheet";
import ScanCodeSheet from "./ScanCodeSheet";
import ShotClockSheet from "./ShotClockSheet";
import TableLookSheet from "./TableLookSheet";
import UndoBanner, { UndoStrip, type UndoBannerState } from "./UndoBanner";
import { undoCashOutLabel } from "./rowStatus";
import { latestOpenBust, planCorrection, type CorrectionKind } from "./corrections";
import ResultsScreen, { NoPlayersScreen, type ResultsSaveState } from "./ResultsScreen";
import { AddPlayerDialog, AdvanceLevelDialog, EndGameConfirmDialog, ShortcutsDialog } from "./dialogs";
import { formatMoney, typedNumber } from "@/lib/money";
import { nextBlinds, nextLevelText } from "@/lib/blind-schedule";
import { useBlindScheduleTimer } from "./useBlindScheduleTimer";
import { ChipStackTimer } from "@/components/ChipStackTimer";
import DealAnimation from "./DealAnimation";
import { markDealt, shouldDeal } from "@/lib/deal-animation";
import { loadRememberedLook, rememberLook, startingLook, type TableLook } from "@/lib/table-looks";
import { useWearLook } from "@/lib/use-festive";

/** Give up waiting on a dead connection, so the host gets a retry button instead of a spinner. */
function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timed out")), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/** Whether this rebuy is the second half of a double tap. Nobody loses a second stack this fast. */
function isDoubleTap(last: { name: string; at: number }, name: string): boolean {
  const at = Date.now();
  if (last.name === name && at - last.at < 1200) return true;
  Object.assign(last, { name, at });
  return false;
}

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
  const router = useRouter();
  const syncStatus = useSyncExternalStore(sync.subscribe, sync.getStatus, sync.getStatus);

  const playersQuery = searchParams.getAll("players");
  const hasPlayersInUrl = playersQuery.length > 0;
  const sbQuery = searchParams.get("sb") || "0.10";
  const bbQuery = searchParams.get("bb") || "0.20";
  const timerQuery = searchParams.get("timer") || "15";
  const venueQuery = searchParams.get("venue") || "";

  const initialMinutes = parseInt(timerQuery, 10) || 15;
  // A game restored on another device opens as a bare /games/<id>, so the
  // venue travels inside the snapshot too.
  const venue = venueQuery || restored?.meta?.venue || venueHere();
  // Same reasoning as venue: a game restored on another device opens as a
  // bare /games/<id>, so the night's buy-in (used to size the rebuy chips)
  // has to travel inside the snapshot too, not just the URL.
  const defaultBuyIn = resolveDefaultBuyIn(searchParams.get("buyin"), restored?.meta?.defaultBuyIn);
  // Admin test game: never saved to `games` (see src/lib/test-games.ts).
  const isTest = restored ? restored.meta?.test === true : searchParams.get(TEST_GAME_PARAM) === "1";

  // `restored` (from LiveGameBootstrap) overrides the URL-derived initial
  // state so a refresh, a reopened tab, or another device resumes buy-ins,
  // busts, rebuys, the event log, blinds and the timer instead of resetting.

  // Event log. Defined early (ahead of the blind-schedule/timer state right
  // below) because useBlindScheduleTimer needs addEvent to log the "level"
  // events a schedule advance or manual override produces.
  const [events, setEvents] = useState<GameEvent[]>(() => {
    if (restored) {
      return restored.events.map((e) => ({ ...e, ts: new Date(e.ts) }));
    }
    return [{ id: 0, type: "start", label: "Game started", ts: new Date() }];
  });
  const nextEventId = useRef(
    restored ? Math.max(0, ...restored.events.map((e) => e.id)) + 1 : 1,
  );
  const addEvent = (ev: Omit<GameEvent, "id" | "ts">, ts: Date = new Date()): number => {
    const id = nextEventId.current++;
    setEvents((prev) => [{ ...ev, id, ts }, ...prev]);
    return id;
  };

  // E3: bottom-anchored Undo (thumb zone) shared by bust, rebuy and
  // timer-reset — see UndoBanner.tsx. A new action replaces whatever banner
  // is already showing (same correction pattern as a rapid double bust/
  // rebuy already used) rather than stacking a second one. Defined before
  // useBlindScheduleTimer below, which calls it from resetTimer.
  const [undoBanner, setUndoBanner] = useState<UndoBannerState | null>(null);
  const undoBannerKeyRef = useRef(0);
  const showUndoBanner = (message: string, onUndo: () => void) => {
    undoBannerKeyRef.current += 1;
    setUndoBanner({ key: undoBannerKeyRef.current, message, onUndo });
  };
  const dismissUndo = () => setUndoBanner(null);

  // Blind schedule + timer (src/lib/blind-schedule.ts, useBlindScheduleTimer.ts) —
  // see that file for the full behavior; this component only owns the
  // non-timer-specific UI toggle below and the keyboard-shortcut wiring
  // further down.
  const {
    schedule,
    maxTime,
    endsAt,
    remainingMs,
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
    smallBlind,
    bigBlind,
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
  } = useBlindScheduleTimer({
    restored,
    scheduleParam: searchParams.get("schedule"),
    sbQuery,
    bbQuery,
    initialMinutes,
    addEvent,
    showUndoBanner,
  });

  // E9: below `xl`, the Timer card / TableAudit / EventLog fold away behind
  // the compact blinds-and-time strip above the player list — collapsed by
  // default so players are the first thing the host sees. Always expanded
  // at `xl` and up regardless of this (desktop/tablet is unchanged).
  const [showTimerDetails, setShowTimerDetails] = useState(false);
  const timerDetailsRef = useRef<HTMLDivElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const auditRef = useRef<HTMLDivElement>(null);
  // It sits under the whole player list, so opening it has to go there too, or
  // nothing on screen changes.
  const [showMore, setShowMore] = useState(false);
  const openDetails = (what: "clock" | "money" | "log") => {
    flushSync(() => setShowTimerDetails(true));
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    (what === "log" ? logRef : what === "money" ? auditRef : timerDetailsRef).current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  };

  // Player State — every player starts with the default buy-in supplied on
  // the create form (or 0 to leave blank). Players can still rebuy or edit.
  const [players, setPlayers] = useState<PlayerState[]>(() => {
    if (restored) return restored.players;
    return startingRoster(playersQuery, defaultBuyIn);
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
    // "62.40", not "62.4", once they've moved on from the box.
    return Number.isInteger(numeric) ? String(numeric) : numeric.toFixed(2);
  };

  const [showResults, setShowResults] = useState(false);
  // Where End Game's save has got to. The results screen says so plainly, so
  // a failed save can't pass for a finished one.
  const [saveState, setSaveState] = useState<ResultsSaveState>("saving");
  // The host went Back to Table after a successful save (see meta.reopened).
  const [reopened, setReopened] = useState(restored?.meta?.reopened === true);
  // True once this table is known to own the copy in history, i.e. ending it
  // again may replace it. Otherwise an existing copy is never overwritten.
  const ownsSavedGameRef = useRef(restored?.meta?.reopened === true);
  // True while End Game's save is in flight. The ref blocks a double tap in
  // the same tick (before React re-renders); the state greys the button.
  const [finalizing, setFinalizing] = useState(false);
  const finalizingRef = useRef(false);
  /** When End game was first tapped: a save that only gets through tomorrow mustn't make it a 12 hour night. */
  const endedAtRef = useRef<number | null>(null);
  // E2: one consistent confirm sheet between validation passing and the
  // actual finalize — see calculateResults/finalizeGame below.
  const [showEndGameConfirm, setShowEndGameConfirm] = useState(false);
  // End Game's count-up: everyone's cash-out on one screen, opened by
  // calculateResults when somebody is missing or it doesn't add up.
  const [showCountUp, setShowCountUp] = useState(false);
  // B6: the last-resort even split with its before-and-after, opened from the
  // count-up when nobody can find the mistake — see ChipMismatchSheet.tsx.
  const [showChipMismatchSheet, setShowChipMismatchSheet] = useState(false);
  // Counts and swaps players have sent, waiting for the host's own recount.
  // Read once here for both the requests panel and the count-up, which can
  // open one of them directly (reviewRequestId).
  // Rebuys are answered at the top of the table instead (RebuyAsks).
  const { requests: allRequests, answered } = usePendingChipRequests(gameId);
  const chipRequests = useMemo(() => allRequests.filter((r) => r.kind !== "rebuy"), [allRequests]);
  const [pretendAsks, setPretendAsks] = useState<ChipCountRequestRow[]>([]);
  const rebuyAsks = useMemo(() => [...allRequests.filter((r) => r.kind === "rebuy"), ...pretendAsks], [allRequests, pretendAsks]);
  const [reviewRequestId, setReviewRequestId] = useState<string | null>(null);
  const [showHandHelper, setShowHandHelper] = useState(false);
  // HH3: owned here (not inside the sheet) so closing/reopening the sheet
  // mid-hand doesn't throw away the cards you've already entered.
  const [handHelperDraft, setHandHelperDraft] = useState<HandHelperState>(createHandHelperDraft);
  // Same for "Who wins?". The only part of it that's ever saved is a hand the
  // host picks as Hand of the Night, which goes in the log like anything else.
  const [showWhoWins, setShowWhoWins] = useState(false);
  const [sidePots, setSidePots] = useState<SidePotsDraft>(createSidePotsDraft);
  const [showSidePots, setShowSidePots] = useState(false);
  const [showHandOut, setShowHandOut] = useState(false);
  // The small tools: only one is ever open, and none of them keep a draft.
  const [openTool, setOpenTool] = useState<"shot-clock" | "food" | "swap" | "scan" | "bomb-pots" | null>(null);
  const closeTool = useCallback(() => setOpenTool(null), []);
  const bombs = useBombPots(gameId, !showResults);
  const [showdown, setShowdown] = useState<ShowdownState>(createShowdown);
  const nightHand = useMemo(() => findNightHand(events.map((e) => ({ ...e, at: e.ts.getTime() }))), [events]);
  const [showHelp, setShowHelp] = useState(false);
  // "Add player" dialog (late arrivals), see addPlayerMidGame.
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [addName, setAddName] = useState("");
  const [addBuyIn, setAddBuyIn] = useState("");
  // M1: the dialog can add a one-night guest instead of a regular. Only offered
  // once the database has the `is_guest` column (probed below), so a guest can
  // never be saved as an ordinary player by mistake.
  const [addGuest, setAddGuest] = useState(false);
  const [guestsAvailable, setGuestsAvailable] = useState(false);
  // Host tools (src/components/host-tools): seat draw and chip counter.
  // Both results ride in the snapshot so a reload or spectator sees them.
  const [seating, setSeating] = useState<SeatDraw | undefined>(restored?.seating);
  const [chips, setChips] = useState<ChipCountState | undefined>(restored?.chips);
  // The felt, card backs and special night (src/lib/table-looks.ts). Saved with
  // the game, so players' phones and the TV wear it too, and remembered on this
  // phone for the next one.
  const [look, setLook] = useState<TableLook>(
    () => restored?.look ?? startingLook(new Date(), loadRememberedLook()),
  );
  const [showLook, setShowLook] = useState(false);
  useWearLook(look);
  const pickLook = (next: TableLook) => {
    setLook(next);
    rememberLook(next);
  };
  // Set by the Auto-Balance toast action when it last evened out a chip-count
  // mismatch (positive = chips counted over the pot, negative = short); reset
  // to null by every OTHER path that changes a cashOut, so a stale value from
  // an old auto-balance never rides along after a manual fix makes it moot.
  const [chipDiscrepancyPence, setChipDiscrepancyPence] = useState<number | null>(null);
  const [hostTool, setHostTool] = useState<
    null | { kind: "seats"; animate: boolean } | { kind: "chips"; initialSet: ChipDenom[] }
  >(null);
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

  // UI-14: the one-time "cards dealt" flourish on a brand-new game. Decided
  // once on mount (never for a restored game, and never twice for the same
  // game id on this device), and marked as dealt straight away so a reload
  // mid-animation doesn't replay it. Picking new card backs deals a round too.
  const dealDecidedRef = useRef(false);
  const [deal, setDeal] = useState<{ names: string[]; clearTo?: number; round: number } | null>(null);
  useEffect(() => {
    if (dealDecidedRef.current) return;
    dealDecidedRef.current = true;
    if (!shouldDeal({ restored: !!restored, gameId, playerCount: players.length })) return;
    markDealt(gameId);
    // Start with the shuffle sound (250ms in) rather than before it.
    // No cleanup: dev Strict Mode runs this effect twice and would cancel it.
    setTimeout(() => setDeal({ names: players.map((p) => p.name), round: 0 }), 250);
    // Mount-only on purpose: later roster changes must not re-deal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  // Is the guest column in the database yet? Hidden until it is, or if the
  // check itself fails. A game that already has a guest keeps working either way.
  useEffect(() => {
    let cancelled = false;
    void supabase
      .from("game_players")
      .select("is_guest")
      .limit(1)
      .then(({ error }) => {
        if (!cancelled) setGuestsAvailable(!error);
      });
    return () => {
      cancelled = true;
    };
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
    const counting = showCountUp || showChipMismatchSheet || showEndGameConfirm;
    // avatar_url is display-only and arrives async after mount; leave it out
    // of the change key so fetching avatars isn't treated as an edit.
    const key = JSON.stringify([
      players.map((p) => [p.name, p.buyIn, p.foodSpend, p.cashOut, p.guest ?? false]),
      serializedEvents,
      blinds,
      maxTime,
      endsAt,
      endsAt === null ? remainingMs : null,
      seating ?? null,
      chips ?? null,
      schedule ?? null,
      reopened,
      counting,
      look,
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
        ...(reopened ? { reopened: true } : {}),
        ...(counting ? { counting: true } : {}),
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
      // Nothing counted yet, but the host has set what the chips are worth:
      // players counting their own need the same values.
      ...(chips
        ? { chips }
        : hasRememberedChipSet()
          ? { chips: { set: loadRememberedChipSet(), counts: {} } }
          : {}),
      ...(schedule ? { schedule } : {}),
      look,
    };
    lastSnapshotRef.current = snapshot;
    if (changed) saveLiveGameState(gameId, snapshot);
    sync.update(snapshot);
    // `timeLeft` is deliberately not a dependency: it moves every second
    // while running, but `endsAt` already pins the running clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, players, events, maxTime, smallBlind, bigBlind, blindLevel, showResults, endsAt, remainingMs, noPlayers, venue, defaultBuyIn, isTest, restored, sync, seating, chips, schedule, reopened, showCountUp, showChipMismatchSheet, showEndGameConfirm, look]);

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
        if (reviewRequestId) { setReviewRequestId(null); return; }
        if (showCountUp) { setShowCountUp(false); return; }
        if (showConfig) { setShowConfig(false); return; }
        if (showHelp) { setShowHelp(false); return; }
        if (showAddPlayer) { setShowAddPlayer(false); return; }
        if (showLook) { setShowLook(false); return; }
      }

      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }
      if (showResults || showConfig || showAddPlayer || showEndGameConfirm || showChipMismatchSheet || showCountUp || showHandHelper || showWhoWins || showSidePots || showHandOut || openTool || showLook || hostTool) return;
      // Pop-ups this board doesn't own, like the one for two phones disagreeing.
      if (!showHelp && document.querySelector("[role=dialog]")) return;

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
  }, [showResults, showConfig, showHelp, showAddPlayer, showEndGameConfirm, showChipMismatchSheet, showCountUp, reviewRequestId, showHandHelper, showWhoWins, showSidePots, showHandOut, openTool, showLook, hostTool]);

  // The keyboard listener is registered once per modal/blind change; it
  // reaches the current timer handlers through this ref so it never acts on
  // a stale `endsAt`. toggleTimer/resetTimer/openConfig come from
  // useBlindScheduleTimer above.
  useEffect(() => {
    timerKeysRef.current = { toggle: toggleTimer, reset: resetTimer, advance: openConfig };
  });

  /** To the penny: the save refuses a pot that's out by a fraction of one. */
  const toPence = (pounds: number) => Math.round(pounds * 100) / 100;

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
          const num = typedNumber(val);
          if (!Number.isFinite(num) || num < 0) return { ...p, cashOut: 0 };
          return { ...p, cashOut: toPence(num) };
        }
        if (val === "") return { ...p, [field]: 0 };
        const num = typedNumber(val);
        if (!Number.isFinite(num) || num < 0) return { ...p, [field]: 0 };
        return { ...p, [field]: toPence(num) };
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
    navigator.vibrate?.(10);
    const id = addEvent({ type: "bust", player: name, label: `${name} busted out` });
    showUndoBanner(`${name} busted out`, () => applyCorrection(id, "unbust"));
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
      label: undoCashOutLabel(name, player?.cashOut ?? null),
      ...(bust ? { reverts: bust.id } : {}),
    });
  };

  const saveNightHand = (hand: NightHand) => {
    playSound("balanced");
    addEvent({ type: "hand", player: hand.player, label: nightHandLabel(hand) });
  };

  const lastRebuy = useRef({ name: "", at: 0 });
  const rebuyPlayer = (name: string, amount: number) => {
    if (isDoubleTap(lastRebuy.current, name)) return;
    setPlayers((prev) =>
      prev.map((p) =>
        p.name === name ? { ...p, buyIn: Number((p.buyIn + amount).toFixed(2)) } : p
      )
    );
    clearDraft(name, "buyIn");
    playSound("rebuy");
    navigator.vibrate?.(10);
    const id = addEvent({ type: "rebuy", player: name, amount, label: `${name} rebought +${formatMoney(amount)}` });
    // Preset rebuys already log themselves, so the onBlur on the buy-in
    // input must not double-log the same delta. Sync the tracker now.
    setLastLoggedBuyIns((s) => ({
      ...s,
      [name]: Number(((s[name] ?? 0) + amount).toFixed(2)),
    }));
    showUndoBanner(`${name} rebought ${formatMoney(amount, { short: true })}`, () => {
      lastRebuy.current.at = 0;
      applyCorrection(id, "remove");
    });
  };

  /** Test games only: somebody at the table "asks" for another buy-in, as if from their own phone. */
  const pretendRebuy = () => {
    const able = players.filter((p) => p.cashOut === null || p.cashOut === 0);
    const who = able[Math.floor(Math.random() * able.length)];
    if (!who) return void toast.error("Nobody is left in to ask.");
    const amount = Math.round((defaultBuyIn || who.buyIn || 20) * 100);
    setPretendAsks((asks) => [
      ...asks,
      {
        id: `${PRETEND}-${asks.length}`, gameId, userId: PRETEND, playerName: who.name, kind: "rebuy", chipSet: [], claimed: { amount },
        claimedTotalPence: amount, status: "pending", resolved: null, resolvedTotalPence: null,
        createdAt: new Date().toISOString(), resolvedAt: null, resolvedBy: null,
      },
    ]);
  };

  /** A rebuy asked for from the player's own phone. If they'd gone bust, they're back in. */
  const giveRebuy = (name: string, amount: number) => {
    if (liveRef.current.players.find((p) => p.name === name)?.cashOut === 0) undoBust(name);
    // It's already marked as given, so it can't be skipped as a double tap.
    lastRebuy.current.at = 0;
    rebuyPlayer(name, amount);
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
    const baselinePlayers = restored?.players ?? startingRoster(playersQuery, defaultBuyIn);
    const buyIns: Record<string, number> = {};
    const cashOuts: Record<string, number | null> = {};
    baselinePlayers.forEach((p) => {
      buyIns[p.name] = p.buyIn;
      cashOuts[p.name] = p.cashOut;
    });
    return { buyIns, cashOuts };
    // Intentionally mount-only — `restored`, `playersQuery`, and
    // `defaultBuyIn` are themselves stable for the life of the component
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
  const openFromMenu = (tool: TableTool) => {
    switch (tool) {
      case "helper": return setShowHandHelper(true);
      case "who-wins": return setShowWhoWins(true);
      case "side-pots": return setShowSidePots(true);
      case "chips": return setHostTool({ kind: "chips", initialSet: chips?.set ?? loadRememberedChipSet() });
      case "hand-out": return setShowHandOut(true);
      case "add": return openAddPlayer();
      case "seats": return seating ? setHostTool({ kind: "seats", animate: false }) : drawSeatsNow();
      case "tv": return setShowTv(true);
      case "look": return setShowLook(true);
      case "fix": return openDetails("log");
      case "pretend-rebuy": return pretendRebuy();
      default: return setOpenTool(tool);
    }
  };

  const openAddPlayer = () => {
    setAddName("");
    setAddGuest(false);
    // Default to the game's starting buy-in when the create form set one —
    // from the URL, or from the saved game when it was reopened without one.
    setAddBuyIn(addPlayerBuyInText(defaultBuyIn));
    setShowAddPlayer(true);
  };
  // A one-night guest: same money handling as anyone else (buy-in, rebuys,
  // cash-out, event log), but flagged so End Game saves them as a guest and
  // every lifetime screen leaves them out. Their name is typed freely, never
  // matched to the players table (a clash with a registered name is refused).
  const addGuestMidGame = () => {
    const check = checkGuestName(
      addName,
      knownPlayers.map((k) => k.name),
      players.map((p) => p.name),
    );
    if (!check.ok) {
      toast.error(check.error);
      return;
    }
    const buyIn = addBuyIn.trim() === "" ? 0 : typedNumber(addBuyIn);
    if (!Number.isFinite(buyIn) || buyIn < 0) {
      toast.error(`Enter a buy-in of ${symbolHere()}0 or more.`);
      return;
    }
    const name = check.name;
    const amount = Number(buyIn.toFixed(2));
    setPlayers((prev) => [
      ...prev,
      { name, buyIn: amount, foodSpend: 0, cashOut: null, guest: true },
    ]);
    setLastLoggedBuyIns((s) => ({ ...s, [name]: amount }));
    setLastLoggedCashOuts((s) => ({ ...s, [name]: null }));
    addEvent({
      type: "join",
      player: name,
      amount,
      label:
        amount > 0
          ? `${name} joined as a guest · bought in for ${formatMoney(amount)}`
          : `${name} joined as a guest`,
    });
    playSound("join");
    toast.success(`${name} added as a guest.`);
    setShowAddPlayer(false);
  };
  const addPlayerMidGame = () => {
    if (addGuest) {
      addGuestMidGame();
      return;
    }
    const typed = addName.trim().replace(/\s+/g, " ");
    if (!typed) {
      toast.error("Pick or type the player's name.");
      return;
    }
    if (players.some((p) => p.name.toLowerCase() === typed.toLowerCase())) {
      toast.error(`${typed} is already in this game. Use Rebuy, or Undo if they busted.`);
      return;
    }
    const buyIn = addBuyIn.trim() === "" ? 0 : typedNumber(addBuyIn);
    if (!Number.isFinite(buyIn) || buyIn < 0) {
      toast.error(`Enter a buy-in of ${symbolHere()}0 or more.`);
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
    // Only for somebody already counted: on its own, what they got back would look like their whole stack.
    if (chips?.counts[playerName]) {
      setChips({ set, counts: { ...chips.counts, [playerName]: applyExchangeToRow(chips.counts[playerName], giving, receiving) } });
    }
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
    // Compared in whole pence: the database refuses a save unless buy-ins and
    // cash-outs match to the penny.
    const { state } = countUp(players);
    if (state !== "balanced") {
      // Somebody is missing, or it doesn't add up. The count-up shows everyone
      // and what's still to count, so it all gets fixed in one place.
      if (state !== "counting") playSound("mismatch");
      setShowCountUp(true);
      return;
    }

    // Everyone's in and it matches — ask for confirmation before finalizing.
    // The actual finalize (finalizeGame) only runs from the confirm dialog's
    // "End game" button.
    setShowCountUp(false);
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
    setSaveState("saving");
    const browserClient = createSupabaseBrowserClient();
    endedAtRef.current ??= Date.now();
    const durationMinutes = calculateSessionDuration(events, endedAtRef.current);
    void (async () => {
      try {
        // Push the final cash-outs to the cloud copy, check no other device
        // has changed or ended the game, and stop autosaving, so a failed
        // finalize can still be recovered on any device and nothing
        // re-creates the live row after it's deleted below.
        const ready = await withTimeout(sync.prepareFinalize(), 20_000);
        if (ready === "conflict") {
          // Back to the table, where the "which copy?" prompt is showing.
          // They may play on from here, so the night ends when they next say so.
          endedAtRef.current = null;
          setShowResults(false);
          toast.error("Not saved yet. Choose what to keep, then tap End game again.", {
            duration: 10000,
          });
          return;
        }
        if (ready === "unreachable") throw new Error("couldn't reach the cloud copy");
        if (!ownsSavedGameRef.current) {
          const saved = await isGameSaved(browserClient, gameId);
          if (saved === null) throw new Error("couldn't check whether the game is already saved");
          if (saved) {
            setSaveState("already-saved");
            return;
          }
          // From here a retry may replace the copy: it can only be ours.
          ownsSavedGameRef.current = true;
        }
        await withTimeout(saveFinalizedGame(browserClient, {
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
            guest: p.guest === true,
          })),
          chipDiscrepancyPence,
          // The full rebuy/bust/undo log for this game (B10) — saved
          // best-effort, after the save above already succeeded; see
          // saveFinalizedGame.
          events,
        }), 30_000);
        clearGameStoreCache();
        clearLiveGameId();
        clearOfflineResumeGameId();
        // A refresh now shows "Game Finished", not a leftover table. Going
        // Back to Table writes it again (the snapshot gains `reopened`).
        clearLiveGameState(gameId);
        setSaveState("saved");
        toast.success("Game saved to history.");
        // Quietly push a "new personal best" to any player who just set one.
        notifyPersonalBests(gameId);
        // The game is safely in `games`; drop the live cloud copy (retried
        // on reconnect if this fails).
        void sync.discardRemote();
      } catch (err) {
        sync.resume();
        setSaveState("failed");
        console.error("[finalize] failed to save game:", err);
      } finally {
        finalizingRef.current = false;
        setFinalizing(false);
      }
    })();
  };

  // "It was a test", on the count-up and on End game's question. Not once this night has been saved, or might have been.
  const wasATest = async () => {
    if (finalizingRef.current || !lastSnapshotRef.current) return;
    finalizingRef.current = true;
    if (await endAsTest(sync, gameId, lastSnapshotRef.current)) router.replace("/"); // so Back doesn't open the table again
    else finalizingRef.current = false;
  };
  const onTest = isTest || reopened || saveState !== "saving" ? undefined : () => void wasATest();

  // fillPct/lowTime/expired/onBreak come from useBlindScheduleTimer above.

  // ===================== Player row handlers (stable bundle) =====================
  // The row components (PlayerRosterRows.tsx) are pure given a player, the
  // rebuy presets and this bundle — see that file for why the split is safe
  // (same handlers, just passed as props instead of closed over inline).
  const playerRowHandlers: PlayerRowHandlers = {
    displayMoney,
    isEditingCashOut: (name: string) => draftKey(name, "cashOut") in inputDrafts,
    setPlayerInput,
    clearDraft,
    commitBuyInChange,
    commitCashOutChange,
    bustPlayer,
    rebuyPlayer,
    undoBust,
  };

  // ===================== Spreadsheet ROW (memo) =====================
  const tableBody = useMemo(() => {
    return players.map((p) => (
      <PlayerTableRow key={p.name} player={p} rebuyPresets={rebuyPresets} handlers={playerRowHandlers} />
    ));
    // `inputDrafts` matters: the inputs render via displayMoney(), which reads
    // the draft buffer. A keystroke that changes the draft but not the parsed
    // number (the "." in "6.", the trailing "0" in "6.30") leaves `players`
    // untouched, so without this dep the memo wouldn't recompute and the
    // character would appear to be swallowed. `rebuyPresets` is read inside
    // too (the rebuy chip amounts).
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
        saveState={saveState}
        onRetry={finalizeGame}
        chipDiscrepancyPence={chipDiscrepancyPence}
        onBackToTable={() => {
          if (saveState === "saved") setReopened(true);
          endedAtRef.current = null;
          setShowResults(false);
          sync.resume();
        }}
      />
    );
  }

  return (
    <main className="relative isolate flex-1 md:min-h-0 md:overflow-hidden text-[#FBF2E0] flex flex-col xl:flex-row gap-3 md:px-6 xl:px-8 md:py-3">
      {/* UI-11: faint felt backdrop behind the cards (decorative only). */}
      <div aria-hidden="true" className="table-felt pointer-events-none absolute inset-0 -z-10 hidden md:block" />
      {deal && <DealAnimation key={deal.round} names={deal.names} clearTo={deal.clearTo} onDone={() => setDeal(null)} />}
      {isTest && <TestGameBanner pill />}
      {/* LEFT COLUMN — Timer + Audit + End.
          E9: below `xl`, this moves visually AFTER the player roster (order
          classes only — DOM position is unchanged, so xl:+ is untouched) so
          the host sees players first instead of scrolling past the timer,
          audit and log every time. */}
      <aside className="order-2 xl:order-1 max-md:px-3 xl:w-[340px] shrink-0 flex flex-col gap-3 min-h-0">
        {/* Timer Card with gradient drain. Below `xl` this whole card, plus
            TableAudit and EventLog, fold away behind the compact strip in
            the player section above — expanded here only when toggled, or
            unconditionally at `xl` and up (desktop/tablet is unchanged). */}
        <div
          id="live-timer-details"
          ref={timerDetailsRef}
          className={`${showTimerDetails ? "flex rise-in" : "hidden"} xl:flex flex-col gap-3 min-h-0 scroll-mt-20 xl:flex-1 xl:overflow-y-auto xl:-mx-2 xl:px-2 xl:*:shrink-0`}
        >
        {/* On a short screen this column scrolls, so the log never gets squeezed to nothing. */}
        <button
          type="button"
          onClick={() => {
            setShowTimerDetails(false);
            window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
          }}
          className="flex min-h-11 items-center gap-1.5 self-start pr-4 text-[16px] font-semibold md:hidden"
        >
          <ChevronLeft size={18} aria-hidden /> Back to the table
        </button>
        {/* The clock. Its edge turns brass when time is low and red when it's up. */}
        <div
          data-clock={expired ? "out" : lowTime ? "low" : undefined}
          className={`relative isolate rounded-2xl border bg-[#15171A] overflow-hidden shrink-0 transition-colors ${
            expired ? "border-red-500/60" : lowTime ? "border-[#E8C98F]/60" : "border-transparent"
          }`}
          style={{ minHeight: 240 }}
        >
          {/* Gradient drain — anchored bottom, shrinks as time runs out, then
              fills the card with red once it's up. */}
          <div
            aria-hidden
            className={`absolute inset-x-0 bottom-0 transition-[height] duration-1000 ease-linear pointer-events-none ${
              expired ? "bg-[#FF6F61]/20" : lowTime ? "bg-[#E8C98F]/20" : "bg-[#7DFF62]/10"
            }`}
            style={{ height: `${expired ? 100 : fillPct}%` }}
          />
          {/* Subtle moving sheen on the drain edge */}
          <div
            aria-hidden
            className="absolute inset-x-0 h-[2px] bg-white/25 pointer-events-none transition-all duration-1000 ease-linear"
            style={{ bottom: `${fillPct}%` }}
          />

          {/* Card content */}
          <div className="relative z-10 p-5 flex flex-col items-center justify-center h-full min-h-[240px]">
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
              <button
                onClick={() => setShowHelp(true)}
                className="text-white/85 hover:text-white inline-flex items-center justify-center w-9 h-9 rounded-full hover:bg-black/30 transition-colors"
                title="Keyboard shortcuts (?)"
                aria-label="Show keyboard shortcuts"
              >
                <Keyboard size={15} />
              </button>
              <button
                onClick={openConfig}
                className="text-white/85 hover:text-white inline-flex items-center justify-center w-11 h-11 rounded-full hover:bg-black/30 transition-colors"
                title="Edit configuration (B)"
                aria-label="Edit configuration"
              >
                <Settings size={20} />
              </button>
            </div>

            {onBreak ? (
              <p className="text-2xl font-bold mb-1 text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.6)]">
                Break
              </p>
            ) : (
              <p className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#070909]/65 px-3 py-0.5 text-white/75 font-bold text-xs mb-2">
                Level {blindLevel}
                {schedule && <span className="text-cyan-300/90">· Auto</span>}
              </p>
            )}
            <div className="flex flex-col items-center self-stretch px-3 pt-1.5 pb-2">
            <div className="flex items-end justify-center gap-4 mb-1">
              {/* UI-13: chips melt off the top as the level runs down. The
                  number stays: it's the exact time. */}
              <ChipStackTimer
                fillPct={fillPct}
                tone={onBreak ? "break" : expired ? "expired" : lowTime ? "low" : "ok"}
              />
              <div
                className={`text-5xl md:text-6xl font-bold drop-shadow-lg tabular-nums ${
                  expired ? "text-red-500 animate-pulse" : lowTime ? "text-yellow-300" : "text-white"
                }`}
              >
                {formatTime(timeLeft)}
              </div>
            </div>
            <p
              className={`text-lg font-bold tabular-nums ${
                onBreak ? "text-cyan-300/40" : "text-cyan-300 drop-shadow-[0_0_10px_rgba(232,201,143,0.45)]"
              }`}
            >
              {formatMoney(smallBlind)} / {formatMoney(bigBlind)}
            </p>
            <p className="text-xs font-bold text-white/75 mt-1.5 pt-1.5 border-t border-white/[0.08] flex items-center gap-1">
              <ArrowUp size={9} className="text-cyan-400/70" />
              Next: {nextLevelText(schedule, smallBlind, bigBlind, formatMoney)}
            </p>
            </div>

            <div className="flex gap-2 w-full mt-3">
              <button
                onClick={toggleTimer}
                className={`flex-1 min-h-11 py-2.5 rounded-full flex items-center justify-center gap-2 text-base font-bold transition-all active:translate-y-px ${
                  isRunning
                    ? "bg-[#070909] text-white border border-[#C9C4B8] hover:bg-[#1a1e22]"
                    : expired
                      ? "bg-[#7DFF62] text-[#070909] border border-[#7DFF62] hover:bg-[#95ff7e]"
                      : "bg-[#7DFF62] text-[#070909] border border-[#7DFF62] hover:bg-[#95ff7e]"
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
                {isRunning ? "Pause" : expired ? "Next level" : "Start"}
              </button>
              <button
                onClick={resetTimer}
                className="text-[15px] font-semibold min-h-11 px-4 flex items-center justify-center rounded-full bg-[#070909] border border-[#59636B] hover:bg-[#1a1e22] transition-colors"
                title="Reset (R)"
                aria-label="Reset timer"
              >
                Reset
              </button>
              <SoundControl alertsFor={gameId} className="w-11 h-11 flex items-center justify-center rounded-full bg-[#070909] border border-[#59636B] hover:bg-[#1a1e22] transition-colors" />
            </div>
          </div>
        </div>

        <div ref={auditRef} className="scroll-mt-20">
          <TableAudit players={players} sessionSeconds={sessionSeconds} />
        </div>

        <div ref={logRef} className="scroll-mt-20 min-h-0 flex flex-col md:flex-1 xl:min-h-48">
          <EventLog events={events} onSelect={(ev) => setFixingId(ev.id)} />
        </div>
        </div>

        {chips && Object.keys(chips.counts).length > 0 && (
          <ChipBalanceFlag
            players={players}
            onOpen={() => setHostTool({ kind: "chips", initialSet: chips.set })}
          />
        )}
        <ChipRequestsPanel
          // A fresh panel for each request opened from the count-up, so a
          // recount never starts with the last player's numbers in it.
          key={reviewRequestId ?? "list"}
          requests={chipRequests}
          onAnswered={answered}
          openId={reviewRequestId}
          onOpenIdDone={() => setReviewRequestId(null)}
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
          className="hidden xl:block w-full py-3 rounded-xl border-[#7DFF62] bg-[#7DFF62] text-[#070909] font-bold hover:bg-[#95ff7e] active:translate-y-px transition-all text-base shrink-0 disabled:opacity-50 disabled:pointer-events-none"
        >
          End game
        </button>
      </aside>

      {/* The players. A phone gets the table with everybody round it, a tablet or a computer gets the spreadsheet. */}
      <div className="order-1 flex flex-col md:hidden" style={rebuyAsks.length ? ({ "--live-rest": `${236 + 78 * Math.min(rebuyAsks.length, 2)}px` } as CSSProperties) : undefined}>
        <div className="flex min-h-11 items-center gap-2 pl-4 pr-2 pt-2">
          <h1 className={`whitespace-nowrap text-[19px] font-bold ${isTest ? "text-[#FF9F2E]" : ""}`}>{isTest ? "Test game" : "Tonight"}</h1>
          <LiveGameSaveIndicator status={syncStatus} onResolve={() => sync.reprompt()} />
          <span className="ml-auto flex items-center">
            <SoundControl alertsFor={gameId} side="bottom" className="flex h-11 w-11 items-center justify-center" />
            <button type="button" onClick={() => setShowTv(true)} aria-haspopup="dialog" className="flex min-h-11 items-center gap-1.5 px-2 text-[15px] font-semibold">
              <Brass name="tv" size={24} /> <span className="max-[359px]:sr-only">TV</span>
            </button>
          </span>
        </div>
        <BombPotBanner bombs={bombs} />
        <RebuyAsks asks={rebuyAsks} players={players} onGive={giveRebuy} />
        <PhoneTable
          players={players}
          rebuyPresets={rebuyPresets}
          handlers={playerRowHandlers}
          clock={{
            tone: onBreak ? "break" : expired ? "out" : lowTime ? "low" : "ok",
            leftPct: fillPct,
            time: formatTime(timeLeft),
            running: isRunning,
            blinds: `${formatMoney(smallBlind)} / ${formatMoney(bigBlind)}`,
            next: nextLevelText(schedule, smallBlind, bigBlind, formatMoney),
            level: `Level ${blindLevel}${schedule ? ", automatic" : ""}`,
            onOpen: () => openDetails("clock"),
          }}
          sessionSeconds={sessionSeconds}
          wants={Object.fromEntries(rebuyAsks.map((a) => [rebuyAskFor(players, a.playerName).name, a.claimedTotalPence / 100]))}
          sent={Object.fromEntries(chipRequests.filter((r) => r.kind === "final_count").map((r) => [r.playerName, r.id]))}
          onCheckCount={setReviewRequestId}
          onMoney={() => openDetails("money")}
        />
      </div>

      <section className="live-table hidden md:flex order-1 xl:order-2 md:flex-1 md:min-h-0 relative isolate bg-[#0c0e10] rounded-[20px] shadow-[0_0_0_1px_#59636b] overflow-hidden flex-col">
        <div className="px-4 py-2.5 border-b border-black/60 shadow-[0_1px_0_rgba(255,255,255,0.05)] flex items-center justify-between gap-2 shrink-0 bg-[linear-gradient(rgba(5,7,9,0.84),rgba(5,7,9,0.72))]">
          <h2 className="flex items-center gap-2 shrink-0 whitespace-nowrap text-sm sm:text-base md:text-lg font-bold text-white/80">
            <span aria-hidden className="relative flex w-2 h-2 shrink-0">
              <span className="absolute inset-0 rounded-full bg-[#7DFF62] animate-ping opacity-60" />
              <span className="relative w-2 h-2 rounded-full bg-[#7DFF62] shadow-[0_0_8px_rgba(57,255,20,0.9)]" />
            </span>
            Live table
          </h2>
          <div className="flex items-center gap-1.5 sm:gap-2 md:gap-1.5 min-w-0">
            <LiveGameSaveIndicator status={syncStatus} onResolve={() => sync.reprompt()} />
            <span className="inline-flex md:max-lg:hidden items-center gap-1.5 rounded-full border border-white/10 bg-black/40 px-2.5 py-0.5 text-xs font-bold tabular-nums text-white/60 whitespace-nowrap">
                            {players.length} <span className="hidden xl:inline">players</span>
            </span>
            <button
              onClick={() =>
                seating
                  ? setHostTool({ kind: "seats", animate: false })
                  : drawSeatsNow()
              }
              title={seating ? "Show the seat draw" : "Randomly draw seats and the first dealer"}
              className="hidden md:inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-black/40 hover:bg-white/10 border border-white/10 hover:border-white/25 text-white/70 hover:text-white font-bold text-sm active:translate-y-px transition-colors"
            >
              <Armchair size={12} /> <span className="sr-only min-[1160px]:not-sr-only xl:max-[1579px]:sr-only">Seats</span>
            </button>
            <button
              onClick={() =>
                setHostTool({ kind: "chips", initialSet: chips?.set ?? loadRememberedChipSet() })
              }
              title="Count chips to fill in cash-outs"
              className="hidden md:inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-black/40 hover:bg-white/10 border border-white/10 hover:border-white/25 text-white/70 hover:text-white font-bold text-sm active:translate-y-px transition-colors"
            >
              <Coins size={12} /> <span className="sr-only min-[1160px]:not-sr-only xl:max-[1579px]:sr-only">Chips</span>
            </button>
            <span className="hidden md:inline-flex">
              <TvCastButton gameId={gameId} />
            </span>
            <button
              onClick={() => setShowLook((open) => !open)}
              aria-expanded={showLook}
              title="Change the felt, the card backs or the special night"
              className="hidden md:inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-black/40 hover:bg-white/10 border border-white/10 hover:border-white/25 text-white/70 hover:text-white font-bold text-sm active:translate-y-px transition-colors"
            >
              <Palette size={12} /> <span className="sr-only min-[1160px]:not-sr-only xl:max-[1579px]:sr-only">Look</span>
            </button>
            <button
              onClick={() => setShowHandHelper(true)}
              title="See what you've got. Your cards never leave this phone"
              className="hidden md:inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-black/40 hover:bg-white/10 border border-white/10 hover:border-white/25 text-white/70 hover:text-white font-bold text-sm active:translate-y-px transition-colors"
            >
              <Spade size={12} /> <span className="sr-only min-[1160px]:not-sr-only xl:max-[1579px]:sr-only whitespace-nowrap">Hand helper</span>
            </button>
            <button
              onClick={() => setShowWhoWins(true)}
              title="Put in the cards people have turned over and see who has the best hand"
              className="hidden md:inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-black/40 hover:bg-white/10 border border-white/10 hover:border-white/25 text-white/70 hover:text-white font-bold text-sm active:translate-y-px transition-colors"
            >
              <Crown size={12} /> <span className="sr-only min-[1160px]:not-sr-only xl:max-[1579px]:sr-only whitespace-nowrap">Who wins?</span>
            </button>
            <button
              onClick={openAddPlayer}
              title="Add a player who arrived late"
              className="hidden md:inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-[#7DFF62]/10 hover:bg-[#7DFF62]/20 border border-[#7DFF62]/30 hover:border-[#7DFF62]/60 text-[#7DFF62] font-bold text-sm hover:shadow-[0_0_16px_rgba(57,255,20,0.3)] active:translate-y-px transition-[background-color,border-color,box-shadow]"
            >
              <UserPlus size={12} /> Add
            </button>
            <Link
              href="/how-it-works#omaha-rules"
              title="Settle an argument: how Omaha's rules actually work"
              className="hidden md:inline-flex items-center gap-1 px-2.5 min-h-8 rounded-lg bg-black/40 hover:bg-white/10 border border-white/10 hover:border-white/25 text-white/70 hover:text-white font-bold text-sm active:translate-y-px transition-colors"
            >
              <BookOpen size={12} /> <span className="sr-only min-[1160px]:not-sr-only xl:max-[1579px]:sr-only">Rules</span>
            </Link>
            <button type="button" onClick={() => setShowMore(true)} aria-haspopup="dialog" aria-label="More table tools" className="relative before:absolute before:-inset-2 inline-flex h-8 w-9 items-center justify-center rounded-lg border border-white/10 bg-black/40 text-white/80 hover:border-white/25 hover:text-white">
              <MoreHorizontal size={16} />
            </button>
          </div>
        </div>

        <BombPotBanner bombs={bombs} />
        <RebuyAsks asks={rebuyAsks} players={players} onGive={giveRebuy} />

        {/* Sticky-free compact blinds + time-left strip (E9): shown above the
            player list on phones and narrow tablets so the host sees the
            clock at a glance without opening the (now-collapsed) Timer card.
            Tapping it toggles `showTimerDetails`, which reveals the full
            Timer/Audit/Log block in the aside below. Desktop/tablet (xl:+)
            doesn't need this — that block is always visible there. */}
        <button
          type="button"
          onClick={() => (showTimerDetails ? setShowTimerDetails(false) : openDetails("clock"))}
          aria-expanded={showTimerDetails}
          aria-controls="live-timer-details"
          className={`xl:hidden relative overflow-hidden w-full px-3 py-2 min-h-11 flex items-center justify-between gap-2 border-b shrink-0 transition-colors ${
            showTimerDetails ? "ring-1 ring-inset ring-white/30 shadow-[inset_0_-2px_0_rgba(255,255,255,0.35)] " : ""
          }${
            expired
              ? "border-red-500/30 bg-[#26090d]/75"
              : lowTime
                ? "border-yellow-400/30 bg-[#221b06]/75"
                : "border-black/60 bg-[#070909]/60"
          }`}
        >
          {/* Time-left fuse: the same level-progress the timer card drains, as a hairline along the strip's bottom edge. */}
          <span
            aria-hidden
            className={`absolute left-0 bottom-0 h-[2px] transition-[width] duration-1000 ease-linear pointer-events-none ${
              expired
                ? "bg-red-500 shadow-[0_0_8px_rgba(255,111,97,0.8)]"
                : lowTime
                  ? "bg-yellow-300 shadow-[0_0_8px_rgba(232,201,143,0.8)]"
                  : "bg-[#7DFF62] shadow-[0_0_8px_rgba(57,255,20,0.8)]"
            }`}
            style={{ width: `${fillPct}%` }}
          />
          <span className="flex items-center gap-2 text-sm font-bold tabular-nums text-white/80 min-w-0 truncate">
            <Clock
              size={14}
              className={`shrink-0 ${expired ? "text-red-400" : lowTime ? "text-yellow-300" : "text-[#7DFF62]"}`}
            />
            <span className="text-cyan-300/90">
              {formatMoney(smallBlind)} / {formatMoney(bigBlind)}
            </span>{" "}
            <span
              className={`rounded-md bg-black/40 px-1 py-px ${
                expired ? "text-red-400" : lowTime ? "text-yellow-300" : "text-[#7DFF62]"
              }`}
            >
              {formatTime(timeLeft)}
            </span>
          </span>
          <span
            className={`flex items-center gap-1 text-xs font-bold shrink-0 transition-colors ${
              showTimerDetails ? "text-white" : "text-white/65"
            }`}
          >
            {/* The smallest phones need the room for the clock itself. */}
            <span className="max-[359px]:sr-only">{showTimerDetails ? "Hide" : "Show"} timer</span><span className="min-[360px]:hidden" aria-hidden="true">Timer</span><span className="hidden sm:inline">&nbsp;& log</span>
            <ChevronDown
              size={13}
              className={`transition-transform duration-300 ${showTimerDetails ? "rotate-180" : ""}`}
            />
          </span>
        </button>

        {/* Desktop table */}
        <div className="hidden md:block md:flex-1 md:min-h-0 overflow-x-auto md:overflow-auto">
          <table className="w-full min-w-[640px] border-collapse">
            <thead className="sticky top-0 z-20 bg-[#070909] shadow-[0_1px_0_rgba(255,255,255,0.05)]">
              <tr className="border-b border-black/70 text-xs font-bold whitespace-nowrap text-white/60">
                <th className="text-left px-3 2xl:px-4 py-2.5 sticky left-0 bg-[#07090b] z-30">
                  <div className="flex items-center gap-2">
                    <CircleDollarSign size={11} className="text-white/50" /> Player
                  </div>
                </th>
                <th className="text-right px-1 lg:px-1.5 py-2.5">Buy-in</th>
                <th className="text-center px-1 lg:px-1.5 py-2.5">Rebuy</th>
                <th className="text-right px-1 lg:px-1.5 py-2.5">
                  <span className="inline-flex items-center gap-1">
                    <Pizza size={11} className="text-pink-400/70" /> Food
                  </span>
                </th>
                <th className="text-right px-1 lg:px-1.5 py-2.5">
                  <span className="inline-flex items-center gap-1">
                    <ArrowRightSquare size={11} className="text-red-400/70" /> Cash-out
                  </span>
                </th>
                <th className="text-right px-1 lg:px-1.5 py-2.5">Profit</th>
                <th className="text-right px-1 lg:px-1.5 py-2.5 pr-3 2xl:pr-4">Action</th>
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
          results={players.map((p) => ({ name: p.name, net: (p.cashOut ?? 0) - p.buyIn }))}
          onConfirm={() => {
            setShowEndGameConfirm(false);
            finalizeGame();
          }}
          onTest={onTest}
          onClose={() => setShowEndGameConfirm(false)}
        />
      )}

      {/* End Game with somebody missing, or totals that don't match. */}
      <AnimatePresence>
        {showCountUp && (
          <CountUpSheet
            players={players}
            handlers={playerRowHandlers}
            sentCounts={chipRequests.filter((r) => r.kind === "final_count")}
            onReview={setReviewRequestId}
            onSplit={() => setShowChipMismatchSheet(true)}
            onDone={calculateResults}
            onTest={onTest}
            onClose={() => setShowCountUp(false)}
          />
        )}
      </AnimatePresence>

      {/* B6: the last-resort even split, shown over the count-up. Confirming
          it applies the cash-outs and goes straight to End Game confirm;
          cancelling goes back to the count-up. */}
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
              setShowCountUp(false);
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
          guest={addGuest}
          guestsAvailable={guestsAvailable || addGuest}
          onGuest={(v) => {
            setAddGuest(v);
            // A name picked as a regular must not carry over as a guest's name.
            setAddName("");
          }}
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

      <AnimatePresence>
        {showLook && (
          <TableLookSheet
            look={look}
            names={players.map((p) => p.name)}
            onPick={pickLook}
            onDeal={(clearTo) => {
              const playing = players.filter((p) => p.cashOut === null);
              setDeal((last) => ({
                names: (playing.length > 0 ? playing : players).map((p) => p.name),
                clearTo,
                round: (last?.round ?? 0) + 1,
              }));
            }}
            onClose={() => setShowLook(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showHandHelper && (
          <HandHelperSheet
            draft={handHelperDraft}
            onDraftChange={setHandHelperDraft}
            playersIn={players.filter((p) => p.cashOut === null).length}
            onClose={() => setShowHandHelper(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showWhoWins && (
          <WhoWinsSheet
            draft={showdown}
            onDraftChange={setShowdown}
            // Whoever just lost may already be marked bust, so they're still here, last.
            players={[...players].sort((a, b) => Number(a.cashOut !== null) - Number(b.cashOut !== null))}
            helper={handHelperDraft}
            best={nightHand?.hand ?? null}
            onSaveBest={saveNightHand}
            onUndoBest={() => nightHand && applyCorrection(nightHand.id, "unhand")}
            onClose={() => setShowWhoWins(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showSidePots && (
          <SidePotsSheet
            draft={sidePots}
            onDraftChange={setSidePots}
            // Whoever just lost may already be marked bust. Anyone who's cashed out has gone.
            players={[...players]
              .filter((p) => !p.cashOut)
              .sort((a, b) => Number(a.cashOut !== null) - Number(b.cashOut !== null))}
            smallestChipPence={Math.min(
              ...(chips?.set ?? loadRememberedChipSet()).map((d) => d.pence).filter((n) => n > 0),
              smallBlind > 0 ? Math.round(smallBlind * 100) : 100,
            )}
            onClose={() => setShowSidePots(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showHandOut && (
          <ChipsToHandOutSheet
            chipSet={chips?.set ?? loadRememberedChipSet()}
            onChipSetChange={(set) => {
              rememberChipSet(set);
              const next = repriceCounts(chips ?? { set, counts: {} }, set);
              applyChipCounts(next.state, next.cashOuts);
            }}
            amounts={[rebuyPresets[1], rebuyPresets[0], rebuyPresets[2]]}
            players={players.length}
            blinds={nextBlinds(schedule, smallBlind, bigBlind)}
            onClose={() => setShowHandOut(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {openTool === "shot-clock" && <ShotClockSheet key="shot-clock" onClose={closeTool} />}
        {openTool === "scan" && <ScanCodeSheet key="scan" gameId={gameId} onClose={closeTool} />}
        {openTool === "bomb-pots" && <BombPotSheet key="bomb-pots" bombs={bombs} onClose={closeTool} />}
        {openTool === "swap" && (
          <SwapChipsSheet
            key="swap"
            players={players.filter((p) => p.cashOut === null)}
            set={chips?.set ?? loadRememberedChipSet()}
            onSwap={(name, giving, receiving) => {
              applyChipRequestExchange(name, giving, receiving);
              toast.success(`Chips swapped for ${name}. They're worth the same as before.`);
              closeTool();
            }}
            onClose={closeTool}
          />
        )}
        {openTool === "food" && (
          <FoodSplitSheet
            key="food"
            players={players}
            onSplit={(food, message) => {
              for (const name of Object.keys(food)) clearDraft(name, "foodSpend");
              setPlayers((prev) => prev.map((p) => (p.name in food ? { ...p, foodSpend: food[p.name] } : p)));
              toast.success(message);
              closeTool();
            }}
            onClose={closeTool}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showMore && <MoreMenu key="more" expired={expired} isTest={isTest} onNextLevel={advanceToNextLevel} onPick={openFromMenu} onClose={() => setShowMore(false)} />}
      </AnimatePresence>

      <UndoBanner banner={undoBanner} onDismiss={dismissUndo} />

      {/* Below xl (the tab bar is already hidden on this route): one sticky
          footer holding both new rows — In/Out totals + End Game (E9), and
          on phones only the existing timer quick-controls underneath it.
          They share this single sticky container instead of each owning
          their own `position: sticky`, which would otherwise have both
          fighting to sit at the viewport's bottom edge at once. */}
      {/* Footer look: the table's front rail — a dark band with a felt-green
          seam along its top edge, and the In/Out totals sat in it like the
          bank's chip tray. `order-3` keeps it after the roster (order-1) and
          the aside (order-2) in this flex column — without it, it sorted to
          the very top of the page and never actually stuck to the bottom. */}
      <div className="md:hidden order-3 sticky bottom-0 z-40">
        <ActionBar
          actions={[
            { id: "clock", icon: isRunning ? "break" : expired ? "nextblinds" : "resume", label: isRunning ? "Pause" : expired ? "Next level" : "Start", onClick: toggleTimer },
            { id: "add", icon: "late", label: "Late player", onClick: openAddPlayer, opens: true },
            { id: "food", icon: "food", label: "Split food", onClick: () => openFromMenu("food"), opens: true },
            { id: "end", icon: "end", label: "End game", onClick: calculateResults, disabled: finalizing, opens: true },
            { id: "more", icon: "more", label: "More", onClick: () => setShowMore(true), opens: true },
          ]}
        >
          <div className="px-2">
            <UndoStrip banner={undoBanner} onDismiss={dismissUndo}>
              <p className="text-[15px] font-semibold tabular-nums text-[#C9C4B8]">
                In <b className="text-white">{formatMoney(totalBuyIns)}</b>, out <b className="text-white">{formatMoney(totalCashOuts)}</b>
              </p>
            </UndoStrip>
          </div>
        </ActionBar>
      </div>
      <div className="hidden md:block xl:hidden order-3 sticky bottom-0 z-40 md:-mx-6 -mb-3 mt-1 bg-[#090b0d] pb-[env(safe-area-inset-bottom)]">
        <div className="flex items-center gap-2.5 px-3 py-2">
          <UndoStrip banner={undoBanner} onDismiss={dismissUndo}>
            <span className="flex items-center gap-2 tabular-nums">
              <span className="min-w-0 flex flex-col leading-none rounded-lg border border-white/[0.06] bg-[#15171A] px-2.5 py-1.5">
                <span className="text-xs font-bold text-white/60 mb-0.5">In</span>
                <span className="text-sm font-bold text-[#7DFF62] truncate">{formatMoney(totalBuyIns)}</span>
              </span>
              <span className="min-w-0 flex flex-col leading-none rounded-lg border border-white/[0.06] bg-[#15171A] px-2.5 py-1.5">
                <span className="text-xs font-bold text-white/60 mb-0.5">Out</span>
                <span className="text-sm font-bold text-white/90 truncate">{formatMoney(totalCashOuts)}</span>
              </span>
            </span>
          </UndoStrip>
          <button
            type="button"
            onClick={calculateResults}
            disabled={finalizing}
            className="shrink-0 px-4 min-h-11 rounded-full bg-[#7DFF62] text-[#070909] font-bold text-sm hover:bg-[#95ff7e] active:translate-y-px transition-all disabled:opacity-50 disabled:pointer-events-none"
          >
            End game
          </button>
        </div>
      </div>
      {/* Room to scroll the last of the table out from under the look picker. */}
      {showLook && <div aria-hidden className="order-4 h-[22rem] shrink-0 md:hidden" />}
    </main>
  );
}
