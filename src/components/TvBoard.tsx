"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Maximize2, Minimize2, Pause, Skull, Sun, Users, Wallet } from "lucide-react";
import SoundControl from "@/components/SoundControl";
import { playSound, preloadSounds, type SoundCue } from "@/lib/sound-pack";
import { spectatorTimeLeft, summarizeSnapshot, useLiveGameFeed } from "@/lib/live-spectator";
import { useKeyedTvFeed, type TvFeed } from "@/lib/use-tv-feed";
import { useWakeLock } from "@/lib/use-wake-lock";
import { formatMoney } from "@/lib/money";

// Full-screen "TV mode" for a running game: huge blind clock, blinds, pot and
// the latest events, readable from across the room. Landscape first; stacks
// in portrait. Read-only. Two ways in:
//   * /games/<id>/tv?k=<signed key>  no login (host's link, see lib/tv-token.ts),
//     polled from /api/tv/<id> every ~2s
//   * /games/<id>/tv                 signed-in players and the admin, via the
//     normal spectator feed (Realtime + slow poll)

const money = (n: number) => formatMoney(n);

const clock = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
};

const hhmm = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

// Same cues the spectator board plays for what the host just did.
const EVENT_CUES: Partial<Record<string, SoundCue>> = {
  bust: "bust",
  rebuy: "rebuy",
  buyin: "buyin",
  join: "join",
  level: "level",
  undo: "undo",
};

/**
 * One cue per event that arrives while the TV is open (never the backlog),
 * plus the soft "one minute left" bell when a running level crosses 60s.
 */
function useTvSounds(events: { id: number; type: string }[] | undefined, seconds: number | null, running: boolean) {
  const lastSeen = useRef<number | null>(null);
  const prevSeconds = useRef<number | null>(null);
  useEffect(() => {
    preloadSounds(["bust", "rebuy", "buyin", "join", "level", "undo", "warning"]);
  }, []);
  useEffect(() => {
    if (!events) return;
    const maxId = events.reduce((m, e) => Math.max(m, e.id), 0);
    if (lastSeen.current === null) {
      lastSeen.current = maxId;
      return;
    }
    const fresh = events.filter((e) => e.id > (lastSeen.current ?? 0)).slice(-3);
    fresh.forEach((e, i) => {
      const cue = EVENT_CUES[e.type];
      if (cue) playSound(cue, { delay: i * 0.25 });
    });
    lastSeen.current = Math.max(lastSeen.current, maxId);
  }, [events]);
  useEffect(() => {
    const prev = prevSeconds.current;
    prevSeconds.current = seconds;
    if (running && seconds !== null && prev !== null && prev > 60 && seconds <= 60 && seconds > 0) {
      playSound("warning");
    }
  }, [seconds, running]);
}

function Stage({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-full w-full flex flex-col bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.09)_0%,_rgba(14,17,23,1)_62%)] text-[#FAFAFA]">
      {children}
    </div>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <Stage>
      <div className="flex-1 flex flex-col items-center justify-center text-center px-[6vw] gap-[2vh]">
        <h1 className="text-[min(6vw,9vh)] font-black tracking-widest uppercase leading-tight">{title}</h1>
        <p className="text-[min(2.6vw,4vh)] text-white/55 max-w-[26ch] sm:max-w-[40ch] leading-snug">{body}</p>
      </div>
    </Stage>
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
      className="w-10 h-10 flex items-center justify-center rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
    >
      <Icon size={18} className="text-white/70" />
    </button>
  );
}

export function TvBoard({ feed, gameId }: { feed: TvFeed; gameId: string }) {
  const now = useNow();
  const wake = useWakeLock();

  const snapshot = feed.status === "live" ? feed.row.state : null;
  const time = snapshot ? spectatorTimeLeft(snapshot, now) : null;
  useTvSounds(snapshot?.events, time?.seconds ?? null, time?.running ?? false);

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
        title="Sign in or use the TV link"
        body="This screen needs a signed-in player, or the host's TV link (it ends in ?k=…)."
      />
    );
  if (feed.status === "ended")
    return <Message title="Game over" body="The host has ended this game. The final results are in the app." />;
  if (feed.status === "missing")
    return <Message title="No live game" body="This game isn't running right now. It may not have started yet." />;
  if (feed.status === "error" || !snapshot || !time)
    return <Message title="Can't reach the table" body="It'll keep trying. Check the connection." />;

  const summary = summarizeSnapshot(snapshot);
  const { seconds, running } = time;
  const maxTime = snapshot.timer.maxTime || 1;
  const fillPct = Math.max(0, Math.min(100, (seconds / maxTime) * 100));
  const lastMinute = running && seconds > 0 && seconds <= 60;
  const expired = seconds === 0;
  const paused = !running;
  const { smallBlind, bigBlind, blindLevel } = snapshot.blinds;
  const events = [...snapshot.events].reverse().slice(0, 6);
  const venue = snapshot.meta?.venue;
  const stale = now - feed.row.updatedAtMs > 5 * 60_000;

  const clockColor = expired || lastMinute ? "text-red-500" : paused ? "text-white/45" : "text-white";
  const borderColor = expired || lastMinute ? "border-red-500/70" : paused ? "border-amber-300/40" : "border-white/10";
  const fillColor = expired || lastMinute ? "bg-red-500/20" : "bg-[#39FF14]/12";

  return (
    <Stage>
      <header className="flex items-center justify-between gap-4 px-[3vw] pt-[2vh] pb-[1.2vh] shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="relative flex h-3 w-3 shrink-0" aria-hidden>
            <span className="motion-safe:animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
          </span>
          <h1 className="text-[min(2.6vw,4.2vh)] font-black tracking-widest uppercase truncate">
            Live{venue ? ` · ${venue}` : ""}
          </h1>
          {summary.startedAtMs && (
            <span className="hidden sm:inline text-[min(1.8vw,3vh)] font-bold tracking-widest uppercase text-white/35">
              Started {hhmm(summary.startedAtMs)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {stale && (
            <span className="text-xs font-bold tracking-widest uppercase text-amber-300/80 mr-2">
              No update for {Math.round((now - feed.row.updatedAtMs) / 60_000)} min
            </span>
          )}
          {wake === "active" && (
            <span title="Screen stays awake" className="w-10 h-10 flex items-center justify-center rounded-lg text-white/25">
              <Sun size={16} />
            </span>
          )}
          <SoundControl
            side="bottom"
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
          />
          <FullscreenButton />
        </div>
      </header>

      <div className="flex-1 min-h-0 grid gap-[2vw] px-[3vw] pb-[2.5vh] grid-cols-1 grid-rows-[3fr_2fr] landscape:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] landscape:grid-rows-1">
        {/* Clock + blinds */}
        <section
          aria-label="Blind clock"
          className={`relative overflow-hidden rounded-[2.5vh] border-[0.5vh] bg-white/5 backdrop-blur-xl transition-colors duration-500 ${borderColor}`}
        >
          <div
            aria-hidden
            className={`absolute inset-x-0 bottom-0 pointer-events-none transition-[height] duration-1000 ease-linear ${fillColor}`}
            style={{ height: `${fillPct}%` }}
          />
          <div className="relative z-10 h-full flex flex-col items-center justify-center text-center gap-[1.5vh] px-[2vw]">
            <p className="text-[min(3vw,5vh)] font-black tracking-[0.3em] uppercase text-white/50">
              Level {blindLevel}
            </p>
            <div
              role="timer"
              aria-label={paused ? "Clock paused" : "Time left in this level"}
              className={`font-black tabular-nums leading-none tracking-tighter text-[min(22vw,38vh)] landscape:text-[min(21vw,46vh)] ${clockColor} ${
                lastMinute ? "motion-safe:animate-pulse" : ""
              } ${paused ? "motion-safe:animate-pulse" : ""}`}
              style={lastMinute ? { textShadow: "0 0 40px rgba(239,68,68,0.45)" } : undefined}
            >
              {clock(seconds)}
            </div>
            {paused && (
              <div className="inline-flex items-center gap-[1vw] px-[2.5vw] py-[0.8vh] rounded-full border-2 border-amber-300/60 bg-amber-300/10 text-amber-300 font-black tracking-[0.3em] uppercase text-[min(3.2vw,5.5vh)]">
                <Pause className="h-[1em] w-[1em]" /> Paused
              </div>
            )}
            {expired && !paused && (
              <div className="font-black tracking-[0.3em] uppercase text-red-400 text-[min(3.2vw,5.5vh)]">
                Level over
              </div>
            )}
            <p className="font-black text-cyan-300 tracking-widest tabular-nums text-[min(9vw,15vh)] leading-none">
              {money(smallBlind)} <span className="text-white/25">/</span> {money(bigBlind)}
            </p>
            <p className="font-bold tracking-widest uppercase text-white/45 tabular-nums text-[min(3vw,5vh)]">
              Next <span className="text-white/70">{money(smallBlind * 2)} / {money(bigBlind * 2)}</span>
            </p>
          </div>
        </section>

        {/* Stats + events */}
        <div className="flex flex-col gap-[2vh] min-h-0 min-w-0">
          <div className="grid grid-cols-2 gap-[1.5vw] shrink-0">
            <div className="rounded-[2vh] border border-white/10 bg-white/5 backdrop-blur-xl px-[1.6vw] py-[1.6vh] min-w-0">
              <p className="flex items-center gap-2 font-black tracking-widest uppercase text-white/40 text-[min(1.7vw,2.8vh)]">
                <Users className="h-[1.1em] w-[1.1em] text-cyan-300/70" /> Players in
              </p>
              <p className="font-black tabular-nums leading-tight text-[min(5vw,9vh)] truncate">
                {summary.inCount}
                <span className="text-white/35"> / {summary.players.length}</span>
              </p>
            </div>
            <div className="rounded-[2vh] border border-white/10 bg-white/5 backdrop-blur-xl px-[1.6vw] py-[1.6vh] min-w-0">
              <p className="flex items-center gap-2 font-black tracking-widest uppercase text-white/40 text-[min(1.7vw,2.8vh)]">
                <Wallet className="h-[1.1em] w-[1.1em] text-cyan-300/70" /> Pot
              </p>
              <p className="font-black tabular-nums leading-tight text-[min(5vw,9vh)] text-[#39FF14] truncate">
                {money(summary.pot)}
              </p>
            </div>
          </div>

          <section
            aria-label="Latest events"
            className="flex-1 min-h-0 rounded-[2vh] border border-white/10 bg-white/5 backdrop-blur-xl overflow-hidden flex flex-col"
          >
            <h2 className="px-[1.6vw] py-[1.2vh] border-b border-white/10 font-black tracking-widest uppercase text-white/50 text-[min(1.9vw,3vh)] shrink-0">
              Latest
            </h2>
            <ul role="log" aria-live="polite" className="flex-1 min-h-0 overflow-hidden px-[1vw] py-[0.8vh] flex flex-col justify-start gap-[0.4vh]">
              {events.length === 0 && (
                <li className="px-[0.6vw] py-[1vh] text-white/35 text-[min(2.2vw,3.6vh)]">Nothing yet.</li>
              )}
              {events.map((ev) => {
                const color =
                  ev.type === "rebuy" || ev.type === "buyin" || ev.type === "join"
                    ? "text-[#39FF14]"
                    : ev.type === "bust"
                      ? "text-red-400"
                      : ev.type === "level"
                        ? "text-cyan-300"
                        : ev.type === "undo"
                          ? "text-yellow-300"
                          : "text-white/40";
                const ts = Date.parse(ev.ts);
                return (
                  <li key={ev.id} className="flex items-center gap-[1vw] px-[0.6vw] py-[0.7vh] rounded-lg">
                    {ev.type === "bust" ? (
                      <Skull className={`h-[min(2.4vw,4vh)] w-[min(2.4vw,4vh)] shrink-0 ${color}`} />
                    ) : (
                      <span aria-hidden className={`shrink-0 w-[2ch] text-center font-black text-[min(2.4vw,4vh)] ${color}`}>
                        {ev.type === "rebuy" ? "+" : ev.type === "buyin" || ev.type === "join" ? "£" : ev.type === "level" ? "▲" : ev.type === "undo" ? "↩" : "·"}
                      </span>
                    )}
                    <p className="flex-1 min-w-0 truncate font-bold text-white/80 text-[min(2.3vw,3.8vh)]">{ev.label}</p>
                    <span className="font-mono text-white/25 shrink-0 text-[min(1.6vw,2.6vh)]">
                      {Number.isFinite(ts) ? hhmm(ts) : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>
      <span className="sr-only">Game {gameId}</span>
    </Stage>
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
