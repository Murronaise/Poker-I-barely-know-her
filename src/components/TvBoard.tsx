"use client";

import { symbolHere } from "@/lib/groups/settings";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Maximize2, Minimize2, Pause, Radio, Skull, Sun, Users, Wallet } from "lucide-react";
import Picture from "@/components/Picture";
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

// Full-screen "TV mode" for a running game: huge blind clock, blinds, pot and
// the latest events, readable from across the room. Landscape first; stacks
// in portrait. Styled as a sports broadcast: an ON AIR bug, a scoreboard
// clock with ghost LED segments, a "wire" of events and a crawl along the
// bottom. Read-only. Two ways in:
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

// Corner controls (sound, full screen): small glass monitor buttons.
const CONTROL =
  "w-10 h-10 flex items-center justify-center rounded-lg bg-black/30 backdrop-blur-xl border border-white/10 hover:bg-white/10 hover:border-cyan-300/40 transition-colors";

// Faint CRT scanlines laid over the scoreboard panels.
const SCANLINES =
  "pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(255,255,255,0.03)_0px,rgba(255,255,255,0.03)_1px,transparent_1px,transparent_4px)]";

function Stage({ children }: { children: React.ReactNode }) {
  return (
    <div className="table-room relative h-full w-full flex flex-col text-[#FAFAFA]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,_rgba(34,211,238,0.07)_0%,_transparent_55%)]"
      />
      <div className="relative flex-1 min-h-0 flex flex-col">{children}</div>
    </div>
  );
}

/** Broadcast "ON AIR" bug. Off air (grey, no pulse) on the status screens. */
function OnAirBug({ live }: { live: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-[0.5em] shrink-0 rounded-[0.35em] border px-[0.6em] py-[0.25em] font-black uppercase tracking-[0.25em] leading-none text-[max(10px,min(1.7vw,2.8vh))] ${
        live
          ? "border-red-500/70 bg-red-600/90 text-white shadow-[0_0_24px_rgba(239,68,68,0.45)]"
          : "border-white/15 bg-white/5 text-white/60"
      }`}
    >
      <span className="relative flex h-[0.6em] w-[0.6em]" aria-hidden>
        {live && (
          <span className="motion-safe:animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
        )}
        <span className={`relative inline-flex h-full w-full rounded-full ${live ? "bg-white" : "bg-white/40"}`} />
      </span>
      {live ? "On air" : "Off air"}
    </span>
  );
}

/** Test-card colour bars for the "stand by" screens, in the app palette. */
const BARS = ["bg-white/70", "bg-[#39FF14]/80", "bg-cyan-300/80", "bg-amber-300/80", "bg-fuchsia-400/70", "bg-red-500/80", "bg-white/20"];

function Message({ title, body }: { title: string; body: string }) {
  return (
    <Stage>
      <div className="flex-1 flex flex-col items-center justify-center px-[6vw]">
        <div className="relative w-full max-w-[min(80vw,120vh)] overflow-hidden rounded-[2.5vh] border border-white/10 bg-white/5 backdrop-blur-xl text-center">
          <div aria-hidden className="flex h-[min(3vw,5vh)]">
            {BARS.map((b) => (
              <span key={b} className={`flex-1 ${b}`} />
            ))}
          </div>
          <div aria-hidden className={SCANLINES} />
          <div className="relative flex flex-col items-center gap-[2vh] px-[5vw] py-[6vh]">
            <div className="flex items-center gap-[1vw]">
              <OnAirBug live={false} />
              <span className="font-black uppercase tracking-[0.3em] text-white/50 text-[min(1.7vw,2.8vh)]">
                Please stand by
              </span>
            </div>
            <h1 className="text-[min(6vw,9vh)] font-black tracking-widest uppercase leading-tight">{title}</h1>
            <p className="text-[min(2.6vw,4vh)] text-white/65 max-w-[26ch] sm:max-w-[40ch] leading-snug">{body}</p>
          </div>
        </div>
      </div>
    </Stage>
  );
}

/** The last thing on the screen: who won. */
function Winner({ result }: { result: NightResult }) {
  return (
    <Stage>
      <div className="flex flex-1 min-h-0 flex-col items-center justify-center gap-[2.5vh] px-[5vw] text-center landscape:flex-row landscape:gap-[4vw] landscape:text-left">
        <span className="rise-in relative block h-[min(46vw,40vh)] w-[min(46vw,40vh)] shrink-0 landscape:h-[min(30vw,56vh)] landscape:w-[min(30vw,56vh)]">
          <span aria-hidden className="absolute -inset-[20%] bg-[radial-gradient(circle,_rgba(250,204,21,0.22)_0%,_transparent_65%)]" />
          <Picture name="cup" eager className="absolute inset-0 h-full w-full object-contain drop-shadow-[0_2vh_4vh_rgba(0,0,0,0.6)]" />
        </span>
        <div className="rise-in min-w-0" style={{ ["--rise-delay" as string]: "120ms" }}>
          <h1 className="text-balance text-[min(9vw,13vh)] font-black leading-[1.05] tracking-tight landscape:text-[min(6.5vw,13vh)]">
            {wonWords(result.winners)}
          </h1>
          <p className="mt-[2vh] text-[min(12vw,15vh)] font-black leading-none tabular-nums text-[#39FF14] drop-shadow-[0_0_30px_rgba(57,255,20,0.4)] landscape:text-[min(8vw,15vh)]">
            {result.won}
          </p>
          <p className="mt-[3vh] text-[min(4vw,3.6vh)] text-white/65">Everyone&apos;s results are in the app.</p>
        </div>
      </div>
    </Stage>
  );
}

/**
 * Scoreboard digits: the real reading over a faint "88:88" of unlit LED
 * segments the same width (tabular numerals), like a stadium clock.
 */
function ScoreDigits({
  text,
  base,
  tone,
  style,
}: {
  text: string;
  /** Size and font classes, shared by the ghost and the reading. */
  base: string;
  /** Colour/animation classes for the lit reading only. */
  tone: string;
  style?: React.CSSProperties;
}) {
  // One fixed-width cell per character, each with an unlit "8" behind it,
  // so the ghost segments line up whatever the font's digit widths are.
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden className={`inline-flex select-none ${base}`}>
        {[...text].map((ch, i) =>
          /\d/.test(ch) ? (
            <span key={i} className="relative inline-block w-[0.64em] text-center">
              <span className="absolute inset-0 text-white/[0.05]">8</span>
              <span className={`relative ${tone}`} style={style}>
                {ch}
              </span>
            </span>
          ) : (
            <span key={i} className={`inline-block w-[0.3em] text-center ${tone}`} style={style}>
              {ch}
            </span>
          ),
        )}
      </span>
    </>
  );
}

/** Crawl along the bottom, like a news ticker. Static when motion is reduced. */
function Crawl({ items }: { items: { key: string; text: string; tone: string }[] }) {
  const reduceMotion = useReducedMotion();
  const row = (dup: boolean) =>
    items.map((it) => (
      <span key={`${dup ? "b" : "a"}-${it.key}`} className="inline-flex items-center gap-[1.2vw] pr-[1.2vw]">
        <span className={`font-black uppercase tracking-widest ${it.tone}`}>{it.text}</span>
        <span className="text-[#39FF14]/60">◆</span>
      </span>
    ));
  return (
    <div
      aria-hidden
      className="shrink-0 flex items-stretch border-t border-white/10 bg-black/40 backdrop-blur-xl text-[max(11px,min(1.9vw,3vh))] h-[max(30px,min(4vw,6.5vh))]"
    >
      <span className="shrink-0 flex items-center gap-[0.5em] px-[1.6vw] bg-[#39FF14] text-[#0E1117] font-black uppercase tracking-[0.25em]">
        <Radio className="h-[1em] w-[1em]" /> Live wire
      </span>
      <div className="relative flex-1 min-w-0 overflow-hidden flex items-center [mask-image:linear-gradient(90deg,transparent,black_4%,black_96%,transparent)]">
        {reduceMotion ? (
          <div className="whitespace-nowrap pl-[1.2vw]">{row(false)}</div>
        ) : (
          <motion.div
            className="flex w-max whitespace-nowrap pl-[1.2vw]"
            animate={{ x: ["0%", "-50%"] }}
            transition={{ duration: Math.max(20, items.length * 5), ease: "linear", repeat: Infinity }}
          >
            {row(false)}
            {row(true)}
          </motion.div>
        )}
      </div>
    </div>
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
      <Icon size={18} className="text-white/70" />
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

  const clockColor = expired || lastMinute ? "text-red-500" : paused ? "text-white/60" : "text-white";
  const borderColor = expired || lastMinute ? "border-red-500/70" : paused ? "border-amber-300/40" : "";

  const eventColor = (type: string) =>
    type === "rebuy" || type === "buyin" || type === "join"
      ? "text-[#39FF14]"
      : type === "bust"
        ? "text-red-400"
        : type === "level"
          ? "text-cyan-300"
          : type === "undo"
            ? "text-yellow-300"
            : type === "hand"
              ? "text-amber-300"
              : "text-white/55";

  // The crawl repeats the essentials so a glance at the bottom of the screen
  // is enough: level, blinds, players, pot, then the last few events.
  const crawl = [
    { key: "lvl", text: onBreak ? "Break" : `Level ${blindLevel} · Blinds ${blind(smallBlind)} / ${blind(bigBlind)}${ante > 0 ? ` · Ante ${blind(ante)}` : ""}`, tone: "text-cyan-300" },
    { key: "next", text: `Next ${nextText}`, tone: "text-white/60" },
    { key: "in", text: `${summary.inCount} of ${summary.players.length} players still in`, tone: "text-white/80" },
    { key: "pot", text: `${potName} ${trimPennies(money(pot))}`, tone: "text-cyan-300" },
    ...events.slice(0, 4).map((ev) => ({ key: `ev-${ev.id}`, text: ev.label, tone: eventColor(ev.type) })),
  ];

  return (
    <Stage>
      <header className="flex items-center justify-between gap-4 px-[3vw] pt-[2vh] pb-[1.2vh] shrink-0">
        <div className="flex items-center gap-[1.2vw] min-w-0">
          <OnAirBug live />
          <h1 className="text-[max(14px,min(2.6vw,4.2vh))] font-black tracking-widest uppercase truncate">
            Live{venue ? ` · ${venue}` : ""}
          </h1>
          {summary.startedAtMs && (
            <span className="hidden sm:inline-flex items-center rounded-[0.35em] border border-white/10 bg-white/5 px-[0.6em] py-[0.2em] text-[min(1.6vw,2.6vh)] font-bold tracking-widest uppercase text-white/60 tabular-nums">
              Started {clockTime(summary.startedAtMs)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {stale && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/40 bg-amber-300/10 px-2.5 py-1 text-xs font-bold tracking-wide uppercase text-amber-300/90 mr-1">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-300" />
              No update for {Math.round((now - feed.row.updatedAtMs) / 60_000)} min
            </span>
          )}
          {wake === "active" && (
            <span title="Screen stays awake" className="w-10 h-10 flex items-center justify-center rounded-lg text-white/25">
              <Sun size={16} />
            </span>
          )}
          <SoundControl side="bottom" className={CONTROL} />
          <FullscreenButton />
        </div>
      </header>

      <div className="flex-1 min-h-0 grid gap-[2vw] px-[3vw] pb-[2vh] grid-cols-1 grid-rows-[3fr_2fr] landscape:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] landscape:grid-rows-1">
        {/* Scoreboard: clock + blinds */}
        <motion.section
          initial={reduceMotion ? false : { opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: "easeOut" }}
          aria-label="Blind clock"
          data-clock={expired || lastMinute ? "out" : undefined}
          className={`table-cloth table-rail relative overflow-hidden rounded-[2.5vh] border-[0.5vh] transition-colors duration-500 ${borderColor}`}
        >
          <div
            aria-hidden
            className="clock-drain absolute inset-x-0 bottom-0 pointer-events-none transition-[height] duration-1000 ease-linear"
            style={{ height: `${expired ? 100 : fillPct}%` }}
          />
          <div aria-hidden className={SCANLINES} />
          <div className={`relative z-10 h-full flex flex-col items-center justify-center text-center px-[2vw] ${paused ? "gap-[0.9vh]" : "gap-[1.4vh]"}`}>
            <div aria-hidden className="clock-plate absolute inset-[max(6px,0.9vh)] -z-10 rounded-[max(12px,1.7vh)]" />
            <p className="inline-flex items-center gap-[0.6em] rounded-[0.4em] border border-white/10 bg-white/5 px-[0.9em] py-[0.25em] text-[min(2.6vw,4.4vh)] font-black tracking-[0.3em] uppercase text-white/65">
              {onBreak ? (
                <span className="text-amber-300">Break</span>
              ) : (
                <>
                  Level <span className="text-white tabular-nums">{blindLevel}</span>
                </>
              )}
            </p>
            <div role="timer" aria-label={paused ? "Clock paused" : "Time left in this level"}>
              <ScoreDigits
                text={clock(seconds)}
                base="font-black tabular-nums leading-none text-[min(22vw,36vh)] landscape:text-[min(17.5vw,42vh)]"
                tone={`${clockColor} ${lastMinute ? "motion-safe:animate-pulse" : ""} ${paused ? "motion-safe:animate-pulse" : ""}`}
                style={lastMinute ? { textShadow: "0 0 40px rgba(239,68,68,0.45)" } : undefined}
              />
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
            {/* Blinds scorebug: small | big, like the two sides of a scoreboard. */}
            <div className="flex items-stretch rounded-[1.6vh] border border-cyan-300/25 bg-[#050709]/66 shadow-[0_0_30px_rgba(34,211,238,0.12)] overflow-hidden">
              {[
                { label: "Small", value: smallBlind },
                { label: "Big", value: bigBlind },
              ].map((b, i) => (
                <div
                  key={b.label}
                  className={`flex flex-col items-center px-[2.4vw] py-[0.8vh] ${i > 0 ? "border-l border-cyan-300/20" : ""}`}
                >
                  <span className="font-black uppercase tracking-[0.3em] text-cyan-300/75 text-[min(1.5vw,2.4vh)]">
                    {b.label}
                  </span>
                  <span className="font-black text-cyan-300 tracking-wider tabular-nums leading-none text-[min(8vw,11vh)] landscape:text-[min(6.6vw,11vh)]">
                    {blind(b.value)}
                  </span>
                </div>
              ))}
            </div>
            <p className="font-bold tracking-widest uppercase text-white/60 tabular-nums text-[min(2.6vw,4.4vh)]">
              Next <span className="text-white/70">{nextText}</span>
            </p>
          </div>
        </motion.section>

        {/* Stats + events */}
        <div className="flex flex-col gap-[2vh] min-h-0 min-w-0">
          <div className="grid grid-cols-[auto_minmax(0,1fr)] shrink-0 rounded-[2vh] border border-white/10 bg-white/5 backdrop-blur-xl overflow-hidden">
            {[
              {
                label: "Players in",
                icon: Users,
                value: (
                  <>
                    {summary.inCount}
                    <span className="text-white/60"> / {summary.players.length}</span>
                  </>
                ),
                tone: "",
              },
              { label: potName, icon: Wallet, value: potText, tone: "text-cyan-300 drop-shadow-[0_0_18px_rgba(34,211,238,0.35)]" },
            ].map((s, i) => (
              <motion.div
                key={s.label}
                initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.1 + i * 0.08, ease: "easeOut" }}
                className={`relative px-[1.6vw] py-[1.6vh] min-w-0 ${i > 0 ? "border-l border-white/10 [container-type:inline-size]" : ""}`}
              >
                <p className="flex items-center gap-2 font-black tracking-widest uppercase text-white/55 text-[min(1.7vw,2.8vh)]">
                  <s.icon className="h-[1.1em] w-[1.1em] text-cyan-300/70" /> {s.label}
                </p>
                <p
                  className={`font-black tabular-nums leading-tight text-[min(5vw,7.5vh)] whitespace-nowrap ${s.tone}`}
                  // The pot shrinks to fit its column (a digit is about 0.62em
                  // wide), so a big one is never cut short.
                  style={i > 0 ? { fontSize: `min(5vw, 7.5vh, ${(100 / (potText.length * 0.62)).toFixed(1)}cqi)` } : undefined}
                >
                  {s.value}
                </p>
              </motion.div>
            ))}
          </div>

          <motion.section
            initial={reduceMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.26, ease: "easeOut" }}
            aria-label="Latest events"
            className="flex-1 min-h-0 rounded-[2vh] border border-white/10 bg-white/5 backdrop-blur-xl overflow-hidden flex flex-col"
          >
            <h2 className="flex items-center justify-between gap-2 px-[1.6vw] py-[1.2vh] border-b border-white/10 font-black tracking-widest uppercase text-white/60 text-[min(1.9vw,3vh)] shrink-0">
              <span className="flex items-center gap-[0.5em]">
                <Radio className="h-[1em] w-[1em] text-cyan-300/80" /> Latest
              </span>
              <span className="font-mono font-bold tracking-normal text-white/50 text-[min(1.5vw,2.4vh)]">
                {snapshot.events.length}
              </span>
            </h2>
            <ul role="log" aria-live="polite" className="flex-1 min-h-0 overflow-hidden px-[1vw] py-[0.8vh] flex flex-col justify-start gap-[0.4vh]">
              {events.length === 0 && (
                <li className="px-[0.6vw] py-[1vh] text-white/60 text-[min(2.2vw,3.6vh)]">Nothing yet.</li>
              )}
              {events.map((ev, i) => {
                const color = eventColor(ev.type);
                const ts = Date.parse(ev.ts);
                const newest = i === 0;
                return (
                  <motion.li
                    key={ev.id}
                    layout={!reduceMotion}
                    initial={reduceMotion ? false : { opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.35, ease: "easeOut" }}
                    className={`relative flex items-center gap-[1vw] px-[0.8vw] py-[0.7vh] rounded-lg ${
                      newest ? "bg-white/[0.06] border border-white/10" : "border border-transparent"
                    }`}
                  >
                    {newest && (
                      <span aria-hidden className="absolute left-0 top-[20%] bottom-[20%] w-[0.35vh] min-w-[3px] rounded-full bg-[#39FF14] shadow-[0_0_10px_rgba(57,255,20,0.7)]" />
                    )}
                    {ev.type === "bust" ? (
                      <Skull className={`h-[min(2.4vw,4vh)] w-[min(2.4vw,4vh)] shrink-0 ${color}`} />
                    ) : (
                      <span aria-hidden className={`shrink-0 w-[2ch] text-center font-black text-[min(2.4vw,4vh)] ${color}`}>
                        {ev.type === "rebuy" ? "+" : ev.type === "buyin" || ev.type === "join" ? symbolHere() : ev.type === "level" ? "▲" : ev.type === "undo" ? "↩" : ev.type === "hand" ? "★" : "·"}
                      </span>
                    )}
                    <p className={`flex-1 min-w-0 line-clamp-2 leading-tight font-bold text-[min(2vw,3.4vh)] ${newest ? "text-white" : "text-white/70"}`}>
                      {ev.type === "level" ? ev.label : trimPennies(ev.label)}
                    </p>
                    <span className={`font-mono shrink-0 text-[min(1.6vw,2.6vh)] ${newest ? "text-[#39FF14]/80" : "text-white/60"}`}>
                      {clockTime(ts)}
                    </span>
                  </motion.li>
                );
              })}
            </ul>
          </motion.section>
        </div>
      </div>
      <Crawl items={crawl} />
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
