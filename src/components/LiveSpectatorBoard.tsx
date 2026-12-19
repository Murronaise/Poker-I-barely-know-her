"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowUp,
  BookOpen,
  ChevronRight,
  Coins,
  Eye,
  Pause,
  Play,
  Skull,
  Users,
  Wallet,
  Repeat,
} from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { SpectatorSeating } from "@/components/host-tools/SeatDraw";
import SoundControl from "@/components/SoundControl";
import ChipRequestSheet from "@/components/ChipRequestSheet";
import SideBets from "@/components/SideBets";
import { DEFAULT_CHIP_SET } from "@/lib/chip-count";
import { playSound, preloadSounds, type SoundCue } from "@/lib/sound-pack";
import {
  spectatorTimeLeft,
  summarizeSnapshot,
  useLiveGameFeed,
  type SpectatorPlayer,
} from "@/lib/live-spectator";
import { formatMoney } from "@/lib/money";
import { isOnBreak, nextLevelText } from "@/lib/blind-schedule";
import { useServerSyncedNow } from "@/lib/use-server-synced-now";

// Read-only view of a running game for players who aren't hosting. Mirrors
// the host's live screen (blind clock, roster, event log) with every control
// removed. Data comes from useLiveGameFeed (Supabase `live_games` +
// Realtime); nothing here writes.

const money = (n: number) => formatMoney(n);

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

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex-1 bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.08)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-4 md:py-6">
      {children}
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
        className="max-w-md mx-auto mt-12 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-6 text-center"
      >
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
      </motion.div>
    </Shell>
  );
}

function StatusPill({ p }: { p: SpectatorPlayer }) {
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
    <span className="text-xs font-black tracking-widest uppercase px-2 py-1 rounded-md bg-white/5 border border-white/10 text-white/50 tabular-nums">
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
};

/**
 * Play a cue for each event that arrives while watching (never for the
 * backlog that's there when the page opens). Uses the same per-device sound
 * setting as everywhere else; phones stay silent until tapped once anyway.
 */
function useSpectatorSounds(events: { id: number; type: string }[] | undefined) {
  const lastSeen = useRef<number | null>(null);
  useEffect(() => {
    preloadSounds(["bust", "rebuy", "buyin", "join", "level", "undo", "drumroll", "seat", "dealer"]);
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
}

export default function LiveSpectatorBoard({ gameId }: { gameId: string }) {
  const feed = useLiveGameFeed(gameId);
  const now = useServerSyncedNow();
  const reduceMotion = useReducedMotion();
  const [showChipRequest, setShowChipRequest] = useState(false);

  const snapshot = feed.status === "live" ? feed.row.state : null;
  const summary = useMemo(() => (snapshot ? summarizeSnapshot(snapshot) : null), [snapshot]);
  useSpectatorSounds(snapshot?.events);

  if (feed.status === "loading") {
    return (
      <Shell>
        <div className="flex items-center justify-center mt-24 gap-3 text-white/50 font-bold tracking-widest uppercase text-sm">
          <span className="h-2 w-2 rounded-full bg-cyan-300/70 animate-pulse" /> Finding the table…
        </div>
      </Shell>
    );
  }
  if (feed.status === "signed-out") {
    return (
      <Notice
        title="Sign in to watch"
        body="Live games are only visible to signed-in players."
        href="/login"
        cta="Sign in"
      />
    );
  }
  if (feed.status === "ended") {
    return (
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
        cta="Dashboard"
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

  const { seconds, running } = spectatorTimeLeft(snapshot, now);
  const maxTime = snapshot.timer.maxTime || 1;
  const fillPct = Math.max(0, Math.min(100, (seconds / maxTime) * 100));
  const lowTime = seconds > 0 && seconds < 60;
  const expired = seconds === 0;
  const { smallBlind, bigBlind, blindLevel } = snapshot.blinds;
  // Blind schedule, when the host set one (older snapshots have none).
  const onBreak = isOnBreak(snapshot.schedule);
  const lastChange = feed.row.updatedAtMs;
  const events = [...snapshot.events].reverse().slice(0, 30);
  const venue = snapshot.meta?.venue;

  const fade = (i: number) =>
    reduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 10 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.35, delay: i * 0.05, ease: "easeOut" as const },
        };

  const stats = [
    { label: "Still in", value: `${summary.inCount} / ${summary.players.length}`, icon: Users },
    { label: "Pot", value: money(summary.pot), icon: Wallet },
    { label: "Rebuys", value: String(summary.rebuys), icon: Repeat },
    { label: "Busts", value: String(summary.busts), icon: Skull },
  ];

  return (
    <Shell>
      {/* Header */}
      <motion.div {...fade(0)} className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" />
            </span>
            <h1 className="text-xl md:text-2xl font-black tracking-widest uppercase truncate">
              Live{venue ? ` · ${venue}` : ""}
            </h1>
          </div>
          <p className="text-xs md:text-sm text-white/40 font-bold tracking-widest uppercase mt-1">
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
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs font-bold tracking-widest uppercase text-white/50"
        >
          <Eye size={12} className="text-cyan-300/80" />
          Watching
          <span
            aria-hidden
            className={`h-1.5 w-1.5 rounded-full ${
              feed.realtime ? "bg-[#39FF14]/80 shadow-[0_0_6px_rgba(57,255,20,0.6)]" : "bg-amber-300/70"
            }`}
          />
          <span className="text-white/50 normal-case tracking-normal font-medium">
            updated {ago(now - lastChange)}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowChipRequest(true)}
          className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-[#39FF14]/10 border border-[#39FF14]/30 text-[#39FF14] text-xs font-bold tracking-widest uppercase hover:bg-[#39FF14]/20 transition-colors"
        >
          <Coins size={13} /> Count your chips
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
          className="w-9 h-9 flex items-center justify-center rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
        />
      </motion.div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,340px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        {/* LEFT: clock, stats, events */}
        <div className="flex flex-col gap-4 min-w-0">
          <motion.div
            {...fade(1)}
            className={`relative overflow-hidden rounded-2xl border-2 ${
              expired ? "border-red-500/60" : lowTime ? "border-yellow-400/60" : "border-white/10"
            }`}
            style={{ minHeight: 220 }}
          >
            <div
              aria-hidden
              className={`absolute inset-x-0 bottom-0 transition-[height] duration-1000 ease-linear pointer-events-none ${
                expired ? "bg-red-500/20" : lowTime ? "bg-yellow-400/[0.18]" : "bg-[#39FF14]/15"
              }`}
              style={{ height: `${fillPct}%` }}
            />
            <div className="absolute inset-0 bg-white/5 backdrop-blur-xl pointer-events-none -z-10" />
            <div className="relative z-10 p-5 flex flex-col items-center justify-center min-h-[220px]">
              <div className="absolute top-3 right-3">
                <span
                  className={`inline-flex items-center gap-1 text-xs font-black tracking-widest uppercase px-2 py-1 rounded-md border ${
                    running
                      ? "bg-[#39FF14]/10 border-[#39FF14]/30 text-[#39FF14]"
                      : "bg-white/5 border-white/10 text-white/40"
                  }`}
                >
                  {running ? <Play size={9} /> : <Pause size={9} />}
                  {running ? "Running" : "Paused"}
                </span>
              </div>
              {onBreak ? (
                <p className="text-2xl font-black tracking-[0.3em] uppercase mb-1 pl-[0.3em] text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,0.6)]">
                  Break
                </p>
              ) : (
                <p className="text-white/50 font-bold tracking-widest uppercase text-xs mb-1">
                  Level {blindLevel}
                </p>
              )}
              <div
                className={`text-5xl md:text-6xl font-black tracking-tighter drop-shadow-lg tabular-nums mb-1 ${
                  expired ? "text-red-500" : lowTime ? "text-yellow-300" : "text-white"
                }`}
              >
                {clock(seconds)}
              </div>
              <p className="text-lg font-black text-cyan-300 tracking-widest tabular-nums">
                {money(smallBlind)} / {money(bigBlind)}
              </p>
              <p className="text-xs font-bold tracking-widest text-white/40 uppercase mt-1 flex items-center gap-1">
                <ArrowUp size={9} className="text-cyan-400/70" />
                Next: {nextLevelText(snapshot.schedule, smallBlind, bigBlind, money)}
              </p>
            </div>
          </motion.div>

          <motion.div {...fade(2)} className="grid grid-cols-2 gap-2">
            {stats.map((s) => (
              <div
                key={s.label}
                className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-xl px-3 py-2.5 min-w-0"
              >
                <p className="flex items-center gap-1.5 text-xs font-black tracking-widest uppercase text-white/40">
                  <s.icon size={11} className="text-cyan-300/70" /> {s.label}
                </p>
                <p className="text-lg md:text-xl font-black tabular-nums truncate">{s.value}</p>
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
              <h2 className="text-base md:text-lg font-black tracking-widest uppercase text-white/70">Events</h2>
              <span className="text-xs font-mono text-white/50">{snapshot.events.length}</span>
            </div>
            <div role="log" aria-live="polite" aria-label="Game events" className="overflow-auto p-2 flex flex-col gap-1">
              {events.map((ev) => {
                const color =
                  ev.type === "rebuy" || ev.type === "buyin"
                    ? "text-[#39FF14]"
                    : ev.type === "bust"
                      ? "text-red-400"
                      : ev.type === "level" || ev.type === "exchange"
                        ? "text-cyan-400"
                        : ev.type === "undo"
                          ? "text-yellow-400"
                          : "text-white/40";
                const icon =
                  ev.type === "rebuy" ? "+" : ev.type === "buyin" ? "£" : ev.type === "bust" ? "✕" : ev.type === "level" ? "▲" : ev.type === "undo" ? "↩" : ev.type === "seats" ? "◎" : ev.type === "exchange" ? "⇄" : "·";
                const ts = Date.parse(ev.ts);
                return (
                  <div key={ev.id} className="flex items-start gap-2 px-2 py-1.5 rounded-lg">
                    <span className={`text-sm font-black ${color} shrink-0 w-4 text-center`}>{icon}</span>
                    <p className="flex-1 min-w-0 text-sm text-white/70 truncate">{ev.label}</p>
                    <span className="text-xs font-mono text-white/50 shrink-0">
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
            <h2 className="text-base md:text-lg font-black tracking-widest uppercase text-white/70">Table</h2>
            <span className="text-xs font-bold tracking-widest uppercase text-white/50">Buy-ins</span>
          </div>
          <ul className="divide-y divide-white/5">
            {summary.players.map((p) => (
              <motion.li
                key={p.name}
                layout={!reduceMotion}
                className={`flex items-center gap-3 px-4 py-3 ${p.status === "in" ? "" : "opacity-60"}`}
              >
                <PlayerAvatar
                  name={p.name}
                  avatarUrl={p.avatarUrl}
                  size={40}
                  className="rounded-full border border-white/10 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-base font-bold truncate">{p.name}</p>
                  <p className="text-xs text-white/40 tabular-nums">
                    {p.rebuys === 0 ? "No rebuys" : p.rebuys === 1 ? "1 rebuy" : `${p.rebuys} rebuys`}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <span className="text-base md:text-lg font-black tabular-nums text-white">{money(p.buyIn)}</span>
                  <StatusPill p={p} />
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
    </Shell>
  );
}
