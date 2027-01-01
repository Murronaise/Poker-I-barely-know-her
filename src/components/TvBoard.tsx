"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Brass, Maximize2, Minimize2, Sun } from "@/components/icons";
import WinnersCup from "@/components/vault/WinnersCup";
import SoundControl from "@/components/SoundControl";
import { playSound, preloadSounds, type SoundCue } from "@/lib/sound-pack";
import { ONE_MINUTE, say, spokenLevel } from "@/lib/blind-voice";
import { newestFirst } from "@/lib/live-game-store";
import { spectatorTimeLeft, summarizeSnapshot,
  amountWords, blindWords, useLiveGameFeed } from "@/lib/live-spectator";
import { type NightResult } from "@/lib/night-result";
import { wonWords } from "@/lib/winner-words";
import { useNightResult } from "@/lib/use-night-result";
import { useKeyedTvFeed, type TvFeed } from "@/lib/use-tv-feed";
import { useServerSyncedNow } from "@/lib/use-server-synced-now";
import { useWearLook } from "@/lib/use-festive";
import { useWakeLock } from "@/lib/use-wake-lock";
import { isOnBreak, nextLevelText } from "@/lib/blind-schedule";
import { anteAt, prizePool } from "@/lib/tournament";
import { clockTime } from "@/lib/format";
import css from "./tv-board.module.css";

// Full-screen "TV mode" for a running game: the glowing clock with the blinds
// on its plate, and what's going on beside it, readable from across the room.
// Landscape first; the clock goes on top in portrait. Read-only. Two ways in:
//   * /games/<id>/tv?k=<signed key>  no login (host's link, see lib/tv-token.ts),
//     polled from /api/tv/<id> every ~2s
//   * /games/<id>/tv                 signed-in players and the admin, via the
//     normal spectator feed (Realtime + slow poll)

/** Whole pounds without the ".00": the TV column is narrow and read from across a room. */
const trimPennies = (text: string) => text.replace(/\.00\b/g, "");

const clock = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
};

// Same cues the spectator board plays for what the host just did.
const EVENT_CUES: Partial<Record<string, SoundCue>> = {
  bust: "bust",
  rebuy: "rebuy",
  buyin: "buyin",
  join: "join",
  level: "level",
  undo: "undo",
  hand: "balanced",
};

/**
 * One cue per event that arrives while the TV is open (never the backlog),
 * plus the soft "one minute left" bell when a running level crosses 60s.
 */
function useTvSounds(events: { id: number; type: string; label: string }[] | undefined, seconds: number | null, running: boolean) {
  const lastSeen = useRef<number | null>(null);
  const prevSeconds = useRef<number | null>(null);
  useEffect(() => {
    preloadSounds(["bust", "rebuy", "buyin", "join", "level", "undo", "warning", "balanced"]);
  }, []);
  useEffect(() => {
    if (!events) return;
    const maxId = events.reduce((m, e) => Math.max(m, e.id), 0);
    if (lastSeen.current === null) {
      lastSeen.current = maxId;
      return;
    }
    const fresh = newestFirst(events.filter((e) => e.id > (lastSeen.current ?? 0))).slice(0, 3).reverse();
    fresh.forEach((e, i) => {
      const cue = EVENT_CUES[e.type];
      if (cue) playSound(cue, { delay: i * 0.25 });
    });
    const level = fresh.findLast((e) => e.type === "level");
    if (level) say(spokenLevel(level.label));
    lastSeen.current = Math.max(lastSeen.current, maxId);
  }, [events]);
  useEffect(() => {
    const prev = prevSeconds.current;
    prevSeconds.current = seconds;
    if (running && seconds !== null && prev !== null && prev > 60 && seconds <= 60 && seconds > 0) {
      playSound("warning");
      say(ONE_MINUTE);
    }
  }, [seconds, running]);
}

const CONTROL = "flex h-11 w-11 items-center justify-center text-[#C9C4B8] transition-colors hover:text-white";

/** One thing to say, in the middle of the screen. */
function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className={css.message}>
      <Brass name="tv" size={110} />
      <h1>{title}</h1>
      <p>{body}</p>
    </div>
  );
}

/** The last thing on the screen: who won. */
function Winner({ result }: { result: NightResult }) {
  return (
    <div className={css.winner}>
      <div className={`rise-in ${css.cup}`}>
        <WinnersCup winners={result.winners.map((name) => ({ name }))} />
      </div>
      <div className="rise-in min-w-0" style={{ ["--rise-delay" as string]: "120ms" }}>
        <h1>{wonWords(result.winners)}</h1>
        <p className={css.won}>{result.won}</p>
        <p className={css.soft}>Everyone&apos;s results are in the app.</p>
      </div>
    </div>
  );
}

/** Four glass tubes. Each picture holds all four places, lit with one number. */
function Tubes({ text }: { text: string }) {
  return (
    <>
      {[...text].map((digit, i) => (
        <span key={i} aria-hidden className={css.tube} data-place={i} style={{ backgroundImage: `url(/vault/tv/tube${digit}.webp)` }} />
      ))}
    </>
  );
}

function FullscreenButton() {
  const supported = useSyncExternalStore(
    () => () => {},
    () => typeof document !== "undefined" && document.fullscreenEnabled === true,
    () => false,
  );
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  if (!supported) return null;
  const Icon = full ? Minimize2 : Maximize2;
  return (
    <button
      type="button"
      onClick={() => {
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
        else void document.documentElement.requestFullscreen().catch(() => {});
      }}
      aria-label={full ? "Exit full screen" : "Full screen"}
      title={full ? "Exit full screen" : "Full screen"}
      className={CONTROL}
    >
      <Icon size={18} />
    </button>
  );
}

export function TvBoard({ feed, gameId }: { feed: TvFeed; gameId: string }) {
  const now = useServerSyncedNow();
  const wake = useWakeLock();
  const reduceMotion = useReducedMotion();

  const snapshot = feed.status === "live" ? feed.row.state : null;
  const time = snapshot ? spectatorTimeLeft(snapshot, now) : null;
  useTvSounds(snapshot?.events, time?.seconds ?? null, time?.running ?? false);
  // The felt the host picked.
  useWearLook(snapshot ? snapshot.look : null);
  const result = useNightResult(gameId, feed.status === "ended");

  if (feed.status === "loading") return <Message title="Finding the table…" body="One moment." />;
  if (feed.status === "bad-link")
    return (
      <Message
        title="This TV link isn't valid"
        body="It may have been mistyped or cut short. Ask the host to open the TV button on the game screen and share the link again."
      />
    );
  if (feed.status === "signed-out")
    return (
      <Message
        title="Log in or use the TV link"
        body="This screen needs a player who's logged in, or the host's TV link (it ends in ?k=…)."
      />
    );
  if (feed.status === "ended")
    return result ? (
      <Winner result={result} />
    ) : (
      <Message title="Game over" body="The host has ended this game. The final results are in the app." />
    );
  if (feed.status === "missing")
    return <Message title="No live game" body="This game isn't running right now. It may not have started yet." />;
  if (feed.status === "error" || !snapshot || !time)
    return <Message title="Can't reach the table" body="It'll keep trying. Check the connection." />;

  const summary = summarizeSnapshot(snapshot);
  const money = amountWords(snapshot);
  const blind = blindWords(snapshot);
  const ante = snapshot.tournament && snapshot.schedule ? anteAt(snapshot.tournament, snapshot.schedule.levels, snapshot.schedule.index, snapshot.blinds.bigBlind) : 0;
  const potName = snapshot.points ? "Chips" : snapshot.tournament ? "Prizes" : "Pot";
  const pot = snapshot.tournament ? prizePool(snapshot.tournament, snapshot.players.map((p) => p.name)) / 100 : summary.pot;
  const potText = trimPennies(money(pot));
  const { seconds, running } = time;
  const maxTime = snapshot.timer.maxTime || 1;
  const fillPct = Math.max(0, Math.min(100, (seconds / maxTime) * 100));
  const lastMinute = running && seconds > 0 && seconds <= 60;
  const expired = seconds === 0;
  const paused = !running;
  const { smallBlind, bigBlind, blindLevel } = snapshot.blinds;
  const events = newestFirst(snapshot.events).slice(0, 6);
  const venue = snapshot.meta?.venue;
  // Blind schedule, when the host set one (without it the next level doubles).
  const onBreak = isOnBreak(snapshot.schedule);
  const nextText = nextLevelText(snapshot.schedule, smallBlind, bigBlind, blind);
  const stale = now - feed.row.updatedAtMs > 5 * 60_000;

  const tone = expired || lastMinute ? "out" : paused ? "paused" : onBreak ? "break" : "ok";
  // shortcut: the clock has four tubes, so a level over 99 minutes sits at 99 until it's under; nobody can set one that long today.
  const digits = `${String(Math.min(99, Math.floor(seconds / 60))).padStart(2, "0")}${String(seconds % 60).padStart(2, "0")}`;
  const mark = (type: string) =>
    type === "bust" ? "leave" : type === "rebuy" ? "money" : type === "buyin" || type === "join" ? "player" : type === "level" ? "nextblinds" : type === "undo" ? "undo" : type === "hand" ? "star" : "note";

  return (
    <div className={css.stage} data-tone={tone}>
      <div className={css.clock}>
        <div aria-hidden className={css.room} />
        <Tubes text={digits} />
        <p className={css.level}>
          {onBreak ? "Break" : `Level ${blindLevel}`}
          {(paused || expired || lastMinute) && <b>{paused ? "Paused" : expired ? "Level over" : "Last minute"}</b>}
        </p>
        <span className="sr-only" role="timer" aria-label={paused ? "Clock paused" : "Time left in this level"}>
          {clock(seconds)}
        </span>
        <div className={css.plate}>
          <b style={{ ["--long" as string]: `${blind(smallBlind)} / ${blind(bigBlind)}`.length }}>
            {blind(smallBlind)} / {blind(bigBlind)}
          </b>
          <span>
            {ante > 0 && `ante ${blind(ante)}, `}next {nextText}
          </span>
        </div>
        <i aria-hidden className={css.left}>
          <i style={{ width: `${expired ? 100 : fillPct}%` }} />
        </i>
      </div>

      <div className={css.side}>
        <header className={css.head}>
          <div className="min-w-0 flex-1">
            <h1>{venue ? `Live at ${venue}` : "Live"}</h1>
            <p>
              {stale ? (
                <b>No update for {Math.round((now - feed.row.updatedAtMs) / 60_000)} min</b>
              ) : (
                summary.startedAtMs && `Started ${clockTime(summary.startedAtMs)}`
              )}
            </p>
          </div>
          {wake === "active" && (
            <span title="Screen stays awake" className="flex h-11 w-8 items-center justify-center text-white/40">
              <Sun size={16} />
            </span>
          )}
          <SoundControl side="bottom" className={CONTROL} />
          <FullscreenButton />
        </header>

        <div className={css.facts}>
          <p>
            <b className="tabular-nums">
              {summary.inCount} of {summary.players.length}
            </b>
            still in
          </p>
          <p>
            <b className={`tabular-nums ${css.pot}`}>{potText}</b>
            {potName === "Pot" ? "in the pot" : potName === "Chips" ? "chips in play" : "in prizes"}
          </p>
        </div>

        <section aria-label="Latest events" className={css.events}>
          <ul role="log" aria-live="polite">
            {events.length === 0 && <li>Nothing yet.</li>}
            {events.map((ev, i) => (
              <motion.li
                key={ev.id}
                layout={!reduceMotion}
                initial={reduceMotion ? false : { opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                data-new={i === 0 || undefined}
              >
                <Brass name={mark(ev.type)} size={24} className={css.mark} />
                <span>{ev.type === "level" ? ev.label : trimPennies(ev.label)}</span>
                <time>{clockTime(Date.parse(ev.ts))}</time>
              </motion.li>
            ))}
          </ul>
        </section>
      </div>
      <span className="sr-only">Game {gameId}</span>
    </div>
  );
}

function SessionTv({ gameId }: { gameId: string }) {
  const feed = useLiveGameFeed(gameId);
  return <TvBoard feed={feed} gameId={gameId} />;
}

function KeyedTv({ gameId, k }: { gameId: string; k: string }) {
  const feed = useKeyedTvFeed(gameId, k);
  return <TvBoard feed={feed} gameId={gameId} />;
}

/** Keyed (no login) when `k` is present, otherwise the signed-in feed. */
export default function TvScreen({ gameId, k }: { gameId: string; k: string | null }) {
  return k ? <KeyedTv key={`${gameId}:${k}`} gameId={gameId} k={k} /> : <SessionTv key={gameId} gameId={gameId} />;
}
