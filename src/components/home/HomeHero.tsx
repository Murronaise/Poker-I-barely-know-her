"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Calendar, CalendarPlus, ChevronRight, Eye, Plus } from "lucide-react";
import { useResumableLiveGameId } from "@/lib/live-games-db";
import { useWatchableLiveGameId } from "@/lib/live-spectator";
import { useIsAdmin } from "@/lib/use-is-admin";
import { Skeleton } from "@/components/Skeleton";
import PlayerAvatar from "@/components/PlayerAvatar";
import { useNextGame } from "./use-next-game";
import { CONSOLE_PANEL, ConsoleRail, ConsoleTag, ConsoleTile } from "./console-kit";

/** Overlapping face stack for yes-voters, matching AdminHomeCards' GameCard. */
function VoterStack({ voters }: { voters: { userId: string; name: string; avatarUrl: string | null }[] }) {
  if (voters.length === 0) return null;
  const shown = voters.slice(0, 4);
  const overflow = voters.length - shown.length;
  return (
    <span className="flex -space-x-1.5 shrink-0">
      {shown.map((v) => (
        <PlayerAvatar
          key={v.userId}
          name={v.name}
          avatarUrl={v.avatarUrl}
          size={18}
          className="rounded-full border border-[#0E1117]"
        />
      ))}
      {overflow > 0 && (
        <span className="size-[18px] rounded-full bg-white/10 border border-[#0E1117] flex items-center justify-center text-[10px] font-bold text-white/60 shrink-0">
          +{overflow}
        </span>
      )}
    </span>
  );
}

const CARD = `group ${CONSOLE_PANEL} flex items-center gap-3 md:gap-4 pl-4 pr-3 md:px-5 py-3.5 md:py-4 transition-all`;

/** Small date readout for the tile: "SAT" over "21". */
function dateParts(iso: string): { dow: string; day: string; weekday: string } {
  const d = new Date(iso + "T00:00:00");
  return {
    dow: d.toLocaleDateString("en-GB", { weekday: "short" }),
    day: String(d.getDate()),
    weekday: d.toLocaleDateString("en-GB", { weekday: "long" }),
  };
}

function monthShort(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { month: "short" });
}

/** Right-hand call to action, shared by every state. */
function Cta({ children, tone = "text-white/80" }: { children: React.ReactNode; tone?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 font-mono text-[11px] md:text-xs font-bold tracking-[0.16em] uppercase shrink-0 ${tone}`}
    >
      {children}
      <ChevronRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
    </span>
  );
}

function formatDay(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

function formatTime(t: string): string {
  const [h, m] = t.split(":");
  return h && m ? `${h}:${m}` : "";
}

/**
 * "Happening now / next" hero. Exactly one state renders: live game (join or
 * watch), the next confirmed date, an open poll to vote on, or a quiet "no
 * game planned". Replaces the separate LiveWatchBanner / PollBanner on the
 * home page so the same message is never shown twice.
 */
export default function HomeHero() {
  const resumableId = useResumableLiveGameId();
  const watchableId = useWatchableLiveGameId();
  const isAdmin = useIsAdmin();
  const { loading, next } = useNextGame();

  const liveHref = resumableId
    ? `/games/${resumableId}`
    : watchableId
      ? `/games/${watchableId}/watch`
      : null;
  const isHost = !!resumableId;

  let body: React.ReactNode;
  if (liveHref) {
    body = (
      <Link
        href={liveHref}
        className={`${CARD} border-red-500/40 bg-red-500/10 hover:border-red-500/70 hover:bg-red-500/15 hover:shadow-[0_0_24px_rgba(239,68,68,0.3)]`}
      >
        <ConsoleRail tone="red" />
        <ConsoleTile tone="red">
          <span className="relative flex h-3 w-3" aria-hidden>
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
          </span>
          <span className="mt-1 font-mono text-[10px] font-bold tracking-[0.2em] text-red-400" aria-hidden>
            LIVE
          </span>
        </ConsoleTile>
        <div className="flex-1 min-w-0">
          <ConsoleTag tone="red">On air</ConsoleTag>
          <p className="mt-1 text-base md:text-lg font-black tracking-widest uppercase text-red-400 truncate">
            {isHost ? "Join live game" : "Game on now"}
          </p>
          <p className="text-xs md:text-sm text-white/60 truncate">
            {isHost ? "Pick up where you left off." : "Stacks, rebuys, busts and the blind clock, live."}
          </p>
        </div>
        <Cta>
          {!isHost && <Eye size={14} aria-hidden="true" />}
          {isHost ? "Join" : "Watch"}
        </Cta>
      </Link>
    );
  } else if (loading) {
    body = <Skeleton className="h-[76px] md:h-[84px] w-full rounded-2xl" />;
  } else if (next?.kind === "confirmed") {
    const time = formatTime(next.startTime);
    const href = next.signedIn ? `/games/poll?date=${next.dateIso}` : "/login";
    const done = next.myVote === "yes";
    body = (
      <Link
        href={href}
        className={`${CARD} border-[#39FF14]/40 bg-[#39FF14]/10 hover:border-[#39FF14]/70 hover:shadow-[0_0_20px_rgba(57,255,20,0.3)]`}
      >
        <ConsoleRail tone="green" />
        <ConsoleTile tone="green">
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#39FF14]/80 leading-none" aria-hidden>
            {dateParts(next.dateIso).dow}
          </span>
          <span className="mt-0.5 text-lg md:text-xl font-black tabular-nums leading-none text-[#39FF14] drop-shadow-[0_0_6px_rgba(57,255,20,0.6)]" aria-hidden>
            {dateParts(next.dateIso).day}
          </span>
        </ConsoleTile>
        <div className="flex-1 min-w-0">
          <ConsoleTag tone="green">Next game</ConsoleTag>
          <p className="mt-1 text-base md:text-lg font-black truncate">
            <span className="sr-only">{formatDay(next.dateIso)}</span>
            <span aria-hidden>
              {dateParts(next.dateIso).weekday}
              <span className="hidden sm:inline"> {dateParts(next.dateIso).day} {monthShort(next.dateIso)}</span>
            </span>
            {time ? <span className="text-[#39FF14] tabular-nums">{` · ${time}`}</span> : ""}
          </p>
          <div className="flex items-center gap-2 min-w-0">
            <p className="text-xs md:text-sm text-white/60 truncate">
              {next.label ? `${next.label} · ` : ""}
              {next.yes} in{done ? " · you're in" : ""}
            </p>
            <VoterStack voters={next.voters} />
          </div>
        </div>
        <Cta tone={done ? "text-white/80" : "text-[#39FF14]"}>
          {done ? "Details" : next.signedIn ? "Are you in?" : "Log in"}
        </Cta>
      </Link>
    );
  } else if (next?.kind === "open") {
    body = (
      <Link
        href={next.signedIn ? `/games/poll?date=${next.dateIso}` : "/login"}
        className={`${CARD} border-cyan-400/40 bg-cyan-400/10 hover:border-cyan-400/70 hover:shadow-[0_0_20px_rgba(34,211,238,0.25)]`}
      >
        <ConsoleRail tone="cyan" />
        <ConsoleTile tone="cyan">
          <Calendar size={20} className="text-cyan-400" aria-hidden="true" />
        </ConsoleTile>
        <div className="flex-1 min-w-0">
          <ConsoleTag tone="cyan">Calendar open</ConsoleTag>
          <p className="mt-1 text-base md:text-lg font-black leading-snug">Vote on the next date</p>
          <p className="text-xs md:text-sm text-white/60 truncate">Earliest option: {formatDay(next.dateIso)}</p>
        </div>
        <Cta tone="text-cyan-400">{next.signedIn ? "Vote now" : "Log in"}</Cta>
      </Link>
    );
  } else {
    body = (
      <Link
        href="/games/poll"
        className={`${CARD} border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10`}
      >
        <ConsoleRail tone="grey" />
        <ConsoleTile tone="grey">
          <Calendar size={18} className="text-white/55" aria-hidden="true" />
        </ConsoleTile>
        <div className="flex-1 min-w-0">
          <ConsoleTag tone="grey">Standby</ConsoleTag>
          <p className="mt-1 text-sm md:text-base font-bold text-white/60 truncate">No game planned</p>
        </div>
        <Cta tone="text-white/60 group-hover:text-white/80">Polls</Cta>
      </Link>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {body}
      {/* Subscribe to the calendar feed (F6) — hidden while a game is live,
          same as the admin shortcut below, since that banner is the priority
          then. Plain <a>, not <Link>: it's a feed endpoint, not a page. */}
      {!liveHref && (
        <div className="flex justify-start">
          <a
            href="/api/calendar.ics"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 min-h-11 px-4 bg-white/5 backdrop-blur-xl border border-white/10 hover:border-[#39FF14]/50 hover:shadow-[0_0_14px_rgba(57,255,20,0.2)] rounded-xl font-mono text-[11px] font-bold tracking-[0.16em] uppercase text-white/70 hover:text-[#39FF14] transition-all"
          >
            <CalendarPlus className="text-[#39FF14]" size={14} aria-hidden="true" />
            Add to my calendar
          </a>
        </div>
      )}
      {/* Admin-only shortcut (md+), hidden while a game is live — same rule
          as the old top-right button. */}
      {isAdmin && !resumableId && (
        <div className="hidden md:flex justify-end">
          <Link href="/games/create">
            <motion.span
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white/5 backdrop-blur-xl border border-white/10 hover:border-[#39FF14]/50 hover:shadow-[0_0_14px_rgba(57,255,20,0.2)] rounded-xl font-mono text-xs font-bold tracking-[0.16em] uppercase text-white hover:text-[#39FF14] transition-all"
            >
              <Plus className="text-[#39FF14]" size={16} aria-hidden="true" />
              Start New Game
            </motion.span>
          </Link>
        </div>
      )}
    </div>
  );
}
