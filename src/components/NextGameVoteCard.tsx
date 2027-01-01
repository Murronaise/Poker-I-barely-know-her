"use client";

// "Next game: are you in?" with the three answers right there. On the results
// page, where most people who follow a WhatsApp link land and used to stop, and
// on the Me tab. The night it picks is the same one Home shows.
//
// Not logged in? The answer is kept on this phone and saved once they've
// logged in, exactly as it is on the polls page (see signed-out-vote.ts).

import { useEffect, useRef, useState } from "react";
import { formatStartTime } from "@/lib/format";
import Link, { useAddress, useRouter } from "@/lib/groups/nav";
import { motion } from "framer-motion";
import { Calendar, CalendarPlus, Check, ChevronRight, HelpCircle, X } from "@/components/icons";
import { toast } from "sonner";
import { plainError } from "@/lib/plain-error";
import AddedForYou from "@/components/AddedForYou";
import { Skeleton } from "@/components/Skeleton";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { PollOption, Rsvp, RsvpResponse } from "@/lib/polls";
import { nameNights } from "@/lib/playable-weekends";
import { saveRsvp, voteSavedMessage, whoWillBeTold } from "@/lib/rsvp-client";
import { saveSignedOutVote, signedOutVotePath } from "@/lib/signed-out-vote";
import { CONSOLE_PANEL, ConsoleRail, ConsoleTag } from "@/components/home/console-kit";
import { DateStub, nightPart, VoterStack } from "@/components/home/night-bits";
import { lastHeight, remember } from "@/components/home/KeepSpace";
import { SignedInUserProvider, useSignedInUserCtx } from "@/components/home/SignedInUserContext";
import { useNextGame } from "@/components/home/use-next-game";
import { refreshNextGameSafely } from "@/lib/refresh-shared-data";

const ANSWERS: { value: RsvpResponse; label: string; icon: typeof Check; on: string; idle: string }[] = [
  {
    value: "yes",
    label: "Yes",
    icon: Check,
    on: "bg-[#7DFF62] border-[#7DFF62] text-black shadow-[0_0_18px_rgba(57,255,20,0.45)]",
    idle: "hover:border-[#7DFF62]/50 hover:text-[#7DFF62]",
  },
  {
    value: "maybe",
    label: "Maybe",
    icon: HelpCircle,
    on: "bg-yellow-400/20 border-yellow-400/70 text-yellow-300 shadow-[0_0_14px_rgba(234,179,8,0.25)]",
    idle: "hover:border-yellow-400/50 hover:text-yellow-300",
  },
  {
    value: "no",
    label: "No",
    icon: X,
    on: "bg-red-500/20 border-red-500/70 text-red-400 shadow-[0_0_14px_rgba(255,111,97,0.25)]",
    idle: "hover:border-red-500/50 hover:text-red-400",
  },
];

const MY_ANSWER: Record<RsvpResponse, string> = {
  yes: "You're in",
  maybe: "You said maybe",
  no: "You said no",
};

const SHELL = {
  green:
    "border-[#7DFF62]/40 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(57,255,20,0.15),rgba(57,255,20,0.03)_60%)] shadow-[0_0_28px_rgba(57,255,20,0.12)]",
  cyan: "border-cyan-400/40 bg-[radial-gradient(120%_140%_at_0%_0%,rgba(232,201,143,0.14),rgba(232,201,143,0.03)_60%)] shadow-[0_0_28px_rgba(232,201,143,0.1)]",
  stub: { green: "border-[#7DFF62]/40 bg-[#7DFF62]/10", cyan: "border-cyan-400/40 bg-cyan-400/10" },
} as const;

type Props = {
  /** Anchor for links that jump here. */
  id?: string;
  /** Date of the last finished game, so a night that's been played isn't offered. */
  playedThrough?: string;
  /** Show a "nothing planned" line instead of leaving the card out. */
  keepWhenEmpty?: boolean;
  /** Also offer the calendar feed (Me tab). */
  calendarFeed?: boolean;
  className?: string;
};

export default function NextGameVoteCard(props: Props) {
  return (
    <SignedInUserProvider>
      <Card {...props} />
    </SignedInUserProvider>
  );
}

function Card({ id, playedThrough, keepWhenEmpty = false, calendarFeed = false, className = "" }: Props) {
  const calendar = useAddress("/api/calendar.ics");
  const router = useRouter();
  const { user } = useSignedInUserCtx();
  const { loading, next, reload } = useNextGame(playedThrough);
  // What they just tapped, shown at once; dropped if it couldn't be saved.
  const [tapped, setTapped] = useState<{ optionId: string; response: RsvpResponse | null } | null>(null);
  const [busy, setBusy] = useState(false);

  const leader = next?.kind === "open" ? next.leader : null;
  // The one night they can answer for here. Several level nights go to the calendar.
  const night: PollOption | null =
    next?.kind === "confirmed" ? next.option : leader?.nights.length === 1 ? leader.nights[0] : null;

  // Have the log-in page ready, so it opens as soon as they answer.
  const signedOut = next !== null && !next.signedIn;
  const voted = next?.kind === "open" && next.voted;
  useEffect(() => {
    if (signedOut) router.prefetch("/login");
  }, [signedOut, router]);

  // The card's height depends on what's in it, so hold as much room as last time.
  const card = useRef<HTMLElement>(null);
  const [room] = useState(() => (keepWhenEmpty ? lastHeight("next-game") : 0));
  useEffect(() => {
    const el = card.current;
    if (!keepWhenEmpty || !el) return;
    const watcher = new ResizeObserver(() => {
      if (el.offsetHeight) remember("next-game", el.offsetHeight);
    });
    watcher.observe(el);
    return () => watcher.disconnect();
  }, [keepWhenEmpty, loading]);

  if (loading) {
    // Only holds its place where the card is always there; elsewhere it would
    // push the page down and then vanish.
    return keepWhenEmpty ? <Skeleton style={{ height: room || 286 }} className={`w-full rounded-2xl ${className}`} /> : null;
  }
  if (!next && !keepWhenEmpty) return null;

  const tone = next?.kind === "confirmed" ? "green" : "cyan";
  const saved = next?.kind === "confirmed" ? next.myVote : (leader?.myVote ?? null);
  const answeredHere = !!night && tapped?.optionId === night.id;
  const mine = answeredHere ? tapped.response : saved;
  // The host who answered for them, until they answer here themselves.
  const addedBy = answeredHere || !saved ? null : next?.kind === "confirmed" ? next.addedBy : (leader?.addedBy ?? null);

  const vote = async (response: RsvpResponse) => {
    if (!night || busy) return;
    if (!user) {
      const waiting = { optionId: night.id, date: night.game_date, response };
      saveSignedOutVote(waiting);
      router.push(`/login?next=${encodeURIComponent(signedOutVotePath(waiting))}`);
      return;
    }
    // Tapping the answer you already gave takes it back, as on the calendar.
    // If a host gave it, that makes it yours instead.
    const after = mine === response && !addedBy ? null : response;
    setTapped({ optionId: night.id, response: after });
    setBusy(true);
    try {
      const sb = createSupabaseBrowserClient();
      // Look first: they may have answered on another phone since this loaded.
      const { data, error } = await sb
        .from("rsvps")
        .select("*")
        .eq("poll_option_id", night.id)
        .eq("user_id", user.id)
        .limit(1);
      if (error) throw error;
      const existing: Rsvp | undefined = (data as Rsvp[])[0];
      if ((existing?.response ?? null) !== after || existing?.added_by) {
        await saveRsvp(sb, { pollId: night.poll_id, optionId: night.id, userId: user.id, response: after });
        void refreshNextGameSafely();
      }
      const pulledOut = existing?.response === "yes" && after !== "yes";
      const description = await whoWillBeTold(sb, user.id, pulledOut ? [night] : []);
      toast.success(voteSavedMessage(after, night.game_date), { description });
      reload();
    } catch (err) {
      toast.error(plainError(err, "Couldn't save your answer. Try again."));
      setTapped(null);
    } finally {
      setBusy(false);
    }
  };

  const yes = next?.kind === "confirmed" ? next.yes : (leader?.yes ?? 0);
  const time = formatStartTime(night?.start_time);
  const title = !next
    ? "Nothing planned yet"
    : night
      ? nightPart(night.game_date, { weekday: "long", day: "numeric", month: "short" })
      : leader
        ? `${nameNights(leader.nights, { weekday: "short", joiner: "or" })}?`
        : "When can you play?";
  const detail = !next
    ? "Dates show up here once there's a calendar to vote on."
    : next.kind === "confirmed"
      ? yes > 0
        ? `${yes} in`
        : "Nobody's said yes yet"
      : !leader
        ? "Nobody's in yet. Be the first."
        : night
          ? `${yes} in so far`
          : `${yes} in for each`;

  return (
    <section
      ref={card}
      id={id}
      aria-label="Next game"
      className={`${CONSOLE_PANEL} scroll-mt-20 p-4 pl-5 md:p-5 md:pl-6 ${next ? SHELL[tone] : "border-white/12 bg-white/5"} ${className}`}
    >
      <ConsoleRail tone={next ? tone : "grey"} />
      <div className="flex items-center justify-between gap-3">
        <ConsoleTag tone={next ? tone : "grey"}>Next game</ConsoleTag>
        {next && (
          <span className="text-sm font-bold text-white/75">
            {next.kind === "confirmed" ? next.countdown : "Not locked in yet"}
          </span>
        )}
      </div>

      <div className="mt-3 flex items-center gap-3.5">
        <span
          aria-hidden="true"
          className={`flex h-[76px] w-16 shrink-0 flex-col items-center justify-center rounded-xl border ${next ? SHELL.stub[tone] : "border-white/10 bg-white/5"}`}
        >
          {next?.kind === "confirmed" ? (
            <DateStub iso={next.dateIso} tone="green" />
          ) : leader ? (
            <DateStub
              iso={leader.nights[0].game_date}
              untilIso={leader.nights[leader.nights.length - 1].game_date}
              tone="cyan"
            />
          ) : (
            <Calendar size={28} className={next ? "text-cyan-300" : "text-white/55"} />
          )}
        </span>
        <div className="min-w-0">
          <h2 className="text-xl font-black leading-tight text-white md:text-2xl">{title}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm text-white/70">
            {time && <span className="font-bold tabular-nums text-white/90">{time}</span>}
            <VoterStack voters={next?.kind === "confirmed" ? next.voters : (leader?.voters ?? [])} />
            <span>{detail}</span>
          </div>
        </div>
      </div>

      {night ? (
        <div className="mt-4">
          <p className="mb-2 text-base font-bold text-white" aria-live="polite">
            {mine ? (
              <>
                {MY_ANSWER[mine]}. {!addedBy && <span className="font-medium text-white/65">Changed your mind?</span>}
              </>
            ) : next?.kind === "confirmed" ? (
              "Are you in?"
            ) : (
              "Could you make it?"
            )}
          </p>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Your answer">
            {ANSWERS.map((a) => {
              const active = mine === a.value;
              return (
                <motion.button
                  key={a.value}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => void vote(a.value)}
                  disabled={busy}
                  aria-pressed={active}
                  className={`flex min-h-12 items-center justify-center gap-1.5 rounded-xl border px-1 text-sm font-black transition-colors ${
                    active ? a.on : `border-white/15 bg-white/[0.05] text-white/85 ${a.idle}`
                  }`}
                >
                  <a.icon size={17} strokeWidth={3} aria-hidden="true" />
                  {a.label}
                </motion.button>
              );
            })}
          </div>
          {signedOut && <p className="mt-2 text-sm text-white/65">Tap your answer, then log in to save it.</p>}
          {addedBy && <AddedForYou host={addedBy} className="mt-2.5" />}
        </div>
      ) : null}

      <div className={`flex flex-wrap items-center gap-x-5 ${night ? "mt-2" : "mt-4"}`}>
        <Link
          href="/games/poll"
          className={
            night || !next || voted
              ? "inline-flex min-h-11 items-center gap-1 text-sm font-bold text-white/75 transition-colors hover:text-[#7DFF62]"
              : "inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-[#7DFF62] px-5 text-sm font-black text-black shadow-[0_0_16px_rgba(57,255,20,0.35)] transition-shadow hover:shadow-[0_0_26px_rgba(57,255,20,0.6)]"
          }
        >
          {night || !next ? "See all the dates" : voted ? "See the votes" : "Pick your nights"}
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
        {calendarFeed && (
          <a
            href={calendar}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-white/75 transition-colors hover:text-[#7DFF62]"
          >
            <CalendarPlus size={16} aria-hidden="true" />
            Add to my calendar
          </a>
        )}
      </div>
    </section>
  );
}
