"use client";

// The host's table on a points night: the clock, who's still in, and a count
// of the chips at the end. No pounds anywhere. It saves and syncs like a money
// game, through the same LiveGameSyncController, but a finished night goes to
// its own table (src/lib/points-nights-db.ts).

import { venueHere } from "@/lib/groups/settings";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "@/lib/groups/nav";
import { useSearchParams } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { ChevronsUp, Hourglass, Pause, Play, QrCode, UserPlus } from "@/components/icons";
import { toast } from "sonner";
import LiveGameSaveIndicator from "@/components/LiveGameSaveIndicator";
import PlayerAvatar from "@/components/PlayerAvatar";
import PointsPlacings from "@/components/PointsPlacings";
import SoundControl from "@/components/SoundControl";
import TestGameBanner from "@/components/TestGameBanner";
import { playedAtFromEvents } from "@/lib/games-db";
import { clearLiveGameId, clearLiveGameState, saveLiveGameState, type LiveGameSnapshot } from "@/lib/live-game-store";
import type { LiveGameSyncController } from "@/lib/live-games-db";
import { clearOfflineResumeGameId } from "@/lib/offline-resume";
import {
  anotherStack,
  chipCount,
  chipsInPlay,
  finishPoints,
  isOut,
  likelyFinish,
  placings,
  putBack,
  putOut,
  stacksOf,
  stillPlaying,
  takeStackBack,
  withoutPlayer,
  type PointsState,
} from "@/lib/points-night";
import { isPointsNightSaved, savePointsNight } from "@/lib/points-nights-db";
import { playSound, preloadGameSounds } from "@/lib/sound-pack";
import { supabase } from "@/lib/supabase";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { markTestGameEnded, TEST_GAME_PARAM } from "@/lib/test-games";
import type { TableLook } from "@/lib/table-looks";
import { useWearLook } from "@/lib/use-festive";
import { useBackOnline } from "@/lib/use-back-online";
import { useWakeLock } from "@/lib/use-wake-lock";
import { PointsAddSheet, PointsCountSheet, PointsPlayerSheet } from "./PointsSheets";
import ScanCodeSheet from "./ScanCodeSheet";
import ShotClockSheet from "./ShotClockSheet";
import { calculateSessionDuration, type GameEvent, type KnownPlayer, type PlayerState } from "./types";
import { useBlindScheduleTimer } from "./useBlindScheduleTimer";
import { clockTime } from "@/lib/format";

/** Always purple, so it's never mistaken for a money table. */
const LOOK: TableLook = { felt: "purple", back: "neon" };

type Seat = Pick<PlayerState, "name" | "avatar_url" | "guest">;
type Sheet = { player: string } | "add" | "count" | "shot-clock" | "scan" | null;

const QUIET =
  "inline-flex min-h-[3.3rem] items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-3 text-base font-bold text-white transition-colors hover:border-white/35 disabled:opacity-50";
const MAIN =
  "inline-flex min-h-[3.3rem] items-center justify-center gap-2 rounded-2xl bg-[#7DFF62] px-3 text-base font-black text-black shadow-[0_0_24px_rgba(57,255,20,0.3)] transition-transform active:scale-[0.98] disabled:opacity-60";

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return Promise.race([work, new Promise<T>((_, no) => setTimeout(() => no(new Error("timed out")), ms))]);
}

export default function PointsBoard({
  gameId,
  setup,
  restored,
  sync,
}: {
  gameId: string;
  setup: PointsState;
  restored: LiveGameSnapshot | null;
  sync: LiveGameSyncController;
}) {
  const searchParams = useSearchParams();
  const syncStatus = useSyncExternalStore(sync.subscribe, sync.getStatus, sync.getStatus);
  useWakeLock();
  useWearLook(LOOK);

  const venue = searchParams.get("venue") || restored?.meta?.venue || venueHere();
  const isTest = restored ? restored.meta?.test === true : searchParams.get(TEST_GAME_PARAM) === "1";
  const [points, setPoints] = useState(setup);
  const [seats, setSeats] = useState<Seat[]>(() =>
    restored
      ? restored.players.map(({ name, avatar_url, guest }) => ({ name, avatar_url, guest }))
      : [...new Set(searchParams.getAll("players"))].map((name) => ({ name })),
  );
  const names = useMemo(() => seats.map((s) => s.name), [seats]);
  const [known, setKnown] = useState<KnownPlayer[]>([]);

  const [events, setEvents] = useState<GameEvent[]>(() =>
    restored
      ? restored.events.map((e) => ({ ...e, ts: new Date(e.ts) }))
      : [{ id: 0, type: "start", label: "Points night started", ts: new Date() }],
  );
  const nextEventId = useRef(restored ? Math.max(0, ...restored.events.map((e) => e.id)) + 1 : 1);
  const addEvent = (ev: Omit<GameEvent, "id" | "ts">, ts: Date = new Date()): number => {
    const id = nextEventId.current++;
    setEvents((prev) => [{ ...ev, id, ts }, ...prev]);
    return id;
  };

  const clock = useBlindScheduleTimer({
    restored,
    scheduleParam: null,
    sbQuery: searchParams.get("sb") || "10",
    bbQuery: searchParams.get("bb") || "20",
    initialMinutes: parseInt(searchParams.get("timer") || "20", 10) || 20,
    addEvent,
    showUndoBanner: () => {},
    blindWords: chipCount,
  });
  const { endsAt, remainingMs, maxTime, timeLeft, blindLevel, smallBlind, bigBlind, isRunning, fillPct, lowTime } = clock;

  const [sheet, setSheet] = useState<Sheet>(null);
  /** The chips counted at the end, once they add up. */
  const [counted, setCounted] = useState<Record<string, number> | null>(null);
  const [saveState, setSaveState] = useState<"not-yet" | "saving" | "saved" | "failed" | "already-saved">("not-yet");
  const saving = useRef(false);
  /** When saving was first tried: one that gets through tomorrow mustn't make the night longer. */
  const endedAt = useRef<number | null>(null);
  const saved = saveState === "saved";
  const left = stillPlaying(points, names);
  const total = chipsInPlay(points, names);
  const doneBy = endsAt !== null && left.length > 1 ? likelyFinish(total, bigBlind, endsAt, maxTime) : null;

  useEffect(() => {
    preloadGameSounds();
    let gone = false;
    void supabase
      .from("players")
      .select("name, avatar_url")
      .then(({ data }) => {
        if (gone || !data) return;
        const faces = data.filter((d): d is { name: string; avatar_url: string | null } => typeof d.name === "string");
        setKnown(faces.map((d) => ({ name: d.name, avatar_url: d.avatar_url ?? undefined })));
        setSeats((prev) => prev.map((s) => ({ ...s, avatar_url: faces.find((d) => d.name === s.name)?.avatar_url ?? s.avatar_url })));
      });
    return () => {
      gone = true;
    };
  }, []);

  // Save every change: to this phone at once, and to the copy other phones read.
  const lastContent = useRef<{ key: string; updatedAt: number } | null>(null);
  const lastSnapshot = useRef<LiveGameSnapshot | null>(null);
  useEffect(() => {
    if (saved || names.length === 0) return;
    const written = events.map((e) => ({ ...e, ts: e.ts.toISOString() }));
    const blinds = { smallBlind, bigBlind, blindLevel };
    const key = JSON.stringify([seats.map((s) => [s.name, s.guest ?? false]), points, written, blinds, maxTime, endsAt, endsAt === null ? remainingMs : null]);
    const prev = lastContent.current;
    const changed = !prev || prev.key !== key;
    const updatedAt = !prev ? (restored?.updatedAt ?? Date.now()) : changed ? Math.max(Date.now(), prev.updatedAt + 1) : prev.updatedAt;
    lastContent.current = { key, updatedAt };
    const snapshot: LiveGameSnapshot = {
      v: 3,
      updatedAt,
      meta: { venue, ...(isTest ? { test: true } : {}) },
      // Nobody's money: a screen that adds these up gets nothing.
      players: seats.map((s) => ({ ...s, buyIn: 0, foodSpend: 0, cashOut: isOut(points, s.name) ? 0 : null })),
      events: written,
      timer: { maxTime, timeLeft, isRunning: endsAt !== null, endsAt, remainingMs: endsAt === null ? remainingMs : Math.max(0, timeLeft * 1000) },
      blinds,
      points,
      look: LOOK,
    };
    lastSnapshot.current = snapshot;
    if (changed) saveLiveGameState(gameId, snapshot);
    sync.update(snapshot);
    // `timeLeft` moves every second while running, but `endsAt` already pins the clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, seats, points, events, maxTime, smallBlind, bigBlind, blindLevel, endsAt, remainingMs, venue, isTest, restored, sync, saved]);

  useEffect(() => {
    if (saved) return;
    const flush = () => {
      if (lastSnapshot.current) sync.flushOnExit(lastSnapshot.current);
    };
    const onVisibility = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, [saved, sync]);

  const goOut = (player: string) => {
    const next = putOut(points, player);
    setPoints(next);
    setSheet(null);
    addEvent({ type: "bust", player, label: `${player} is out` });
    if (stillPlaying(next, names).length === 1 && isRunning) clock.toggleTimer();
    playSound("bust");
  };
  const notOut = (player: string) => {
    setPoints(putBack(points, player));
    setSheet(null);
    // Take the line out too, so the log doesn't tell a mistake.
    setEvents((prev) => {
      const i = prev.findIndex((e) => e.type === "bust" && e.player === player);
      return prev.filter((_, n) => n !== i);
    });
    playSound("undo");
  };
  const moreChips = (player: string) => {
    setPoints(anotherStack(points, player));
    setSheet(null);
    addEvent({ type: "rebuy", player, label: `${player} took another ${chipCount(points.chips)} chips` });
    playSound("rebuy");
  };
  const stackBack = (player: string) => {
    setPoints(takeStackBack(points, player));
    setSheet(null);
    setEvents((prev) => {
      const i = prev.findIndex((e) => e.type === "rebuy" && e.player === player);
      return prev.filter((_, n) => n !== i);
    });
    playSound("undo");
  };
  const removePlayer = (player: string) => {
    setSeats((prev) => prev.filter((s) => s.name !== player));
    setPoints(withoutPlayer(points, player));
    setSheet(null);
    setEvents((prev) => prev.filter((e) => e.player !== player));
    playSound("undo");
    toast(`${player} is off the table. Add them again if that was a slip.`);
  };
  const addPlayer = (typed: string, guest: boolean) => {
    if (names.some((n) => n.toLowerCase() === typed.toLowerCase())) {
      toast.error(`${typed} is already playing.`);
      return;
    }
    const face = known.find((k) => k.name.toLowerCase() === typed.toLowerCase());
    const name = face?.name ?? typed;
    setSeats((prev) => [...prev, { name, avatar_url: face?.avatar_url, ...(guest && !face ? { guest: true } : {}) }]);
    setPoints((p) => ({ ...p, seats: { ...p.seats, [name]: { stacks: 1 } } }));
    setSheet(null);
    addEvent({ type: "join", player: name, label: `${name} joined` });
    playSound("join");
  };

  const endNight = () => {
    if (isRunning) clock.toggleTimer();
    // The last one standing has every chip: nothing to count.
    if (left.length === 1) finish({ [left[0]]: total });
    else setSheet("count");
  };
  const finish = (chips: Record<string, number>) => {
    setSheet(null);
    setCounted(chips);
    playSound("finalize");
  };

  const save = () => {
    if (!counted || saving.current) return;
    if (isTest) {
      // Kept for /admin/test-games, and never saved as a night.
      if (lastSnapshot.current) sync.update(markTestGameEnded(lastSnapshot.current));
      setSaveState("saved");
      void sync
        .pauseAndFlush()
        .catch(() => {})
        .then(() => {
          clearLiveGameId();
          clearOfflineResumeGameId();
        });
      return;
    }
    saving.current = true;
    endedAt.current ??= Date.now();
    const minutes = Math.min(2880, calculateSessionDuration(events, endedAt.current));
    setSaveState("saving");
    const client = createSupabaseBrowserClient();
    void (async () => {
      try {
        // The same order as a money game: settle the cloud copy, check it isn't
        // already saved from another phone, then save.
        const ready = await withTimeout(sync.prepareFinalize(), 20_000);
        if (ready === "conflict") {
          endedAt.current = null;
          setSaveState("not-yet");
          toast.error("Not saved yet. Choose what to keep, then save again.", { duration: 10000 });
          return;
        }
        if (ready === "unreachable") throw new Error("couldn't reach the cloud copy");
        const already = await isPointsNightSaved(client, gameId);
        if (already === null) throw new Error("couldn't check whether it's already saved");
        if (already) {
          setSaveState("already-saved");
          return;
        }
        await withTimeout(
          savePointsNight(client, {
            id: gameId,
            playedAt: playedAtFromEvents(events).toISOString(),
            minutes,
            location: venue.slice(0, 200),
            startingChips: points.chips,
            players: finishPoints(points, seats, counted),
          }),
          30_000,
        );
        clearLiveGameId();
        clearOfflineResumeGameId();
        clearLiveGameState(gameId);
        setSaveState("saved");
        toast.success("Night saved.");
        void sync.discardRemote();
      } catch (err) {
        sync.resume();
        setSaveState("failed");
        console.error("[points night] failed to save:", err);
      } finally {
        saving.current = false;
      }
    })();
  };

  useBackOnline(saveState === "failed", save);

  if (counted) {
    const rows = placings(finishPoints(points, seats, counted), points.chips);
    const top = rows.filter((r) => r.place === 1).map((r) => r.name);
    const night = `/games/points/${encodeURIComponent(gameId)}`;
    return (
      <main className="flex-1 overflow-y-auto bg-[radial-gradient(ellipse_at_50%_0,rgba(167,139,250,0.2),transparent_55%)] px-4 py-5 text-white">
        <div className="mx-auto w-full max-w-lg">
          {isTest && <TestGameBanner ended={saved} />}
          <p className="text-sm font-bold text-[#c4b5fd]">Points night</p>
          <h1 className="mb-4 mt-1 text-balance text-3xl font-black leading-tight tracking-tight">
            {top.length === 1 ? `${top[0]} wins the night` : `${top.slice(0, -1).join(", ")} and ${top.at(-1)} share it`}
          </h1>
          <PointsPlacings rows={rows} faces={Object.fromEntries(seats.map((s) => [s.name, s.avatar_url]))} />
          <div className="mt-5 grid gap-2.5" aria-live="polite">
            {saveState === "failed" && <p className="text-center font-bold text-red-300">That didn&apos;t save. Your night is safe on this phone, and it&apos;ll try again when your signal&apos;s back.</p>}
            {saveState === "already-saved" && <p className="text-center font-bold text-[#ddd6fe]">This night was already saved on another phone.</p>}
            {saved || saveState === "already-saved" ? (
              <>
                {!isTest && (
                  <Link href={night} className={MAIN}>
                    See the night
                  </Link>
                )}
                <Link href="/" className={QUIET}>
                  Done
                </Link>
              </>
            ) : (
              <>
                <button type="button" onClick={save} disabled={saveState === "saving"} className={MAIN}>
                  {saveState === "saving" ? "Saving…" : saveState === "failed" ? "Try again" : isTest ? "End the test" : "Save the night"}
                </button>
                <button type="button" onClick={() => {
                    endedAt.current = null;
                    setCounted(null);
                  }} disabled={saveState === "saving"} className={QUIET}>
                  Back to the table
                </button>
              </>
            )}
          </div>
        </div>
      </main>
    );
  }

  const chosen = sheet && typeof sheet === "object" ? sheet.player : null;
  return (
    <main className="relative flex flex-1 flex-col bg-[radial-gradient(ellipse_at_50%_0,rgba(167,139,250,0.2),transparent_60%)] text-white md:min-h-0 md:overflow-y-auto">
      <div className="mx-auto w-full max-w-2xl flex-1 px-3 pt-2">
        <div className="flex items-center justify-between gap-2">
          <LiveGameSaveIndicator status={syncStatus} onResolve={() => sync.reprompt()} />
          <SoundControl alertsFor={gameId} side="bottom" className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-black/60" />
        </div>
        {isTest && <TestGameBanner />}

        <section aria-label="Blinds" className="relative mt-2 overflow-hidden rounded-3xl border border-[#a78bfa]/40 bg-[linear-gradient(160deg,rgba(167,139,250,0.2),rgba(7,9,9,0.9)_65%)] px-4 py-4 text-center shadow-[0_0_32px_rgba(167,139,250,0.14)]">
          <p className="text-sm font-bold text-[#ddd6fe]">Level {blindLevel}</p>
          <p className={`text-[4.6rem] font-black leading-none tracking-tighter tabular-nums ${lowTime ? "text-red-300" : ""}`}>{clock.formatTime(timeLeft)}</p>
          <p className="mt-1.5 text-2xl font-black tabular-nums">
            {chipCount(smallBlind)} / {chipCount(bigBlind)}
          </p>
          <p className="text-sm font-semibold text-white/75 tabular-nums">
            Next: {chipCount(smallBlind * 2)} / {chipCount(bigBlind * 2)}
          </p>
          <div aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-white/10">
            <div className="h-full origin-left bg-[#a78bfa]" style={{ transform: `scaleX(${fillPct / 100})` }} />
          </div>
        </section>

        <dl className="mt-3 grid grid-cols-3 gap-2 text-center tabular-nums">
          {[
            [`${left.length} of ${names.length}`, "still in"],
            [chipCount(total / Math.max(1, left.length)), "average stack"],
            [chipCount(total), "on the table"],
          ].map(([big, small]) => (
            <div key={small} className="flex flex-col-reverse rounded-2xl border border-white/10 bg-white/5 px-1 py-2">
              <dt className="text-sm text-white/70">{small}</dt>
              <dd className="text-lg font-black leading-tight">{big}</dd>
            </div>
          ))}
        </dl>
        {doneBy && (
          <p className="mt-2.5 text-center text-sm font-semibold text-white/70 tabular-nums">
            Should be done around {clockTime(doneBy)}
          </p>
        )}

        <ul className="mt-3 grid gap-2 md:grid-cols-2">
          {[...seats]
            .sort((a, b) => (points.seats[b.name]?.out ?? Infinity) - (points.seats[a.name]?.out ?? Infinity) || 0)
            .map((s) => {
              const out = isOut(points, s.name);
              const stacks = stacksOf(points, s.name);
              return (
                <li key={s.name}>
                  <button
                    type="button"
                    onClick={() => setSheet({ player: s.name })}
                    className={`flex min-h-[3.75rem] w-full items-center gap-3 rounded-2xl border px-3 py-2 text-left transition-colors ${
                      out ? "border-white/5 bg-black/25" : "border-white/10 bg-white/5 hover:border-[#a78bfa]/60 active:bg-[#a78bfa]/10"
                    }`}
                  >
                    <span className={out ? "opacity-50 grayscale" : ""}>
                      <PlayerAvatar name={s.name} avatarUrl={s.avatar_url} size={40} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <b className={`block truncate text-base font-bold leading-tight ${out ? "text-white/65" : ""}`}>{s.name}</b>
                      <span className="block text-sm text-white/65">
                        {[s.guest ? "Guest" : "", stacks > 1 ? `${stacks} stacks` : ""].filter(Boolean).join(", ") || `${chipCount(points.chips)} to start`}
                      </span>
                    </span>
                    <span className={`shrink-0 text-sm font-bold ${out ? "text-red-300" : "text-[#c4b5fd]"}`}>{out ? "Out" : "Change"}</span>
                  </button>
                </li>
              );
            })}
        </ul>

        <div className="mb-4 mt-3 grid grid-cols-3 gap-2">
          {[
            { id: "add", label: "Add player", icon: UserPlus },
            { id: "shot-clock", label: "Shot clock", icon: Hourglass },
            { id: "scan", label: "Code to scan", icon: QrCode },
          ].map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => setSheet(id as Sheet)} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border border-white/10 bg-white/5 text-sm font-bold hover:border-white/30">
              <Icon size={20} className="text-[#c4b5fd]" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="sticky bottom-0 z-20 border-t border-white/10 bg-[#070909] px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2.5">
        <div className="mx-auto grid max-w-2xl grid-cols-[1fr_auto_1fr] gap-2">
          <button type="button" onClick={clock.toggleTimer} className={QUIET}>
            {isRunning ? <Pause size={19} aria-hidden /> : <Play size={19} aria-hidden />}
            {isRunning ? "Pause" : timeLeft === maxTime ? "Start" : timeLeft === 0 ? "Next level" : "Carry on"}
          </button>
          <button type="button" onClick={clock.advanceToNextLevel} aria-label="Next level" className={`${QUIET} w-[3.3rem]`}>
            <ChevronsUp size={22} aria-hidden />
          </button>
          <button type="button" onClick={endNight} className={MAIN}>
            End night
          </button>
        </div>
      </div>

      <AnimatePresence>
        {chosen && (
          <PointsPlayerSheet
            key="player"
            name={chosen}
            out={isOut(points, chosen)}
            stack={points.chips}
            onOut={left.length > 1 ? () => goOut(chosen) : null}
            onStack={() => moreChips(chosen)}
            onNotOut={() => notOut(chosen)}
            onStackBack={stacksOf(points, chosen) > 1 ? () => stackBack(chosen) : null}
            onRemove={names.length > 2 && left.some((n) => n !== chosen) ? () => removePlayer(chosen) : null}
            onClose={() => setSheet(null)}
          />
        )}
        {sheet === "add" && <PointsAddSheet key="add" known={known.filter((k) => !names.includes(k.name))} stack={points.chips} onAdd={addPlayer} onClose={() => setSheet(null)} />}
        {sheet === "count" && <PointsCountSheet key="count" players={seats.filter((s) => left.includes(s.name))} total={total} onDone={finish} onClose={() => setSheet(null)} />}
        {sheet === "shot-clock" && <ShotClockSheet key="shot" onClose={() => setSheet(null)} />}
        {sheet === "scan" && <ScanCodeSheet key="scan" gameId={gameId} onClose={() => setSheet(null)} />}
      </AnimatePresence>
    </main>
  );
}
