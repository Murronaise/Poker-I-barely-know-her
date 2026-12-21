// "Next nights": the next few weekends the group would really play (first or
// last of a month), so nobody has to hunt through the full calendar's small
// squares on a phone. Display only: a tap hands the night back to
// PollsCalendarClient, which opens the same vote sheet the calendar does.

import { useMemo, type CSSProperties } from "react";
import { CalendarClock, Lock, Star } from "lucide-react";
import { optimizedAvatarSrc } from "@/components/PlayerAvatar";
import { todayUk } from "@/lib/format";
import { frontRunners, playableWeekends, type PlayableWeekend } from "@/lib/playable-weekends";
import type { OptionTally, PollOption, PollWithDetails, RsvpResponse } from "@/lib/polls";
import { dayCellColorClasses } from "./PollCalendarGrid";
import { weekendLine } from "./next-nights-wording";

type UserMap = Record<string, { player_name: string; avatar_url: string | null }>;

const MY_VOTE_TEXT: Record<RsvpResponse, string> = { yes: "You're in", maybe: "Maybe", no: "You're out" };

function dateOf(iso: string): Date {
  return new Date(iso + "T00:00:00");
}

function NightButton({
  option, weekendMonth, yes, myVote, isConfirmed, onOpen,
}: {
  option: PollOption;
  /** YYYY-MM of the weekend's Friday. */
  weekendMonth: string;
  yes: number;
  myVote: RsvpResponse | undefined;
  isConfirmed: boolean;
  onOpen: (option: PollOption) => void;
}) {
  const date = dateOf(option.game_date);
  const iAmIn = myVote === "yes";
  const label = [
    date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    yes > 0 ? `${yes} in` : "no votes",
    myVote === "yes" ? "you're in" : myVote === "maybe" ? "you said maybe" : myVote === "no" ? "you said no" : "you haven't voted",
    isConfirmed && "confirmed",
    option.is_bank_holiday && "bank holiday weekend",
  ].filter(Boolean).join(", ");

  return (
    <button
      type="button"
      onClick={() => onOpen(option)}
      aria-label={label}
      // The top padding is a strip for the star and lock, so they never sit on the text.
      className={
        "relative min-w-0 min-h-[76px] rounded-xl border flex flex-col items-center justify-center px-0.5 pt-3.5 pb-1.5 text-center tabular-nums select-none touch-manipulation transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 " +
        dayCellColorClasses(option, myVote, false) +
        (isConfirmed ? " ring-2 ring-[#39FF14]/80 ring-offset-1 ring-offset-[#0E1117]" : "")
      }
    >
      {option.is_bank_holiday && (
        <Star
          size={9}
          aria-hidden="true"
          className={`absolute top-1 left-1 ${iAmIn ? "text-black/55 fill-black/55" : "text-amber-400 fill-amber-400"}`}
        />
      )}
      {isConfirmed && (
        <span
          aria-hidden="true"
          className={`absolute top-0.5 right-0.5 flex items-center justify-center w-3.5 h-3.5 rounded-full ${iAmIn ? "bg-black/75" : "bg-[#39FF14]"}`}
        >
          <Lock size={8} strokeWidth={3} className={iAmIn ? "text-[#39FF14]" : "text-black"} />
        </span>
      )}
      <span aria-hidden="true" className="flex flex-wrap justify-center gap-x-1 text-[10px] font-black uppercase tracking-widest leading-tight opacity-70">
        <span>{date.toLocaleDateString("en-GB", { weekday: "short" })}</span>
        {option.game_date.slice(0, 7) !== weekendMonth && (
          <span>{date.toLocaleDateString("en-GB", { month: "short" })}</span>
        )}
      </span>
      <span aria-hidden="true" className="text-2xl font-black leading-none my-1">{date.getDate()}</span>
      <span
        aria-hidden="true"
        className={`text-[10px] font-black leading-tight ${iAmIn ? "text-black/75" : yes > 0 ? "text-[#39FF14]" : "text-white/40"}`}
      >
        {yes > 0 ? `${yes} in` : "No votes"}
      </span>
      {myVote && (
        <span aria-hidden="true" className="mt-0.5 text-[10px] font-bold leading-tight">
          {MY_VOTE_TEXT[myVote]}
        </span>
      )}
    </button>
  );
}

function Faces({ voters, users }: { voters: string[]; users: UserMap }) {
  return (
    <div className="flex -space-x-2 shrink-0" aria-hidden="true">
      {voters.slice(0, 5).map((uid) => {
        const u = users[uid] ?? { player_name: "Unknown", avatar_url: null };
        return u.avatar_url ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img key={uid} {...optimizedAvatarSrc(u.avatar_url, 28)} alt="" className="w-6 h-6 rounded-full object-cover border-2 border-[#0E1117] bg-white/10" />
        ) : (
          <span key={uid} className="w-6 h-6 rounded-full border-2 border-[#0E1117] bg-white/15 flex items-center justify-center text-[10px] font-black text-white/70">
            {u.player_name.charAt(0).toUpperCase()}
          </span>
        );
      })}
    </div>
  );
}

export function NextNights({
  poll, tallies, users, myUserId, confirmedDates, quorum, onOpenNight,
}: {
  poll: PollWithDetails;
  tallies: ReadonlyMap<string, OptionTally>;
  users: UserMap;
  myUserId?: string;
  confirmedDates: ReadonlySet<string>;
  quorum: number;
  onOpenNight: (option: PollOption) => void;
}) {
  const weekends = useMemo(() => playableWeekends(poll.options, todayUk()), [poll.options]);
  if (weekends.length === 0) return null;

  const confirmedIn = (w: PlayableWeekend) => w.nights.find((n) => confirmedDates.has(n.game_date)) ?? null;
  // Only one card gets the glow: the nearest weekend with anything going on.
  const highlighted = weekends.find((w) => confirmedIn(w) || frontRunners(w.nights, tallies).length > 0)?.fridayIso;

  return (
    <section aria-labelledby="next-nights-heading" className="mb-6 md:mb-8">
      <h2 id="next-nights-heading" className="flex items-center gap-1.5 text-[11px] font-black tracking-[0.25em] uppercase text-[#39FF14]">
        <CalendarClock size={12} aria-hidden="true" />
        Next nights
      </h2>
      <p className="mt-1 mb-3 text-xs font-semibold text-white/60">
        We play the first or last weekend of the month. Tap a night to vote.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4">
        {weekends.map((w, i) => {
          const confirmed = confirmedIn(w);
          const leaders = frontRunners(w.nights, tallies);
          // Everyone who's in for the night(s) the line below talks about.
          const subject = confirmed ? [confirmed] : leaders;
          const voters = [...new Set(subject.flatMap((n) => tallies.get(n.id)?.voters.yes ?? []))];
          const lit = w.fridayIso === highlighted;
          const month = w.monthLabel.split(" ")[0];

          return (
            <div
              key={w.fridayIso}
              className={`rise-in relative min-w-0 flex flex-col rounded-2xl bg-white/5 backdrop-blur-xl border p-3 ${
                lit ? "border-[#39FF14]/35 shadow-[0_0_30px_rgba(57,255,20,0.1)]" : "border-white/10"
              }`}
              style={{ "--rise-delay": `${i * 80}ms` } as CSSProperties}
            >
              {lit && (
                <span aria-hidden="true" className="pointer-events-none absolute top-0 inset-x-6 h-px bg-gradient-to-r from-transparent via-[#39FF14]/70 to-transparent" />
              )}
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-2.5">
                <h3 className="text-sm font-black uppercase tracking-wide text-white">
                  {w.position === "first" ? "First" : "Last"} weekend of {month}
                </h3>
                {confirmed && (
                  <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-[#39FF14]">
                    <Lock size={9} strokeWidth={3} aria-hidden="true" />
                    Confirmed
                  </span>
                )}
              </div>

              <div className="grid grid-flow-col auto-cols-fr gap-1.5">
                {w.nights.map((option) => (
                  <NightButton
                    key={option.id}
                    option={option}
                    weekendMonth={w.fridayIso.slice(0, 7)}
                    yes={tallies.get(option.id)?.yes ?? 0}
                    myVote={myUserId ? poll.rsvps.find((r) => r.poll_option_id === option.id && r.user_id === myUserId)?.response : undefined}
                    isConfirmed={confirmedDates.has(option.game_date)}
                    onOpen={onOpenNight}
                  />
                ))}
              </div>

              {/* mt-auto keeps the lines level across cards of different heights in the desktop row. */}
              <div className="mt-auto pt-2.5 flex items-center gap-2 min-w-0">
                {voters.length > 0 && <Faces voters={voters} users={users} />}
                <p className={`min-w-0 text-xs font-semibold leading-snug ${subject.length > 0 ? "text-white/75" : "text-white/50"}`}>
                  {weekendLine(confirmed, leaders, tallies.get(leaders[0]?.id)?.yes ?? 0, quorum)}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
