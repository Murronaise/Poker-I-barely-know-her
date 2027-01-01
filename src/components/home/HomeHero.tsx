"use client";

import type { ReactNode } from "react";
import { formatStartTime } from "@/lib/format";
import Link, { useAddress } from "@/lib/groups/nav";
import { motion } from "framer-motion";
import { Calendar, CalendarPlus, ChevronRight, Eye, Plus } from "@/components/icons";
import { useLiveGameLink } from "@/lib/use-live-game-link";
import { useIsAdmin } from "@/lib/use-is-admin";
import { Skeleton } from "@/components/Skeleton";
import type { VoterAvatar } from "@/lib/player-avatars";
import { nameNights } from "@/lib/playable-weekends";
import { useNextGame, type NextGame, type NextGameStart } from "./use-next-game";
import KeepSpace from "./KeepSpace";
import SeasonRoom, { PageMadeAt } from "./SeasonRoom";
import { DateStub, nightPart, VoterStack } from "./night-bits";
import { CONSOLE_PANEL, ConsoleRail, ConsoleTag, type ConsoleTone } from "./console-kit";
import { PresentRibbon, SnowCap } from "@/components/festive/Festive";

// Literal class strings so Tailwind picks them up. The wash fades out across
// the card: this is the one card on Home that's lit all the way across.
const SHELL: Record<ConsoleTone, string> = {
  red: "border-red-500/50 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(255,111,97,0.24),rgba(255,111,97,0.06)_60%)] shadow-[0_0_34px_rgba(255,111,97,0.2)]",
  green: "border-[#7DFF62]/50 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(57,255,20,0.2),rgba(57,255,20,0.04)_60%)] shadow-[0_0_34px_rgba(57,255,20,0.16)]",
  cyan: "border-cyan-400/45 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(232,201,143,0.18),rgba(232,201,143,0.04)_60%)] shadow-[0_0_34px_rgba(232,201,143,0.13)]",
  grey: "border-white/12 bg-white/5",
};
const STUB: Record<ConsoleTone, string> = {
  red: "border-red-500/40 bg-red-500/10",
  green: "border-[#7DFF62]/40 bg-[#7DFF62]/10",
  cyan: "border-cyan-400/40 bg-cyan-400/10",
  grey: "border-white/10 bg-white/5",
};

/** One solid button per card. Green means "do this"; red is only ever a live game. */
const CTA = {
  go: "bg-[#7DFF62] text-black shadow-[0_0_16px_rgba(57,255,20,0.35)] group-hover:shadow-[0_0_26px_rgba(57,255,20,0.6)]",
  live: "bg-red-600 text-white shadow-[0_0_16px_rgba(255,111,97,0.4)] group-hover:shadow-[0_0_26px_rgba(255,111,97,0.65)]",
  quiet: "border border-white/25 bg-[#15171A]/90 text-white/90 group-hover:border-white/40",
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
      {/* The basement, except behind a live game: that card stays red. */}
      {tone !== "red" && <SeasonRoom />}
      <ConsoleRail tone={tone} />
      <SnowCap />
      <Link
        href={href}
        className="over-picture group relative block rounded-2xl p-4 pl-5 md:p-5 md:pl-6 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7DFF62]/60"
      >
        <span className="flex items-center justify-between gap-3">
          <ConsoleTag tone={tone}>{tag}</ConsoleTag>
          {when && <span className="rounded-lg bg-[#070909]/75 px-2 py-0.5 -mr-2 font-mono text-xs font-bold tracking-wide text-white/85">{when}</span>}
        </span>
        <span className="mt-3 flex flex-col gap-4 md:flex-row md:items-center">
          <span className="flex min-w-0 flex-1 items-center gap-3.5">
            <span
              aria-hidden="true"
              className={`relative isolate flex h-[76px] w-16 shrink-0 flex-col items-center justify-center rounded-xl border ${STUB[tone]}`}
            >
              {tone !== "red" && <PresentRibbon />}
              {stub}
            </span>
            <span className="min-w-0">
              <span className="block text-[22px] md:text-2xl font-black leading-tight text-white">{title}</span>
              <span className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-white/80">
                <VoterStack voters={voters} />
                <span>{detail}</span>
              </span>
            </span>
          </span>
          <span
            className={`inline-flex min-h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl px-5 text-sm font-black [text-shadow:none] transition-shadow ${CTA[ctaStyle]}`}
          >
            {cta}
            <ChevronRight size={17} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </span>
      </Link>
      {footer && <div className="relative ml-5 mr-4 border-t border-white/10 md:mx-6">{footer}</div>}
    </section>
  );
}

/** Subscribe to the calendar feed (F6). Plain <a>: it's a feed, not a page. */
const CalendarLink = () => (
  <a
    href={useAddress("/api/calendar.ics")}
    target="_blank"
    rel="noopener noreferrer"
    className="inline-flex min-h-11 items-center gap-2 rounded-md text-xs font-bold text-white/70 transition-colors hover:text-[#7DFF62] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7DFF62]/60"
  >
    <CalendarPlus size={14} aria-hidden="true" />
    Add game nights to my calendar
  </a>
);

/** "Kai and Toby are in", or "Kai, Toby and 2 more" once there's a crowd. */
function whosIn(voters: VoterAvatar[], yes: number): string {
  const [a, b] = voters.map((v) => v.name);
  if (!a || (!b && yes > 1)) return `${yes} in`;
  if (yes === 1) return `${a}'s in`;
  return yes === 2 ? `${a} and ${b} are in` : `${a}, ${b} and ${yes - 2} more`;
}

function ConfirmedHero({ next }: { next: Extract<NextGame, { kind: "confirmed" }> }) {
  const time = formatStartTime(next.startTime);
  const cta =
    next.myVote === "yes"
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
          {time && <span className="tabular-nums text-[#7DFF62]"> {time}</span>}
        </>
      }
      detail={next.yes > 0 ? whosIn(next.voters, next.yes) : "Nobody's said yes yet"}
      voters={next.voters}
      href={`/games/poll?date=${next.dateIso}`}
      cta={cta}
      ctaStyle={next.myVote === "yes" || next.myVote === "no" ? "quiet" : "go"}
      footer={<CalendarLink />}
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
      detail={!leader ? "Nobody's in yet. Be the first." : tied ? `${leader.yes} in for each` : whosIn(leader.voters, leader.yes)}
      voters={leader?.voters}
      href="/games/poll"
      cta={next.voted ? "See the votes" : "Pick your nights"}
      ctaStyle={next.voted ? "quiet" : "go"}
      footer={<CalendarLink />}
    />
  );
}

/**
 * "Happening now / next" hero, the one lit-up card on Home. Exactly one state
 * renders: a live game (join or watch), the next confirmed night, an open poll
 * to vote on, or a quiet "no game planned".
 */
export default function HomeHero({
  playedThrough,
  start,
  renderedAt,
}: {
  playedThrough?: string;
  start?: NextGameStart | null;
  renderedAt: string;
}) {
  const live = useLiveGameLink();
  const isAdmin = useIsAdmin();
  const { loading, next } = useNextGame(playedThrough, start);

  const isHost = live?.role === "host";

  let body: ReactNode;
  if (live) {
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
            <span className="mt-2 font-mono text-xs font-bold tracking-[0.12em] text-red-300">LIVE</span>
          </>
        }
        title={isHost ? "Your game's running" : "Game on now"}
        detail={isHost ? "Pick up where you left off." : "Stacks, rebuys, busts and the blind clock, live."}
        href={live.href}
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
        footer={<CalendarLink />}
      />
    );
  }

  return (
    <div>
      <PageMadeAt value={renderedAt}>{body}</PageMadeAt>
      {/* Hosts only, hidden while a game is live. */}
      <KeepSpace id="start" notNow={!!live}>
        {isAdmin && !live && (
          <div className="flex justify-end pt-2">
            <Link href="/games/create" className="max-md:w-full">
              <motion.span
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                className="inline-flex max-md:w-full max-md:min-h-11 items-center justify-center gap-2 px-4 py-2 bg-white/5 backdrop-blur-xl border border-white/10 hover:border-[#7DFF62]/50 hover:shadow-[0_0_14px_rgba(57,255,20,0.2)] rounded-xl text-sm font-bold text-white hover:text-[#7DFF62] transition-all"
              >
                <Plus className="text-[#7DFF62]" size={16} aria-hidden="true" />
                Start a new game
              </motion.span>
            </Link>
          </div>
        )}
      </KeepSpace>
    </div>
  );
}
