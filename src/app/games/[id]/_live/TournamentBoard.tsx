"use client";

// The host's table on a tournament night. The knock-outs are the only thing
// anyone enters: places, prizes, bounties and everybody's money follow from
// them (src/lib/tournament.ts). It saves and syncs exactly like a cash game,
// through the same LiveGameSyncController and the same `save_game`.

import { venueHere } from "@/lib/groups/settings";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link, { useRouter } from "@/lib/groups/nav";
import { useSearchParams } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { ChevronLeft } from "@/components/icons";
import { toast } from "sonner";
import LiveGameSaveIndicator from "@/components/LiveGameSaveIndicator";
import LiveTable, { middle } from "@/components/vault/LiveTable";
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
import { endAsTest, markTestGameEnded, TEST_GAME_PARAM } from "@/lib/test-games";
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
import ActionBar from "./ActionBar";
import { GO, KnockOutSheet, QUIET, TopUpSheet, TournamentMoreSheet } from "./TournamentSheets";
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
  const router = useRouter();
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
  /** Whose seat has been tapped. */
  const [picked, setPicked] = useState<string | null>(null);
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

  // Not once a save's been tried: that night might be in history.
  const wasATest = async () => {
    if (savingRef.current || !lastSnapshotRef.current) return;
    savingRef.current = true;
    if (await endAsTest(sync, gameId, lastSnapshotRef.current)) router.replace("/"); // so Back doesn't open the table again
    else savingRef.current = false;
  };
  const canBeTest = !isTest && saveState === "not-yet";

  /** "bought back in 2 times, topped up" */
  const noteFor = (name: string) => {
    const again = entriesOf(cup, name) - 1;
    const words = [again > 0 ? `bought back in${again > 1 ? ` ${again} times` : ""}` : "", hasToppedUp(cup, name) ? "topped up" : ""].filter(Boolean).join(", ");
    return words && words[0].toUpperCase() + words.slice(1);
  };

  if (results) {
    return (
      <main className="flex-1 overflow-y-auto px-2 py-2 text-white md:py-6">
        {isTest && (
          <>
            <TestGameBanner />
            <p className="pb-2 text-center text-[15px] font-bold text-[#FF9F2E]">A test game. Nothing gets saved.</p>
          </>
        )}
        <TournamentWinner results={results} faces={Object.fromEntries(players.map((p) => [p.name, p.avatar_url]))}>
          {saved ? (
            <div className="grid gap-2">
              {!isTest && (
                <>
                  <Link href={gamePaymentsPath(gameId)} className={`${GO} flex min-h-[3.4rem] items-center justify-center text-base`}>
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
              {saveState === "failed" && <p className="mb-2 text-center font-bold text-[#FF6F61]">That didn&apos;t save. Your night is safe on this phone, and it&apos;ll save itself when you&apos;re back online.</p>}
              {saveState === "already-saved" && (
                <p className="mb-2 text-center font-bold text-[#E8C98F]">
                  This night&apos;s already saved.{" "}
                  <Link href={`/games/history/${encodeURIComponent(gameId)}`} className="underline">
                    See it
                  </Link>
                </p>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" onClick={save} disabled={saveState === "saving" || saveState === "already-saved"} className={`${GO} min-h-[3.4rem] text-base`}>
                  {saveState === "saving" ? "Saving…" : isTest ? "End the test" : saveState === "failed" ? "Try again" : "Save the night"}
                </button>
                <button type="button" onClick={undo} disabled={saveState === "saving"} className={`${QUIET} min-h-[3.4rem] text-base`}>
                  Not finished
                </button>
              </div>
              {canBeTest && (
                <button type="button" onClick={() => void wasATest()} className={`${QUIET} mt-2.5 min-h-[3.4rem] w-full text-base`}>
                  It was a test, don&apos;t save it
                </button>
              )}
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
  const chosen = picked !== null && names.includes(picked) ? picked : null;
  const chosenPlace = chosen ? out.find((o) => o.name === chosen)?.place : undefined;
  return (
    <main data-table-look="black" className="relative flex flex-1 flex-col text-white md:min-h-0 md:overflow-y-auto">
      <div className="flex-1">
        <div className="mx-auto flex min-h-11 w-full max-w-[460px] items-center gap-2 pl-4 pr-2 pt-2">
          <h1 className={`whitespace-nowrap text-[19px] font-bold ${isTest ? "text-[#FF9F2E]" : ""}`}>{isTest ? "Test game" : "Tournament"}</h1>
          <LiveGameSaveIndicator status={syncStatus} onResolve={() => sync.reprompt()} />
          <span className="ml-auto">
            <SoundControl alertsFor={gameId} side="bottom" className="flex h-11 w-11 items-center justify-center" />
          </span>
        </div>
        {isTest && <TestGameBanner />}
        <div className="mx-auto max-w-[460px] [--live-rest:262px]">
          <LiveTable
            seats={seats.map((s) => {
              const place = out.find((o) => o.name === s.name)?.place;
              const kos = knockOutsBy(cup, s.name);
              const tag = place ? `Out ${ordinal(place)}` : kos > 0 ? `${kos} knock-out${kos === 1 ? "" : "s"}` : undefined;
              return { name: s.name, avatarUrl: s.avatar_url, out: Boolean(place), tag, words: [tag ?? "still in", noteFor(s.name)].filter(Boolean).join(", ") };
            })}
            selected={chosen}
            onSelect={setPicked}
            leftPct={maxTime > 0 ? (timeLeft / maxTime) * 100 : 0}
            tone={onBreak ? "break" : timeLeft === 0 ? "out" : timeLeft <= 60 ? "low" : "ok"}
            clock={
              <>
                <p className={middle.note}>{onBreak ? "Break, back in" : isRunning ? "Blinds go up in" : "The clock's stopped"}</p>
                <p className={middle.time}>{clock.formatTime(timeLeft)}</p>
                {!onBreak && (
                  <p className={middle.blinds}>
                    {chipWords(smallBlind)} / {chipWords(bigBlind)}
                  </p>
                )}
                {ante > 0 && <p className={`${middle.note} text-[#E8C98F]!`}>Big blind adds a {chipWords(ante)} ante</p>}
                <p className={middle.note}>{nextUp ? `then ${chipWords(nextUp.sb)} / ${chipWords(nextUp.bb)}` : "Last level, it repeats"}</p>
                {!onBreak && <p className={middle.note}>Level {level}</p>}
              </>
            }
          >
            {chosen ? (
              <>
                <p className={middle.who}>{chosen}</p>
                <p className={middle.note} aria-live="polite">
                  {chosenPlace ? `Out in ${ordinal(chosenPlace)}` : noteFor(chosen) || "Still in"}
                </p>
                {!chosenPlace ? (
                  <button type="button" data-out="" className={middle.pill} onClick={() => setOutName(chosen)} aria-label={`${chosen} is out`}>
                    They&apos;re out
                  </button>
                ) : (
                  lastOut?.player === chosen && (
                    <button type="button" data-go="" className={middle.pill} onClick={undo}>
                      Put back in
                    </button>
                  )
                )}
                <button type="button" className={middle.back} onClick={() => setPicked(null)}>
                  <ChevronLeft size={17} aria-hidden /> Back
                </button>
              </>
            ) : (
              <>
                <p className={middle.who}>
                  <span className="text-[#E8C98F]">{cupMoney(pool)}</span> to win
                </p>
                <p className={middle.note}>
                  {left.length} of {names.length} still in
                </p>
                <p className={middle.note}>{chipWords(averageStack(cup, names))} chips on average</p>
                {topUpOpen && (
                  <button type="button" data-go={onBreak || undefined} className={middle.pill} onClick={() => setShowTopUps(true)} aria-haspopup="dialog">
                    Top-ups{cup.toppedUp?.length ? `: ${cup.toppedUp.length}` : `, ${cupMoney(cup.prizePence)}`}
                  </button>
                )}
              </>
            )}
          </LiveTable>
          <p className="flex flex-wrap justify-center gap-x-4 gap-y-0.5 px-4 pb-2 text-[16px] font-semibold tabular-nums">
            {prizes.map((p, i) => (
              <span key={i}>
                <span className="text-[#E8C98F]">{ordinal(i + 1)}</span> {cupMoney(p)}
              </span>
            ))}
          </p>
        </div>
      </div>

      <div className="sticky bottom-0 z-20">
        <div className="mx-auto max-w-[460px]">
          <ActionBar
            actions={[
              { id: "clock", icon: isRunning ? "break" : "resume", label: isRunning ? "Pause" : timeLeft === maxTime && level === 1 ? "Start the clock" : "Carry on", onClick: clock.toggleTimer },
              { id: "next", icon: "nextblinds", label: onBreak ? "End the break" : "Next level", onClick: clock.advanceToNextLevel },
              { id: "more", icon: "more", label: "More", onClick: () => setShowMore(true), opens: true },
            ]}
          />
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
            onTest={canBeTest ? () => void wasATest() : undefined}
            onClose={() => setShowMore(false)}
          />
        )}
      </AnimatePresence>
    </main>
  );
}
