"use client";

// The host's table on a tournament night. The knock-outs are the only thing
// anyone enters: places, prizes, bounties and everybody's money follow from
// them (src/lib/tournament.ts). It saves and syncs exactly like a cash game,
// through the same LiveGameSyncController and the same `save_game`.

import { venueHere } from "@/lib/groups/settings";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "@/lib/groups/nav";
import { useSearchParams } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { Ellipsis } from "@/components/icons";
import { toast } from "sonner";
import LiveGameSaveIndicator from "@/components/LiveGameSaveIndicator";
import PlayerAvatar from "@/components/PlayerAvatar";
import ShareResultsButton from "@/components/ShareResultsButton";
import SoundControl from "@/components/SoundControl";
import TestGameBanner from "@/components/TestGameBanner";
import { gamePaymentsPath } from "@/lib/game-share";
import { clearGameStoreCache } from "@/lib/game-store";
import { isGameSaved, playedAtFromEvents, saveFinalizedGame } from "@/lib/games-db";
import { clearLiveGameId, clearLiveGameState, saveLiveGameState, type LiveGameSnapshot } from "@/lib/live-game-store";
import type { LiveGameSyncController } from "@/lib/live-games-db";
import { clearOfflineResumeGameId } from "@/lib/offline-resume";
import { notifyPersonalBests } from "@/lib/personal-best-client";
import { posterVersion } from "@/lib/poster-version";
import { playSound, preloadGameSounds } from "@/lib/sound-pack";
import { supabase } from "@/lib/supabase";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { markTestGameEnded, TEST_GAME_PARAM } from "@/lib/test-games";
import {
  anteAt,
  averageStack,
  canBuyBackIn,
  canTopUp,
  hasToppedUp,
  switchTopUp,
  chipWords,
  cupMoney,
  entriesOf,
  entryPence,
  finishedPlaces,
  knockOut,
  knockOutsBy,
  levelNumber,
  moneyOf,
  ordinal,
  prizePool,
  prizesFor,
  stillIn,
  tournamentResults,
  toSavedTournament,
  undoLastKnockOut,
  type TournamentState,
} from "@/lib/tournament";
import { useBackOnline } from "@/lib/use-back-online";
import { useWakeLock } from "@/lib/use-wake-lock";
import { GOLD, KnockOutSheet, QUIET, TopUpSheet, TournamentMoreSheet } from "./TournamentSheets";
import TournamentWinner from "./TournamentWinner";
import { calculateSessionDuration, type GameEvent, type KnownPlayer, type PlayerState } from "./types";
import { useBlindScheduleTimer } from "./useBlindScheduleTimer";

type Seat = Pick<PlayerState, "name" | "avatar_url" | "guest">;
type SaveState = "not-yet" | "saving" | "saved" | "failed" | "already-saved";

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return Promise.race([work, new Promise<T>((_, no) => setTimeout(() => no(new Error("timed out")), ms))]);
}

export default function TournamentBoard({
  gameId,
  setup,
  restored,
  sync,
}: {
  gameId: string;
  setup: TournamentState;
  restored: LiveGameSnapshot | null;
  sync: LiveGameSyncController;
}) {
  const searchParams = useSearchParams();
  const syncStatus = useSyncExternalStore(sync.subscribe, sync.getStatus, sync.getStatus);
  useWakeLock();

  const venue = searchParams.get("venue") || restored?.meta?.venue || venueHere();
  const isTest = restored ? restored.meta?.test === true : searchParams.get(TEST_GAME_PARAM) === "1";
  const [cup, setCup] = useState(setup);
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
      : [{ id: 0, type: "start", label: "Tournament started", ts: new Date() }],
  );
  const nextEventId = useRef(restored ? Math.max(0, ...restored.events.map((e) => e.id)) + 1 : 1);
  const addEvent = (ev: Omit<GameEvent, "id" | "ts">, ts: Date = new Date()): number => {
    const id = nextEventId.current++;
    setEvents((prev) => [{ ...ev, id, ts }, ...prev]);
    return id;
  };

  const clock = useBlindScheduleTimer({
    restored,
    scheduleParam: searchParams.get("schedule"),
    sbQuery: searchParams.get("sb") || "25",
    bbQuery: searchParams.get("bb") || "50",
    initialMinutes: parseInt(searchParams.get("timer") || "15", 10) || 15,
    addEvent,
    showUndoBanner: () => {},
    blindWords: chipWords,
  });
  const { schedule, endsAt, remainingMs, maxTime, timeLeft, blindLevel, smallBlind, bigBlind, isRunning, onBreak } = clock;
  const levels = useMemo(() => schedule?.levels ?? [], [schedule]);
  const index = schedule?.index ?? 0;
  const level = levelNumber(levels, index);
  const nextUp = levels.slice(index + 1).find((l) => !l.isBreak);
  const buyBackOpen = canBuyBackIn(cup, levels, index);
  const topUpOpen = canTopUp(cup, levels, index);
  const ante = anteAt(cup, levels, index, bigBlind);

  const players = useMemo<PlayerState[]>(() => {
    const money = moneyOf(cup, names);
    return seats.map((s) => ({ ...s, foodSpend: 0, buyIn: money.get(s.name)!.buyIn, cashOut: money.get(s.name)!.cashOut }));
  }, [cup, names, seats]);
  const left = stillIn(cup, names);
  const results = useMemo(() => tournamentResults(cup, names), [cup, names]);

  const [outName, setOutName] = useState<string | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [showTopUps, setShowTopUps] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("not-yet");
  const savingRef = useRef(false);
  const ownsSavedGameRef = useRef(false);
  /** When it finished, so a late save doesn't make the night look longer. */
  const endedAt = useRef<number | null>(null);
  const saved = saveState === "saved";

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

  // Save every change, the same way the cash table does: to this phone at once,
  // and to the cloud copy the other phones and the TV read.
  const lastContentRef = useRef<{ key: string; updatedAt: number } | null>(null);
  const lastSnapshotRef = useRef<LiveGameSnapshot | null>(null);
  useEffect(() => {
    if (saved || names.length === 0) return;
    const written = events.map((e) => ({ ...e, ts: e.ts.toISOString() }));
    const blinds = { smallBlind, bigBlind, blindLevel };
    const key = JSON.stringify([names, cup, written, blinds, maxTime, endsAt, endsAt === null ? remainingMs : null, schedule ?? null]);
    const prev = lastContentRef.current;
    const changed = !prev || prev.key !== key;
    const updatedAt = !prev ? (restored?.updatedAt ?? Date.now()) : changed ? Math.max(Date.now(), prev.updatedAt + 1) : prev.updatedAt;
    lastContentRef.current = { key, updatedAt };
    const snapshot: LiveGameSnapshot = {
      v: 3,
      updatedAt,
      meta: { venue, defaultBuyIn: entryPence(cup) / 100, ...(isTest ? { test: true } : {}) },
      players,
      events: written,
      timer: {
        maxTime,
        timeLeft,
        isRunning: endsAt !== null,
        endsAt,
        remainingMs: endsAt === null ? remainingMs : Math.max(0, timeLeft * 1000),
      },
      blinds,
      ...(schedule ? { schedule } : {}),
      look: { felt: "black", back: "gold" },
      tournament: cup,
    };
    lastSnapshotRef.current = snapshot;
    if (changed) saveLiveGameState(gameId, snapshot);
    sync.update(snapshot);
    // `timeLeft` moves every second while running, but `endsAt` already pins the clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameId, names, players, cup, events, maxTime, smallBlind, bigBlind, blindLevel, endsAt, remainingMs, schedule, venue, isTest, restored, sync, saved]);

  useEffect(() => {
    if (saved) return;
    const flush = () => {
      if (lastSnapshotRef.current) sync.flushOnExit(lastSnapshotRef.current);
    };
    const onVisibility = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, [saved, sync]);

  const recordOut = (player: string, by: string[], buysBackIn: boolean) => {
    const next = knockOut(cup, names, player, by, buysBackIn && buyBackOpen);
    setOutName(null);
    if (next === cup) return;
    const place = left.length;
    addEvent({ type: "bust", player, label: `${player} knocked out by ${by.join(" and ")}${buysBackIn ? "" : `, ${ordinal(place)}`}` });
    if (buysBackIn) addEvent({ type: "rebuy", player, amount: entryPence(cup) / 100, label: `${player} bought back in for ${cupMoney(entryPence(cup))}` });
    setCup(next);
    if (stillIn(next, names).length === 1) {
      if (isRunning) clock.toggleTimer();
      playSound("finalize");
    } else playSound(buysBackIn ? "rebuy" : "bust");
  };

  const lastOut = cup.knockOuts[cup.knockOuts.length - 1];
  const undo = () => {
    endedAt.current = null;
    // Take its lines out of the log too, so the night's story doesn't tell a mistake.
    if (!cup.shared && lastOut) {
      setEvents((prev) => {
        const i = prev.findIndex((e) => e.type === "bust" && e.player === lastOut.player);
        const j = lastOut.boughtBackIn ? prev.findIndex((e) => e.type === "rebuy" && e.player === lastOut.player && e.label !== topUpLine(lastOut.player)) : -1;
        return prev.filter((_, n) => n !== i && n !== j);
      });
    }
    setCup(undoLastKnockOut(cup));
    setShowMore(false);
    playSound("undo");
  };

  const topUpLine = (name: string) => `${name} topped up for ${cupMoney(cup.prizePence)}`;
  const topUp = (name: string) => {
    if (hasToppedUp(cup, name)) setEvents((prev) => prev.filter((e) => e.label !== topUpLine(name)));
    else {
      addEvent({ type: "rebuy", player: name, amount: cup.prizePence / 100, label: topUpLine(name) });
      playSound("rebuy");
    }
    setCup(switchTopUp(cup, names, name));
  };

  const addPlayer = (typed: string) => {
    const face = known.find((k) => k.name.toLowerCase() === typed.toLowerCase());
    const name = face?.name ?? typed;
    if (names.some((n) => n.toLowerCase() === name.toLowerCase())) {
      toast.error(`${name}'s already playing.`);
      return;
    }
    setSeats((prev) => [...prev, { name, avatar_url: face?.avatar_url }]);
    addEvent({ type: "join", player: name, amount: entryPence(cup) / 100, label: `${name} joined for ${cupMoney(entryPence(cup))}` });
    setShowMore(false);
    playSound("join");
  };

  const share = () => {
    if (isRunning) clock.toggleTimer();
    setCup({ ...cup, shared: true });
    setShowMore(false);
    playSound("finalize");
  };

  const save = () => {
    if (!results || savingRef.current) return;
    if (isTest) {
      // Kept in `live_games` for /admin/test-games, and never saved to `games`.
      if (lastSnapshotRef.current) sync.update(markTestGameEnded(lastSnapshotRef.current));
      setSaveState("saved");
      void sync
        .pauseAndFlush()
        .catch(() => {})
        .then(() => {
          clearLiveGameId();
          clearOfflineResumeGameId();
        });
      toast.success("Test game ended. Not saved to history or stats.");
      return;
    }
    savingRef.current = true;
    endedAt.current ??= Date.now();
    const minutes = calculateSessionDuration(events, endedAt.current);
    setSaveState("saving");
    const client = createSupabaseBrowserClient();
    void (async () => {
      try {
        // The same order as a cash game (LiveGameBoard's finalizeGame): settle the
        // cloud copy, never write over a night that's already saved, then save.
        const ready = await withTimeout(sync.prepareFinalize(), 20_000);
        if (ready === "conflict") {
          endedAt.current = null;
          setSaveState("not-yet");
          toast.error("Not saved yet. Choose what to keep, then save again.", { duration: 10000 });
          return;
        }
        if (ready === "unreachable") throw new Error("couldn't reach the cloud copy");
        if (!ownsSavedGameRef.current) {
          const already = await isGameSaved(client, gameId);
          if (already === null) throw new Error("couldn't check whether the game is already saved");
          if (already) {
            setSaveState("already-saved");
            return;
          }
          ownsSavedGameRef.current = true;
        }
        await withTimeout(
          saveFinalizedGame(client, {
            id: gameId,
            playedAt: playedAtFromEvents(events),
            durationMinutes: minutes,
            smallBlind,
            bigBlind,
            location: venue,
            players: players.map((p) => ({ name: p.name, buyIn: p.buyIn, cashOut: p.cashOut ?? 0, food: 0, guest: p.guest === true })),
            chipDiscrepancyPence: null,
            events,
            tournament: toSavedTournament(results),
          }),
          30_000,
        );
        clearGameStoreCache();
        clearLiveGameId();
        clearOfflineResumeGameId();
        clearLiveGameState(gameId);
        setSaveState("saved");
        toast.success("Night saved.");
        notifyPersonalBests(gameId);
        void sync.discardRemote();
      } catch (err) {
        sync.resume();
        setSaveState("failed");
        console.error("[tournament] failed to save:", err);
      } finally {
        savingRef.current = false;
      }
    })();
  };

  useBackOnline(saveState === "failed", save);

  if (results) {
    return (
      <main className="flex-1 overflow-y-auto px-2 py-2 text-white md:py-6">
        {isTest && <TestGameBanner ended={saved} />}
        <TournamentWinner results={results}>
          {saved ? (
            <div className="grid gap-2">
              {!isTest && (
                <>
                  <Link href={gamePaymentsPath(gameId)} className={`${GOLD} flex min-h-[3.4rem] items-center justify-center text-base`}>
                    See who owes who
                  </Link>
                  <ShareResultsButton
                    gameId={gameId}
                    version={posterVersion(JSON.stringify(players.map((p) => [p.name, p.buyIn, p.cashOut])))}
                    className={`${QUIET} inline-flex min-h-[3.4rem] items-center justify-center gap-2 text-base`}
                  />
                </>
              )}
              <Link href="/" className={`${QUIET} flex min-h-[3.4rem] items-center justify-center text-base`}>
                Done
              </Link>
            </div>
          ) : (
            <>
              {saveState === "failed" && <p className="mb-2 text-center font-bold text-red-300">That didn&apos;t save. Your night is safe on this phone, and it&apos;ll save itself when you&apos;re back online.</p>}
              {saveState === "already-saved" && (
                <p className="mb-2 text-center font-bold text-[#E8C98F]">
                  This night&apos;s already saved.{" "}
                  <Link href={`/games/history/${encodeURIComponent(gameId)}`} className="underline">
                    See it
                  </Link>
                </p>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" onClick={save} disabled={saveState === "saving" || saveState === "already-saved"} className={`${GOLD} min-h-[3.4rem] text-base`}>
                  {saveState === "saving" ? "Saving…" : isTest ? "End the test" : saveState === "failed" ? "Try again" : "Save the night"}
                </button>
                <button type="button" onClick={undo} disabled={saveState === "saving"} className={`${QUIET} min-h-[3.4rem] text-base`}>
                  Not finished
                </button>
              </div>
            </>
          )}
        </TournamentWinner>
      </main>
    );
  }

  const out = finishedPlaces(cup, names);
  const pool = prizePool(cup, names);
  const prizes = prizesFor(pool, cup.paidPlaces, names.length);
  const sharedNow = prizes.slice(0, left.length).reduce((a, b) => a + b, 0);
  return (
    <main data-table-look="black" className="table-cloth relative flex flex-1 flex-col text-white md:min-h-0 md:overflow-y-auto">
      <div className="relative bg-black text-center">
        {/* Only the picture is cut off at the edge: the sound box has to hang out of here. */}
        <div aria-hidden className="absolute inset-0 overflow-hidden">
          <Image src="/tournament/final.webp" alt="" width={1024} height={1024} priority className="pointer-events-none absolute left-1/2 top-[-6.5rem] w-[34rem] max-w-none -translate-x-1/2" />
          <div className="absolute inset-0 bg-[linear-gradient(rgba(0,0,0,0.45),transparent_30%,transparent_65%,#14161b)]" />
        </div>
        <div className="relative flex items-center justify-between gap-2 px-3 pt-2">
          <LiveGameSaveIndicator status={syncStatus} onResolve={() => sync.reprompt()} />
          <div className="flex items-center gap-1">
            <SoundControl alertsFor={gameId} side="bottom" className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-black/60" />
            <button type="button" onClick={() => setShowMore(true)} aria-label="More" className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-black/60">
              <Ellipsis size={20} />
            </button>
          </div>
        </div>
        <div className="relative pb-[5.4rem] [text-shadow:0_2px_12px_#000]">
          <span className="inline-block rounded-full border border-[#B98A45]/60 bg-black/70 px-3.5 py-1 text-sm font-extrabold text-[#E8C98F]">{onBreak ? "Break" : `Level ${level}`}</span>
          <p className="mt-1 text-[5.4rem] font-black leading-none tracking-tighter tabular-nums">{clock.formatTime(timeLeft)}</p>
          <p className="mt-1.5 text-3xl font-black tabular-nums">
            {onBreak ? "Back soon" : `${chipWords(smallBlind)} / ${chipWords(bigBlind)}`}
          </p>
          <p className="mt-0.5 text-[15px] font-semibold text-white/90 tabular-nums">
            {nextUp ? `Next: ${chipWords(nextUp.sb)} / ${chipWords(nextUp.bb)}` : "Last level, it repeats"}
          </p>
          {ante > 0 && <p className="mt-0.5 text-[15px] font-bold text-[#E8C98F] tabular-nums">Big blind adds a {chipWords(ante)} ante</p>}
        </div>
      </div>

      <div className="relative z-10 mx-auto -mt-11 w-full max-w-2xl px-3">
        {isTest && <TestGameBanner />}
        <dl className="grid grid-cols-3 gap-2 text-center tabular-nums">
          {[
            [`${left.length} of ${names.length}`, "still in", ""],
            [cupMoney(pool), "prizes", "text-[#E8C98F]"],
            [chipWords(averageStack(cup, names)), "average chips", ""],
          ].map(([big, small, tone]) => (
            <div key={small} className="flex flex-col-reverse rounded-2xl border border-white/15 bg-[#15171A]/95 px-1 py-2">
              <dt className="text-[13px] text-white/70">{small}</dt>
              <dd className={`text-xl font-black leading-tight ${tone}`}>{big}</dd>
            </div>
          ))}
        </dl>

        {topUpOpen && (
          <button type="button" onClick={() => setShowTopUps(true)} className={`${onBreak ? GOLD : QUIET} mt-3 min-h-[3.3rem] w-full px-3 text-base`}>
            Top-ups{cup.toppedUp?.length ? `: ${cup.toppedUp.length} so far` : `, ${cupMoney(cup.prizePence)} each`}
          </button>
        )}

        <ul className="mt-3 grid gap-2 md:grid-cols-2">
          {seats
            .filter((s) => left.includes(s.name))
            .map((s) => {
              const kos = knockOutsBy(cup, s.name);
              const again = entriesOf(cup, s.name) - 1;
              const note = [kos > 0 ? `${kos} knock-out${kos === 1 ? "" : "s"}` : "", again > 0 ? `${kos > 0 ? "b" : "B"}ought back in${again > 1 ? ` ${again} times` : ""}` : "", hasToppedUp(cup, s.name) ? `${kos + again > 0 ? "t" : "T"}opped up` : ""].filter(Boolean).join(", ");
              return (
                <li key={s.name} className="flex min-h-[3.6rem] items-center gap-2.5 rounded-2xl border border-white/10 bg-[#070909]/85 py-1.5 pl-2.5 pr-2">
                  <PlayerAvatar name={s.name} avatarUrl={s.avatar_url} size={38} />
                  <span className="min-w-0 flex-1">
                    <b className="block truncate text-base font-bold leading-tight">{s.name}</b>
                    {note && <span className="block truncate text-[13px] text-white/70">{note}</span>}
                  </span>
                  <button type="button" onClick={() => setOutName(s.name)} aria-label={`${s.name} is out`} className="min-h-11 rounded-xl border border-red-400/50 bg-red-500/10 px-4 text-[15px] font-extrabold text-red-200">
                    Out
                  </button>
                </li>
              );
            })}
        </ul>
        {out.length > 0 && <p className="mt-3 px-1 text-[15px] text-white/80">Out: {out.map((o) => `${o.name} ${ordinal(o.place)}`).join(", ")}</p>}
        <p className="mb-4 mt-3 flex flex-wrap gap-x-5 gap-y-1 px-1 text-[15px] font-semibold tabular-nums text-white/90">
          {prizes.map((p, i) => (
            <span key={i}>
              <span className="text-[#E8C98F]">{ordinal(i + 1)}</span> {cupMoney(p)}
            </span>
          ))}
        </p>
      </div>

      <div className="sticky bottom-0 z-20 mt-auto border-t border-white/10 bg-[#070909]/95 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2.5">
        <div className="mx-auto grid max-w-2xl grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={clock.toggleTimer}
            className="min-h-[3.3rem] rounded-2xl border-[1.5px] border-[#7DFF62] bg-[#7DFF62]/15 text-base font-black text-[#7DFF62]"
          >
            {isRunning ? "Pause" : timeLeft === maxTime && level === 1 ? "Start the clock" : "Carry on"}
          </button>
          <button type="button" onClick={clock.advanceToNextLevel} className={`${QUIET} min-h-[3.3rem] text-base`}>
            {onBreak ? "End the break" : "Next level"}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {outName && (
          <KnockOutSheet
            key="out"
            player={outName}
            place={left.length}
            others={players.filter((p) => p.name !== outName && left.includes(p.name))}
            bountyPence={cup.bountyPence}
            buyBack={buyBackOpen ? { pence: entryPence(cup), untilLevel: cup.buyBackLevels } : null}
            onDone={(by, back) => recordOut(outName, by, back)}
            onClose={() => setOutName(null)}
          />
        )}
        {showTopUps && topUpOpen && (
          <TopUpSheet
            key="top-ups"
            players={players.filter((p) => left.includes(p.name))}
            has={(name) => hasToppedUp(cup, name)}
            pence={cup.prizePence}
            chips={cup.startingStack}
            onSwitch={topUp}
            onClose={() => setShowTopUps(false)}
          />
        )}
        {showMore && (
          <TournamentMoreSheet
            key="more"
            lastOut={lastOut?.player ?? null}
            onUndo={undo}
            canAdd={cup.buyBackLevels > 0 ? buyBackOpen : level <= 4}
            known={known.filter((k) => !names.includes(k.name))}
            entryPence={entryPence(cup)}
            onAdd={addPlayer}
            left={left.length}
            shareEachPence={Math.floor(sharedNow / left.length)}
            onShare={share}
            onClose={() => setShowMore(false)}
          />
        )}
      </AnimatePresence>
    </main>
  );
}
