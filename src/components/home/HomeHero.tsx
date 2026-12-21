"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Calendar, CalendarPlus, ChevronRight, Eye, Plus } from "lucide-react";
import { useResumableLiveGameId } from "@/lib/live-games-db";
import { useWatchableLiveGameId } from "@/lib/live-spectator";
import { useIsAdmin } from "@/lib/use-is-admin";
import { Skeleton } from "@/components/Skeleton";
import PlayerAvatar from "@/components/PlayerAvatar";
import type { VoterAvatar } from "@/lib/player-avatars";
import { nameNights } from "@/lib/playable-weekends";
import { useNextGame, type NextGame } from "./use-next-game";
import { CONSOLE_PANEL, ConsoleRail, ConsoleTag, type ConsoleTone } from "./console-kit";

const MAX_FACES = 5;

/** Overlapping faces of the people who are in. The count beside it carries the number. */
function VoterStack({ voters }: { voters: VoterAvatar[] }) {
  if (voters.length === 0) return null;
  const overflow = voters.length - MAX_FACES;
  return (
    <span className="flex -space-x-1.5 shrink-0" aria-hidden="true">
      {voters.slice(0, MAX_FACES).map((v) => (
        <PlayerAvatar
          key={v.userId}
          name={v.name}
          avatarUrl={v.avatarUrl}
          size={26}
          className="rounded-full border-2 border-[#0E1117]"
        />
      ))}
      {overflow > 0 && (
        <span className="size-[26px] rounded-full bg-[#1d222c] border-2 border-[#0E1117] flex items-center justify-center text-[10px] font-bold text-white/70">
          +{overflow}
        </span>
      )}
    </span>
  );
}

const nightPart = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(iso + "T00:00:00").toLocaleDateString("en-GB", options);

// Literal class strings so Tailwind picks them up. The wash fades out across
// the card: this is the one card on Home that's lit all the way across.
const SHELL: Record<ConsoleTone, string> = {
  red: "border-red-500/50 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(239,68,68,0.24),rgba(239,68,68,0.06)_60%)] shadow-[0_0_34px_rgba(239,68,68,0.2)]",
  green: "border-[#39FF14]/50 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(57,255,20,0.2),rgba(57,255,20,0.04)_60%)] shadow-[0_0_34px_rgba(57,255,20,0.16)]",
  cyan: "border-cyan-400/45 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(34,211,238,0.18),rgba(34,211,238,0.04)_60%)] shadow-[0_0_34px_rgba(34,211,238,0.13)]",
  grey: "border-white/12 bg-white/5",
};
const STUB: Record<ConsoleTone, string> = {
  red: "border-red-500/40 bg-red-500/10",
  green: "border-[#39FF14]/40 bg-[#39FF14]/10",
  cyan: "border-cyan-400/40 bg-cyan-400/10",
  grey: "border-white/10 bg-white/5",
};

/** One solid button per card. Green means "do this"; red is only ever a live game. */
const CTA = {
  go: "bg-[#39FF14] text-black shadow-[0_0_16px_rgba(57,255,20,0.35)] group-hover:shadow-[0_0_26px_rgba(57,255,20,0.6)]",
  live: "bg-red-500 text-white shadow-[0_0_16px_rgba(239,68,68,0.4)] group-hover:shadow-[0_0_26px_rgba(239,68,68,0.65)]",
  quiet: "border border-white/20 bg-white/5 text-white/85 group-hover:border-white/40",
};

/**
 * The hero's shell: what's happening, when, who's in, and one thing to do.
 * The card is the link, so the button inside is a span. The calendar link sits
 * outside it (a link can't hold another link).
 */
function HeroCard({
  tone,
  tag,
  when,
  stub,
  title,
  detail,
  voters = [],
  href,
  cta,
  ctaStyle,
  footer,
}: {
  tone: ConsoleTone;
  tag: string;
  when?: string;
  stub: ReactNode;
  title: ReactNode;
  detail: ReactNode;
  voters?: VoterAvatar[];
  href: string;
  cta: ReactNode;
  ctaStyle: keyof typeof CTA;
  footer?: ReactNode;
}) {
  return (
    <section aria-label={tag} className={`${CONSOLE_PANEL} ${SHELL[tone]}`}>
      <ConsoleRail tone={tone} />
      <Link
        href={href}
        className="group block rounded-2xl p-4 pl-5 md:p-5 md:pl-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60"
      >
        <span className="flex items-center justify-between gap-3">
          <ConsoleTag tone={tone}>{tag}</ConsoleTag>
          {when && <span className="font-mono text-xs font-bold tracking-wide text-white/75">{when}</span>}
        </span>
        <span className="mt-3 flex flex-col gap-4 md:flex-row md:items-center">
          <span className="flex min-w-0 flex-1 items-center gap-3.5">
            <span
              aria-hidden="true"
              className={`flex h-[76px] w-16 shrink-0 flex-col items-center justify-center rounded-xl border ${STUB[tone]}`}
            >
              {stub}
            </span>
            <span className="min-w-0">
              <span className="block text-[22px] md:text-2xl font-black leading-tight text-white">{title}</span>
              <span className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-white/65">
                <VoterStack voters={voters} />
                <span>{detail}</span>
              </span>
            </span>
          </span>
          <span
            className={`inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl px-5 text-sm font-black uppercase tracking-wider transition-shadow ${CTA[ctaStyle]}`}
          >
            {cta}
            <ChevronRight size={17} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </span>
      </Link>
      {footer && <div className="ml-5 mr-4 border-t border-white/10 md:mx-6">{footer}</div>}
    </section>
  );
}

/** A day, or the first and last of a few that are level ("25–27"). */
function DateStub({ iso, untilIso = iso, tone }: { iso: string; untilIso?: string; tone: "green" | "cyan" }) {
  const text = tone === "green" ? "text-[#39FF14]" : "text-cyan-300";
  if (untilIso !== iso) {
    return (
      <>
        <span className="whitespace-nowrap text-[19px] font-black tracking-tight tabular-nums leading-none text-white">
          {nightPart(iso, { day: "numeric" })}–{nightPart(untilIso, { day: "numeric" })}
        </span>
        <span className={`mt-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.18em] leading-none ${text}`}>
          {nightPart(untilIso, { month: "short" })}
        </span>
      </>
    );
  }
  return (
    <>
      <span className={`font-mono text-[11px] font-bold uppercase tracking-[0.18em] leading-none ${text}`}>
        {nightPart(iso, { weekday: "short" })}
      </span>
      <span className="my-1 text-[30px] font-black tabular-nums leading-none text-white">{nightPart(iso, { day: "numeric" })}</span>
      <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] leading-none text-white/65">
        {nightPart(iso, { month: "short" })}
      </span>
    </>
  );
}

/** Subscribe to the calendar feed (F6). Plain <a>: it's a feed, not a page. */
const calendarLink = (
  <a
    href="/api/calendar.ics"
    target="_blank"
    rel="noopener noreferrer"
    className="inline-flex min-h-11 items-center gap-2 rounded-md text-xs font-bold text-white/70 transition-colors hover:text-[#39FF14] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60"
  >
    <CalendarPlus size={14} aria-hidden="true" />
    Add game nights to my calendar
  </a>
);

const loginTo = (path: string) => `/login?next=${encodeURIComponent(path)}`;

function ConfirmedHero({ next }: { next: Extract<NextGame, { kind: "confirmed" }> }) {
  const path = `/games/poll?date=${next.dateIso}`;
  const time = next.startTime.slice(0, 5);
  const cta = !next.signedIn
    ? "Log in to reply"
    : next.myVote === "yes"
      ? "You're in"
      : next.myVote === "maybe"
        ? "Still a maybe?"
        : next.myVote === "no"
          ? "Changed your mind?"
          : "Are you in?";
  return (
    <HeroCard
      tone="green"
      tag="Next game"
      when={next.countdown}
      stub={<DateStub iso={next.dateIso} tone="green" />}
      title={
        <>
          <span className="sr-only">{nightPart(next.dateIso, { weekday: "long", day: "numeric", month: "long" })}</span>
          <span aria-hidden="true">{nightPart(next.dateIso, { weekday: "long" })}</span>
          {time && <span className="tabular-nums text-[#39FF14]"> {time}</span>}
        </>
      }
      detail={next.yes > 0 ? `${next.yes} in` : "Nobody's said yes yet"}
      voters={next.voters}
      href={next.signedIn ? path : loginTo(path)}
      cta={cta}
      ctaStyle={next.myVote === "yes" || next.myVote === "no" ? "quiet" : "go"}
      footer={calendarLink}
    />
  );
}

function OpenHero({ next }: { next: Extract<NextGame, { kind: "open" }> }) {
  const { leader } = next;
  const nights = leader?.nights ?? [];
  const tied = nights.length > 1;
  return (
    <HeroCard
      tone="cyan"
      tag="Next game"
      when="Not set yet"
      stub={leader ? <DateStub iso={nights[0].game_date} untilIso={nights[nights.length - 1].game_date} tone="cyan" /> : <Calendar size={28} className="text-cyan-300" />}
      title={
        !leader
          ? "When can you play?"
          : tied
            ? `${nameNights(nights, { weekday: "short", joiner: "or" })}?`
            : `${nameNights(nights)}'s in front`
      }
      detail={!leader ? "No votes yet. Be the first." : tied ? `Level on ${leader.yes} each` : `${leader.yes} in so far`}
      voters={leader?.voters}
      href={next.signedIn ? "/games/poll" : loginTo("/games/poll")}
      cta={!next.signedIn ? "Log in to vote" : next.voted ? "See the votes" : "Pick your nights"}
      ctaStyle={next.voted ? "quiet" : "go"}
      footer={calendarLink}
    />
  );
}

/**
 * "Happening now / next" hero, the one lit-up card on Home. Exactly one state
 * renders: a live game (join or watch), the next confirmed night, an open poll
 * to vote on, or a quiet "no game planned".
 */
export default function HomeHero() {
  const resumableId = useResumableLiveGameId();
  const watchableId = useWatchableLiveGameId();
  const isAdmin = useIsAdmin();
  const { loading, next } = useNextGame();

  const isHost = !!resumableId;
  const liveHref = resumableId ? `/games/${resumableId}` : watchableId ? `/games/${watchableId}/watch` : null;

  let body: ReactNode;
  if (liveHref) {
    body = (
      <HeroCard
        tone="red"
        tag="On air"
        stub={
          <>
            <span className="relative flex h-3.5 w-3.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
              <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-red-500" />
            </span>
            <span className="mt-2 font-mono text-[11px] font-bold tracking-[0.2em] text-red-300">LIVE</span>
          </>
        }
        title={isHost ? "Your game's running" : "Game on now"}
        detail={isHost ? "Pick up where you left off." : "Stacks, rebuys, busts and the blind clock, live."}
        href={liveHref}
        cta={
          isHost ? (
            "Back to the table"
          ) : (
            <>
              <Eye size={16} aria-hidden="true" />
              Watch
            </>
          )
        }
        ctaStyle="live"
      />
    );
  } else if (loading) {
    // Same height as the card that replaces it, so the page doesn't jump.
    body = <Skeleton className="h-[247px] md:h-[193px] w-full rounded-2xl" />;
  } else if (next?.kind === "confirmed") {
    body = <ConfirmedHero next={next} />;
  } else if (next?.kind === "open") {
    body = <OpenHero next={next} />;
  } else {
    body = (
      <HeroCard
        tone="grey"
        tag="Next game"
        stub={<Calendar size={28} className="text-white/55" />}
        title="No game planned"
        detail="Dates show up here once there's a calendar to vote on."
        href="/games/poll"
        cta="Open polls"
        ctaStyle="quiet"
        footer={calendarLink}
      />
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {body}
      {/* Admin-only shortcut (md+), hidden while a game is live. */}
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
