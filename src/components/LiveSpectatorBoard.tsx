"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUp,
  BookOpen,
  ChevronRight,
  Coins,
  Eye,
  Pause,
  Play,
  Radio,
  Skull,
  Spade,
  Users,
  Wallet,
  Repeat,
} from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { SpectatorSeating } from "@/components/host-tools/SeatDraw";
import SoundControl from "@/components/SoundControl";
import ChipRequestSheet from "@/components/ChipRequestSheet";
import { rebuyPresetsFor } from "@/app/games/[id]/_live/types";
import { rebuyAskFor } from "@/lib/chip-requests";
import { useMyIdentity } from "@/lib/my-identity";
import Picture from "@/components/Picture";
import SideBets from "@/components/SideBets";
import HandHelperSheet from "@/app/games/[id]/_live/HandHelperSheet";
import { createHandHelperDraft, type HandHelperState } from "@/app/games/[id]/_live/handHelper";
import { DEFAULT_CHIP_SET } from "@/lib/chip-count";
import { newestFirst } from "@/lib/live-game-store";
import { playSound, preloadSounds, type SoundCue } from "@/lib/sound-pack";
import {
  spectatorTimeLeft,
  summarizeSnapshot,
  amountWords,
  useLiveGameFeed,
  type SpectatorPlayer,
} from "@/lib/live-spectator";
import { isOnBreak, nextLevelText } from "@/lib/blind-schedule";
import { wonWords } from "@/lib/winner-words";
import { useNightResult } from "@/lib/use-night-result";
import { useServerSyncedNow } from "@/lib/use-server-synced-now";
import { useWearLook } from "@/lib/use-festive";

// Read-only view of a running game for players who aren't hosting. Mirrors
// the host's live screen (blind clock, roster, event log) with every control
// removed. Data comes from useLiveGameFeed (Supabase `live_games` +
// Realtime); nothing here writes.


const clock = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
};

const hhmm = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

function duration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 60_000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${m.toString().padStart(2, "0")}m` : `${m}m`;
}

function ago(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  return `${Math.floor(m / 60)}h ${m % 60}m ago`;
}

// Styled as a sports broadcast: an ON AIR bug, a scoreboard blind clock with
// ghost LED segments, a crawl of the latest events and a "wire" event log.

// Faint CRT scanlines laid over the scoreboard.
const SCANLINES =
  "pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(255,255,255,0.03)_0px,rgba(255,255,255,0.03)_1px,transparent_1px,transparent_4px)]";

/** Test-card colour bars for the "stand by" screens, in the app palette. */
const BARS = ["bg-white/70", "bg-[#39FF14]/80", "bg-cyan-300/80", "bg-amber-300/80", "bg-fuchsia-400/70", "bg-red-500/80", "bg-white/20"];

function ColourBars({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`flex ${className}`}>
      {BARS.map((b) => (
        <span key={b} className={`flex-1 ${b}`} />
      ))}
    </div>
  );
}

/** Broadcast "ON AIR" bug. Off air (grey, no pulse) on the status screens. */
function OnAirBug({ live }: { live: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 shrink-0 rounded-md border px-2 py-1 text-xs font-black uppercase tracking-[0.12em] leading-none ${
        live
          ? "border-red-500/70 bg-red-600/90 text-white shadow-[0_0_16px_rgba(239,68,68,0.45)]"
          : "border-white/15 bg-white/5 text-white/60"
      }`}
    >
      <span className="relative flex h-1.5 w-1.5" aria-hidden>
        {live && (
          <span className="motion-safe:animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
        )}
        <span className={`relative inline-flex h-full w-full rounded-full ${live ? "bg-white" : "bg-white/40"}`} />
      </span>
      {live ? "On air" : "Off air"}
    </span>
  );
}

/** Crawl of recent events, like a news ticker. Static when motion is reduced. */
function Crawl({ items, reduceMotion }: { items: { key: string; text: string; tone: string }[]; reduceMotion: boolean }) {
  if (items.length === 0) return null;
  const row = (dup: boolean) =>
    items.map((it) => (
      <span key={`${dup ? "b" : "a"}-${it.key}`} className="inline-flex items-center gap-3 pr-3">
        <span className={`font-bold ${it.tone}`}>{it.text}</span>
        <span className="text-[#39FF14]/60 text-[9px]">◆</span>
      </span>
    ));
  return (
    <div
      aria-hidden
      className="flex items-stretch h-8 rounded-lg overflow-hidden border border-white/10 bg-black/40 backdrop-blur-xl text-xs"
    >
      <span className="shrink-0 flex items-center px-2.5 bg-[#39FF14] text-[#0E1117] text-xs font-black uppercase tracking-[0.12em]">
        Wire
      </span>
      <div className="relative flex-1 min-w-0 overflow-hidden flex items-center [mask-image:linear-gradient(90deg,transparent,black_5%,black_95%,transparent)]">
        {reduceMotion ? (
          <div className="whitespace-nowrap pl-3">{row(false)}</div>
        ) : (
          <motion.div
            className="flex w-max whitespace-nowrap pl-3"
            animate={{ x: ["0%", "-50%"] }}
            transition={{ duration: Math.max(18, items.length * 6), ease: "linear", repeat: Infinity }}
          >
            {row(false)}
            {row(true)}
          </motion.div>
        )}
      </div>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="table-room relative flex-1 text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-4 md:py-6">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,_rgba(34,211,238,0.06)_0%,_transparent_55%)]"
      />
      <div className="relative">{children}</div>
    </div>
  );
}

function Notice({
  title,
  body,
  href,
  cta,
}: {
  title: string;
  body: string;
  href?: string;
  cta?: string;
}) {
  return (
    <Shell>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="relative max-w-md mx-auto mt-12 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden text-center"
      >
        <ColourBars className="h-2.5" />
        <div aria-hidden className={SCANLINES} />
        <div className="relative p-6">
          <div className="flex items-center justify-center gap-2 mb-3">
            <OnAirBug live={false} />
            <span className="text-xs font-black uppercase tracking-[0.16em] text-white/50">Please stand by</span>
          </div>
          <h1 className="text-xl font-black tracking-widest uppercase mb-2">{title}</h1>
          <p className="text-white/60 text-base mb-5">{body}</p>
          {href && cta && (
            <Link
              href={href}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#39FF14]/40 bg-[#39FF14]/10 text-[#39FF14] font-bold tracking-widest uppercase text-sm hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] transition-all"
            >
              {cta} <ChevronRight size={14} />
            </Link>
          )}
        </div>
      </motion.div>
    </Shell>
  );
}

function StatusPill({ p, money }: { p: SpectatorPlayer; money: (n: number) => string }) {
  if (p.status === "in") {
    return (
      <span className="text-xs font-black tracking-widest uppercase px-2 py-1 rounded-md bg-[#39FF14]/10 border border-[#39FF14]/30 text-[#39FF14]">
        In
      </span>
    );
  }
  if (p.status === "busted") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-black tracking-widest uppercase px-2 py-1 rounded-md bg-red-500/10 border border-red-500/30 text-red-400">
        <Skull size={10} /> Bust
      </span>
    );
  }
  return (
    <span className="text-xs font-black tracking-widest uppercase px-2 py-1 rounded-md bg-white/5 border border-white/10 text-white/60 tabular-nums">
      Out {money(p.cashOut ?? 0)}
    </span>
  );
}

// Spectator sound cues for what the host just did. The seat draw plays its
// own soundtrack (SpectatorSeating), and "start" is history by the time
// anyone is watching.
const EVENT_CUES: Partial<Record<string, SoundCue>> = {
  bust: "bust",
  rebuy: "rebuy",
  buyin: "buyin",
  join: "join",
  level: "level",
  undo: "undo",
  exchange: "rebuy",
  hand: "balanced",
};

/**
 * Play a cue for each event that arrives while watching (never for the
 * backlog that's there when the page opens). Uses the same per-device sound
 * setting as everywhere else; phones stay silent until tapped once anyway.
 */
function useSpectatorSounds(events: { id: number; type: string }[] | undefined) {
  const lastSeen = useRef<number | null>(null);
  useEffect(() => {
    preloadSounds(["bust", "rebuy", "buyin", "join", "level", "undo", "drumroll", "seat", "dealer", "balanced"]);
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
    lastSeen.current = Math.max(lastSeen.current, maxId);
  }, [events]);
}

export default function LiveSpectatorBoard({ gameId }: { gameId: string }) {
  const feed = useLiveGameFeed(gameId);
  const result = useNightResult(gameId, feed.status === "ended");
  const now = useServerSyncedNow();
  const reduceMotion = useReducedMotion();
  const [showChipRequest, setShowChipRequest] = useState(false);
  const [showRebuy, setShowRebuy] = useState(false);
  const me = useMyIdentity();
  // Your own cards: held here only, so closing the helper mid-hand doesn't lose
  // them. They never leave this phone, so never save or send them.
  const [showHandHelper, setShowHandHelper] = useState(false);
  const [handHelperDraft, setHandHelperDraft] = useState<HandHelperState>(createHandHelperDraft);

  const snapshot = feed.status === "live" ? feed.row.state : null;
  const summary = useMemo(() => (snapshot ? summarizeSnapshot(snapshot) : null), [snapshot]);
  useSpectatorSounds(snapshot?.events);
  // The felt and card backs the host picked.
  useWearLook(snapshot ? snapshot.look : null);

  if (feed.status === "loading") {
    return (
      <Shell>
        <div className="max-w-xs mx-auto mt-24 flex flex-col items-center gap-3">
          <ColourBars className="h-1.5 w-full rounded-full overflow-hidden opacity-70 motion-safe:animate-pulse" />
          <div className="flex items-center gap-3 text-white/60 font-bold tracking-widest uppercase text-sm">
            <span className="h-2 w-2 rounded-full bg-cyan-300/70 animate-pulse" /> Finding the table…
          </div>
        </div>
      </Shell>
    );
  }
  if (feed.status === "signed-out") {
    return (
      <Notice
        title="Log in to watch"
        body="Live games are only visible to players who are logged in."
        href={`/login?next=${encodeURIComponent(`/games/${gameId}/watch`)}`}
        cta="Log in"
      />
    );
  }
  if (feed.status === "ended") {
    return result ? (
      <Shell>
        <div className="rise-in mx-auto mt-6 flex max-w-md flex-col items-center px-4 text-center">
          <span className="relative block h-44 w-44">
            <span aria-hidden className="absolute -inset-8 bg-[radial-gradient(circle,_rgba(250,204,21,0.2)_0%,_transparent_65%)]" />
            <Picture name="cup" eager className="absolute inset-0 h-full w-full object-contain drop-shadow-[0_12px_24px_rgba(0,0,0,0.6)]" />
          </span>
          <h1 className="mt-5 text-balance text-3xl font-black leading-tight tracking-tight">{wonWords(result.winners)}</h1>
          <p className="mt-2 text-4xl font-black leading-none tabular-nums text-[#39FF14] drop-shadow-[0_0_16px_rgba(57,255,20,0.4)]">
            {result.won}
          </p>
          <Link
            href={result.href}
            className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#39FF14] px-6 text-base font-black text-[#0E1117] shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-shadow hover:shadow-[0_0_28px_rgba(57,255,20,0.6)]"
          >
            See everyone&apos;s results <ChevronRight size={18} aria-hidden="true" />
          </Link>
        </div>
      </Shell>
    ) : (
      <Notice
        title="Game over"
        body="The host has ended this game. The final results are in."
        href={`/games/history/${gameId}`}
        cta="See results"
      />
    );
  }
  if (feed.status === "missing") {
    return (
      <Notice
        title="No live game"
        body="This game isn't running right now. It may not have started yet, or the host discarded it."
        href="/"
        cta="Home"
      />
    );
  }
  if (feed.status === "error" || !snapshot || !summary) {
    return (
      <Notice
        title="Can't reach the table"
        body="Couldn't load the live game. It'll keep trying; check your connection."
      />
    );
  }

  const forPoints = !!snapshot.points;
  const money = amountWords(snapshot);
  const { seconds, running } = spectatorTimeLeft(snapshot, now);
  const maxTime = snapshot.timer.maxTime || 1;
  const fillPct = Math.max(0, Math.min(100, (seconds / maxTime) * 100));
  const lowTime = seconds > 0 && seconds < 60;
  const expired = seconds === 0;
  const { smallBlind, bigBlind, blindLevel } = snapshot.blinds;
  // Blind schedule, when the host set one (older snapshots have none).
  const onBreak = isOnBreak(snapshot.schedule);
  const lastChange = feed.row.updatedAtMs;
  const events = newestFirst(snapshot.events).slice(0, 30);
  const venue = snapshot.meta?.venue;
  // Only for someone who's playing tonight and hasn't cashed out.
  const canRebuy =
    !forPoints && !!me?.playerName && ["playing", "bust"].includes(rebuyAskFor(snapshot.players, me.playerName).state);

  const fade = (i: number) =>
    reduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 10 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.35, delay: i * 0.05, ease: "easeOut" as const },
        };

  const stats = [
    { label: "Still in", value: `${summary.inCount} / ${summary.players.length}`, icon: Users, tone: "text-white" },
    { label: forPoints ? "Chips" : "Pot", value: money(summary.pot), icon: Wallet, tone: "text-cyan-300 drop-shadow-[0_0_10px_rgba(34,211,238,0.35)]" },
    { label: forPoints ? "Extra stacks" : "Rebuys", value: String(summary.rebuys), icon: Repeat, tone: "text-white" },
    { label: "Busts", value: String(summary.busts), icon: Skull, tone: "text-white" },
  ];

  const eventColor = (type: string) =>
    type === "rebuy" || type === "buyin"
      ? "text-[#39FF14]"
      : type === "bust"
        ? "text-red-400"
        : type === "level" || type === "exchange"
          ? "text-cyan-400"
          : type === "undo"
            ? "text-yellow-400"
            : type === "hand"
              ? "text-amber-300"
              : "text-white/55";

  const crawl = events.slice(0, 5).map((ev) => ({ key: String(ev.id), text: ev.label, tone: eventColor(ev.type) }));
  const clockText = clock(seconds);

  return (
    <Shell>
      {/* Header */}
      <motion.div {...fade(0)} className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <OnAirBug live />
            <h1 className="text-xl md:text-2xl font-black tracking-widest uppercase truncate">
              Live{venue ? ` · ${venue}` : ""}
            </h1>
          </div>
          <p className="text-xs md:text-sm text-white/55 font-bold tracking-widest uppercase mt-1.5">
            {summary.startedAtMs
              ? `Started ${hhmm(summary.startedAtMs)} · ${duration(now - summary.startedAtMs)} in`
              : "In progress"}
          </p>
        </div>
        <div
          role="status"
          title={
            feed.realtime
              ? "Connected: changes appear as the host makes them"
              : "Live updates are unavailable, so this page checks every few seconds"
          }
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/30 backdrop-blur-xl border border-white/10 text-xs font-bold tracking-widest uppercase text-white/60"
        >
          <Eye size={12} className="text-cyan-300/80" />
          Watching
          <span
            aria-hidden
            className={`h-1.5 w-1.5 rounded-full ${
              feed.realtime ? "bg-[#39FF14]/80 shadow-[0_0_6px_rgba(57,255,20,0.6)]" : "bg-amber-300/70"
            }`}
          />
          <span className="text-white/60 normal-case tracking-normal font-medium">
            updated {ago(now - lastChange)}
          </span>
        </div>
        {!forPoints && <button
          type="button"
          onClick={() => setShowChipRequest(true)}
          className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-[#39FF14]/10 border border-[#39FF14]/30 text-[#39FF14] text-xs font-bold tracking-widest uppercase hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] transition-all"
        >
          <Coins size={13} /> Count chips
        </button>}
        {canRebuy && (
          <button
            type="button"
            onClick={() => setShowRebuy(true)}
            className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-[#39FF14]/10 border border-[#39FF14]/30 text-[#39FF14] text-xs font-bold tracking-widest uppercase hover:bg-[#39FF14]/20 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)] transition-all"
          >
            <Repeat size={13} /> Ask for a rebuy
          </button>
        )}
        <button
          type="button"
          onClick={() => setShowHandHelper(true)}
          title="Check your hand privately. Your cards never leave this phone"
          className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-white/5 border border-white/10 text-white/70 text-xs font-bold tracking-widest uppercase hover:bg-white/10 hover:text-white transition-colors"
        >
          <Spade size={13} className="text-[#39FF14]" /> Hand Helper
        </button>
        <Link
          href="/how-it-works#omaha-rules"
          title="Settle an argument: how Omaha's rules actually work"
          className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-white/5 border border-white/10 text-white/70 text-xs font-bold tracking-widest uppercase hover:bg-white/10 hover:text-white transition-colors"
        >
          <BookOpen size={13} /> Rules
        </Link>
        <SoundControl
          side="bottom"
          className="w-9 h-9 flex items-center justify-center rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 hover:border-cyan-300/40 transition-colors"
        />
      </motion.div>

      {/* Crawl of the latest events */}
      {crawl.length > 0 && (
        <motion.div {...fade(1)} className="mb-4">
          <Crawl items={crawl} reduceMotion={!!reduceMotion} />
        </motion.div>
      )}

      <div className="grid gap-4 md:grid-cols-[minmax(0,340px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* LEFT: clock, stats, events */}
        <div className="flex flex-col gap-4 min-w-0">
          <motion.div
            {...fade(1)}
            data-clock={expired ? "out" : lowTime ? "low" : undefined}
            className={`table-cloth table-rail relative overflow-hidden rounded-2xl border-[3px] ${
              expired ? "border-red-500/60" : lowTime ? "border-yellow-400/60" : ""
            }`}
            style={{ minHeight: 220 }}
          >
            <div
              aria-hidden
              className="clock-drain absolute inset-x-0 bottom-0 transition-[height] duration-1000 ease-linear pointer-events-none"
              style={{ height: `${expired ? 100 : fillPct}%` }}
            />
            <div aria-hidden className={SCANLINES} />
            <div className="relative z-10 px-5 pt-4 pb-5 flex flex-col items-center justify-center min-h-[220px]">
              <div aria-hidden className="clock-plate absolute inset-[9px] -z-10 rounded-xl" />
              <div className="w-full flex items-center justify-between mb-3">
                {onBreak ? (
                  <span className="text-xl font-black tracking-[0.3em] uppercase pl-[0.3em] text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.6)]">
                    Break
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2 py-1 text-xs font-black tracking-[0.25em] uppercase text-white/60">
                    Level <span className="text-white tabular-nums">{blindLevel}</span>
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 text-xs font-black tracking-widest uppercase px-2 py-1 rounded-md border ${
                    running
                      ? "bg-[#39FF14]/10 border-[#39FF14]/30 text-[#39FF14]"
                      : "bg-white/5 border-white/10 text-white/55"
                  }`}
                >
                  {running ? <Play size={9} /> : <Pause size={9} />}
                  {running ? "Running" : "Paused"}
                </span>
              </div>
              {/* Scoreboard digits over faint unlit "88:88" segments. */}
              <div
                className={`mb-3 text-6xl md:text-7xl font-black leading-none drop-shadow-lg tabular-nums ${
                  expired ? "text-red-500" : lowTime ? "text-yellow-300" : "text-white"
                }`}
              >
                <span className="sr-only">{clockText}</span>
                <span aria-hidden className="inline-flex select-none">
                  {[...clockText].map((ch, i) =>
                    /\d/.test(ch) ? (
                      <span key={i} className="relative inline-block w-[0.64em] text-center">
                        <span className="absolute inset-0 text-white/[0.05]">8</span>
                        <span className="relative">{ch}</span>
                      </span>
                    ) : (
                      <span key={i} className="inline-block w-[0.3em] text-center">
                        {ch}
                      </span>
                    ),
                  )}
                </span>
              </div>
              {/* Blinds scorebug: small | big. */}
              <div className="flex items-stretch rounded-xl border border-cyan-300/25 bg-[#050709]/66 shadow-[0_0_20px_rgba(34,211,238,0.12)] overflow-hidden">
                {[
                  { label: "Small", value: smallBlind },
                  { label: "Big", value: bigBlind },
                ].map((b, i) => (
                  <div
                    key={b.label}
                    className={`flex flex-col items-center px-4 py-1.5 min-w-[5.5rem] ${i > 0 ? "border-l border-cyan-300/20" : ""}`}
                  >
                    <span className="text-xs font-black uppercase tracking-widest text-cyan-300/75">{b.label}</span>
                    <span className="text-lg md:text-xl font-black text-cyan-300 tracking-wider tabular-nums leading-tight">
                      {money(b.value)}
                    </span>
                  </div>
                ))}
              </div>
              <p className="text-xs font-bold tracking-widest text-white/75 uppercase mt-2 flex items-center gap-1">
                <ArrowUp size={9} className="text-cyan-400/70" />
                Next: {nextLevelText(snapshot.schedule, smallBlind, bigBlind, money)}
              </p>
            </div>
          </motion.div>

          {/* Scoreboard strip */}
          <motion.div
            {...fade(2)}
            className="grid grid-cols-2 gap-px rounded-xl overflow-hidden border border-white/10 bg-white/10"
          >
            {stats.map((s) => (
              <div key={s.label} className="bg-[#0E1117]/85 backdrop-blur-xl px-3 py-2.5 min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-black tracking-widest uppercase text-white/55">
                  <s.icon size={11} className="text-cyan-300/70" /> {s.label}
                </p>
                <p className={`text-lg md:text-xl font-black tabular-nums truncate ${s.tone}`}>{s.value}</p>
              </div>
            ))}
          </motion.div>

          {snapshot.seating && (
            <motion.div {...fade(3)}>
              <SpectatorSeating draw={snapshot.seating} players={snapshot.players} />
            </motion.div>
          )}

          {/* R6: informal side-bets. Self-contained card; works before the game is saved. */}
          <motion.div {...fade(3)}>
            <SideBets gameId={gameId} mode="live" />
          </motion.div>

          <motion.div
            {...fade(3)}
            className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden flex flex-col max-h-[320px]"
          >
            <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between shrink-0">
              <h2 className="flex items-center gap-2 text-base md:text-lg font-black tracking-widest uppercase text-white/70">
                <Radio size={15} className="text-cyan-300/80" /> The wire
              </h2>
              <span className="text-xs font-mono text-white/60">{snapshot.events.length}</span>
            </div>
            <div role="log" aria-live="polite" aria-label="Game events" className="overflow-auto p-2 flex flex-col gap-1">
              {events.map((ev, i) => {
                const color = eventColor(ev.type);
                const icon =
                  ev.type === "rebuy" ? "+" : ev.type === "buyin" ? "£" : ev.type === "bust" ? "✕" : ev.type === "level" ? "▲" : ev.type === "undo" ? "↩" : ev.type === "seats" ? "◎" : ev.type === "exchange" ? "⇄" : ev.type === "hand" ? "★" : "·";
                const ts = Date.parse(ev.ts);
                const newest = i === 0;
                return (
                  <div
                    key={ev.id}
                    className={`relative flex items-start gap-2 px-2 py-1.5 rounded-lg ${
                      newest ? "bg-white/[0.06] border border-white/10" : "border border-transparent"
                    }`}
                  >
                    {newest && (
                      <span aria-hidden className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-[#39FF14] shadow-[0_0_8px_rgba(57,255,20,0.7)]" />
                    )}
                    <span className={`text-sm font-black ${color} shrink-0 w-4 text-center`}>{icon}</span>
                    <p className={`flex-1 min-w-0 text-sm ${newest ? "text-white font-bold" : "text-white/70"}`}>{ev.label}</p>
                    {newest && (
                      <span className="shrink-0 self-center rounded bg-red-600/90 px-1.5 py-0.5 text-xs font-black uppercase tracking-wide text-white">
                        Just in
                      </span>
                    )}
                    <span className="text-xs font-mono text-white/60 shrink-0">
                      {Number.isFinite(ts) ? hhmm(ts) : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>

        {/* RIGHT: roster */}
        <motion.div
          {...fade(2)}
          className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden min-w-0 self-start w-full"
        >
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base md:text-lg font-black tracking-widest uppercase text-white/70">
              Line-up
              <span className="rounded-md border border-white/10 bg-white/5 px-1.5 py-0.5 text-xs font-mono font-bold tracking-normal text-white/60">
                {summary.players.length}
              </span>
            </h2>
            <span className="text-xs font-bold tracking-widest uppercase text-white/60">Buy-ins</span>
          </div>
          <ul className="divide-y divide-white/5">
            {summary.players.map((p) => (
              <motion.li
                key={p.name}
                layout={!reduceMotion}
                className={`relative flex items-center gap-3 px-4 py-3 ${p.status === "in" ? "" : "opacity-60"}`}
              >
                <span
                  aria-hidden
                  className={`absolute left-0 top-2 bottom-2 w-[3px] rounded-full ${
                    p.status === "in"
                      ? "bg-[#39FF14]/80 shadow-[0_0_8px_rgba(57,255,20,0.5)]"
                      : p.status === "busted"
                        ? "bg-red-500/60"
                        : "bg-white/20"
                  }`}
                />
                <PlayerAvatar
                  name={p.name}
                  avatarUrl={p.avatarUrl}
                  size={40}
                  className="rounded-full border border-white/10 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-base font-bold truncate">{p.name}</p>
                  <p className="text-xs text-white/55 tabular-nums">
                    {forPoints
                      ? p.rebuys === 0 ? "One stack" : `${p.rebuys + 1} stacks`
                      : p.rebuys === 0 ? "No rebuys" : p.rebuys === 1 ? "1 rebuy" : `${p.rebuys} rebuys`}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className="text-base md:text-lg font-black tabular-nums text-white">{money(p.buyIn)}</span>
                  <StatusPill p={p} money={money} />
                </div>
              </motion.li>
            ))}
          </ul>
        </motion.div>
      </div>

      {showChipRequest && (
        <ChipRequestSheet
          gameId={gameId}
          chipSet={snapshot.chips?.set ?? DEFAULT_CHIP_SET}
          onClose={() => setShowChipRequest(false)}
        />
      )}
      {showRebuy && (
        <ChipRequestSheet
          gameId={gameId}
          chipSet={snapshot.chips?.set ?? DEFAULT_CHIP_SET}
          rebuyAmounts={rebuyPresetsFor(snapshot.meta?.defaultBuyIn ?? 0)}
          onClose={() => setShowRebuy(false)}
        />
      )}

      <AnimatePresence>
        {showHandHelper && (
          <HandHelperSheet
            draft={handHelperDraft}
            onDraftChange={setHandHelperDraft}
            playersIn={summary.inCount}
            onClose={() => setShowHandHelper(false)}
          />
        )}
      </AnimatePresence>
    </Shell>
  );
}
