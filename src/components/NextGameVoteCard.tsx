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
import { Brass, CalendarPlus, Check, ChevronRight, HelpCircle, X } from "@/components/icons";
import { toast } from "sonner";
import { plainError } from "@/lib/plain-error";
import AddedForYou from "@/components/AddedForYou";
import { Skeleton } from "@/components/Skeleton";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { PollOption, Rsvp, RsvpResponse } from "@/lib/polls";
import { nameNights } from "@/lib/playable-weekends";
import { saveRsvp, voteSavedMessage, whoWillBeTold } from "@/lib/rsvp-client";
import { saveSignedOutVote, signedOutVotePath } from "@/lib/signed-out-vote";
import { GO } from "@/components/vault/kit";
import { nightPart, VoterStack } from "@/components/home/night-bits";
import { lastHeight, remember } from "@/components/home/KeepSpace";
import { SignedInUserProvider, useSignedInUserCtx } from "@/components/home/SignedInUserContext";
import { useNextGame } from "@/components/home/use-next-game";
import { refreshNextGameSafely } from "@/lib/refresh-shared-data";

const ANSWERS: { value: RsvpResponse; label: string; icon: typeof Check; on: string }[] = [
  { value: "no", label: "No", icon: X, on: "text-[#FF6F61]" },
  { value: "maybe", label: "Maybe", icon: HelpCircle, on: "text-[#FF9F2E]" },
  { value: "yes", label: "Yes", icon: Check, on: "text-[#7DFF62]" },
];

const MY_ANSWER: Record<RsvpResponse, string> = {
  yes: "You're in",
  maybe: "You said maybe",
  no: "You said no",
};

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
    return keepWhenEmpty ? <Skeleton style={{ height: room || 230 }} className={`w-full rounded-md ${className}`} /> : null;
  }
  if (!next && !keepWhenEmpty) return null;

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
      className={`scroll-mt-20 ${className}`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[19px] font-bold leading-tight">Next game</h2>
        {next && <span className={`text-[15px] font-semibold ${next.kind === "confirmed" ? "text-[#7DFF62]" : "text-[#FF9F2E]"}`}>{next.kind === "confirmed" ? next.countdown : "Not locked in yet"}</span>}
      </div>

      <div className="mt-3 flex items-center gap-3.5">
        <Brass name="dates" size={34} />
        <div className="min-w-0">
          <h3 className="text-[22px] font-bold leading-tight text-white">{title}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[15px] text-[#C9C4B8]">
            {time && <span className="font-semibold text-white">{time}</span>}
            <VoterStack voters={next?.kind === "confirmed" ? next.voters : (leader?.voters ?? [])} />
            <span>{detail}</span>
          </div>
        </div>
      </div>

      {night ? (
        <div className="mt-4">
          <p className="mb-2 text-[17px] font-bold text-white" aria-live="polite">
            {mine ? (
              <>
                {MY_ANSWER[mine]}. {!addedBy && <span className="font-medium text-[#C9C4B8]">Changed your mind?</span>}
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
                <button
                  key={a.value}
                  type="button"
                  onClick={() => void vote(a.value)}
                  disabled={busy}
                  aria-pressed={active}
                  className={`flex min-h-[54px] items-center justify-center gap-1.5 rounded-[10px] bg-black/60 px-1 text-[17px] font-bold transition-colors max-[359px]:gap-1 max-[359px]:text-[15px] ${
                    active ? `${a.on} shadow-[inset_0_0_0_2px_currentColor]` : "text-[#C9C4B8] shadow-[inset_0_0_0_1px_#59636B] hover:bg-white/5"
                  }`}
                >
                  <a.icon size={17} strokeWidth={3} aria-hidden="true" />
                  {a.label}
                </button>
              );
            })}
          </div>
          {signedOut && <p className="mt-2 text-[15px] text-[#C9C4B8]">Tap your answer, then log in to save it.</p>}
          {addedBy && <AddedForYou host={addedBy} className="mt-2.5" />}
        </div>
      ) : null}

      <div className={`flex flex-wrap items-center gap-x-5 ${night ? "mt-2" : "mt-4"}`}>
        <Link
          href="/games/poll"
          className={
            night || !next || voted
              ? "inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-[#7DFF62] transition-colors hover:text-white"
              : `${GO} w-full`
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
            className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-[#7DFF62] transition-colors hover:text-white"
          >
            <CalendarPlus size={16} aria-hidden="true" />
            Add to my calendar
          </a>
        )}
      </div>
    </section>
  );
}
