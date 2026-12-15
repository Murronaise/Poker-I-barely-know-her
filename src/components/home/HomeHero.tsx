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
        <span className="size-[18px] rounded-full bg-white/10 border border-[#0E1117] flex items-center justify-center text-[8px] font-bold text-white/60 shrink-0">
          +{overflow}
        </span>
      )}
    </span>
  );
}

const CARD =
  "group flex items-center gap-3 md:gap-4 rounded-2xl border backdrop-blur-xl px-4 md:px-5 py-4 md:py-5 transition-all";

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
        <span className="relative flex h-3 w-3 shrink-0" aria-hidden>
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500" />
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-base md:text-lg font-black tracking-widest uppercase text-red-400">
            {isHost ? "Join live game" : "Game on now"}
          </p>
          <p className="text-xs md:text-sm text-white/60 truncate">
            {isHost ? "Pick up where you left off." : "Stacks, rebuys, busts and the blind clock, live."}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs md:text-sm font-black tracking-widest uppercase text-white/80 shrink-0">
          {!isHost && <Eye size={14} aria-hidden="true" />}
          {isHost ? "Join" : "Watch"}
          <ChevronRight size={16} aria-hidden="true" />
        </span>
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
        <Calendar size={22} className="text-[#39FF14] shrink-0" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-black tracking-widest uppercase text-[#39FF14]/80">Next game</p>
          <p className="text-base md:text-lg font-black truncate">
            {formatDay(next.dateIso)}
            {time ? ` · ${time}` : ""}
          </p>
          <div className="flex items-center gap-2 min-w-0">
            <p className="text-xs md:text-sm text-white/60 truncate">
              {next.label ? `${next.label} · ` : ""}
              {next.yes} in{done ? " · you're in" : ""}
            </p>
            <VoterStack voters={next.voters} />
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-xs md:text-sm font-black tracking-widest uppercase text-white/80 shrink-0">
          {done ? "Details" : next.signedIn ? "Are you in?" : "Log in"}
          <ChevronRight size={16} aria-hidden="true" />
        </span>
      </Link>
    );
  } else if (next?.kind === "open") {
    body = (
      <Link
        href={next.signedIn ? `/games/poll?date=${next.dateIso}` : "/login"}
        className={`${CARD} border-cyan-400/40 bg-cyan-400/10 hover:border-cyan-400/70 hover:shadow-[0_0_20px_rgba(34,211,238,0.25)]`}
      >
        <Calendar size={22} className="text-cyan-400 shrink-0" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <p className="text-xs font-black tracking-widest uppercase text-cyan-400/80">Calendar open</p>
          <p className="text-base md:text-lg font-black leading-snug">Vote on the next date</p>
          <p className="text-xs md:text-sm text-white/60 truncate">Earliest option: {formatDay(next.dateIso)}</p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs md:text-sm font-black tracking-widest uppercase text-white/80 shrink-0">
          {next.signedIn ? "Vote now" : "Log in"}
          <ChevronRight size={16} aria-hidden="true" />
        </span>
      </Link>
    );
  } else {
    body = (
      <Link
        href="/games/poll"
        className={`${CARD} border-white/10 bg-white/5 hover:border-white/25 hover:bg-white/10`}
      >
        <Calendar size={20} className="text-white/40 shrink-0" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <p className="text-sm md:text-base font-bold text-white/60">No game planned</p>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-black tracking-widest uppercase text-white/50 group-hover:text-white/80 shrink-0">
          Polls
          <ChevronRight size={14} aria-hidden="true" />
        </span>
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
            className="inline-flex items-center gap-2 min-h-11 px-4 bg-black/50 backdrop-blur-xl border border-white/10 hover:border-[#39FF14]/50 rounded-xl text-xs font-bold tracking-wide uppercase text-white/70 hover:text-[#39FF14] transition-colors"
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
              className="inline-flex items-center gap-2 px-4 py-2 bg-black/50 backdrop-blur-xl border border-white/10 hover:border-[#39FF14]/50 rounded-xl text-sm font-bold tracking-wide uppercase text-white hover:text-[#39FF14] transition-colors"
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
