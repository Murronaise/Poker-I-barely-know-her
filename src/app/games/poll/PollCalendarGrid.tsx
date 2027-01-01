// One month's calendar grid — split out of PollsCalendarClient.tsx because
// it's a pure display piece: given a poll, its tallies and a handful of
// callbacks, it lays out the month's days and triggers LockInFlourish on a
// freshly-locked night. PollsCalendarClient still owns all the state
// (pollsAggregated, confirmedDates, freshLocks) and every Supabase call;
// this file only owns how the grid and its day cells look.
import { useMemo } from "react";
import { Check, HelpCircle, Lock, Star, X } from "@/components/icons";
import { todayUk } from "@/lib/format";
import type { OptionTally, PollOption, PollWithDetails, RsvpResponse } from "@/lib/polls";
import LockInFlourish from "./LockInFlourish";

// Reads back the local Y/M/D of whatever Date it's given — correct here only
// because every caller already anchors its Date to the intended calendar day
// (todayUk() for "today", or a local Y/M/D construction for calendar-grid
// steps) before this runs, same convention as src/lib/bank-holidays.ts's
// toIsoDate.
function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

// --- Day Cell ---

/** What you said, as a mark and a colour. Used by the key above the calendar too. */
export const MY_MARKS = {
  yes: { icon: Check, colour: "text-[#7DFF62]" },
  maybe: { icon: HelpCircle, colour: "text-[#FF9F2E]" },
  no: { icon: X, colour: "text-[#FF6F61]" },
} as const;

/** "Friday, 18 December 2026, you're in" — full date plus vote state, for screen readers. */
function dayAriaLabel(date: Date, option: PollOption | undefined, myVote: RsvpResponse | null | undefined, isConfirmed: boolean): string {
  const full = date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  if (!option) return `${full}, no game planned`;
  const voteText =
    myVote === "yes" ? "you're in" :
    myVote === "maybe" ? "you said maybe" :
    myVote === "no" ? "you said no" :
    "no response yet";
  const bits = [full, voteText];
  if (isConfirmed) bits.push("confirmed");
  if (option.is_bank_holiday) bits.push("bank holiday weekend");
  return bits.join(", ");
}

function DayCell({
  date, iso, option, tally, myVote, isConfirmed, onOpen, isFocused, justLocked, onLockInShown,
}: {
  date: Date;
  iso: string;
  option: PollOption | undefined;
  tally: OptionTally | null | undefined;
  myVote: RsvpResponse | null | undefined;
  isConfirmed: boolean;
  onOpen: (option: PollOption) => void;
  isFocused?: boolean;
  justLocked: boolean;
  onLockInShown: (iso: string) => void;
}) {
  const today = todayUk();
  const isPast = date < today;
  const isToday = iso === toIsoDate(today);
  const lockingIn = justLocked && isConfirmed && !isPast && !!option;
  const Mark = option && myVote ? MY_MARKS[myVote] : null;

  // Up to 190 of these at once, so they're flat: no blur, and a glow only on a night that's on.
  return (
    <button
      id={`day-${iso}`}
      aria-current={isFocused ? "date" : undefined}
      aria-label={dayAriaLabel(date, option, myVote, isConfirmed)}
      className={
        "relative flex h-[62px] select-none flex-col items-center justify-end rounded-md pb-1 text-[17px] font-bold leading-tight touch-manipulation scroll-mt-24 transition-colors " +
        (!option ? "cursor-default font-medium text-white/40" : isPast ? "bg-white/[0.04] text-white/55" : "bg-[linear-gradient(#23272A,#15171A)] text-white shadow-[inset_0_1px_0_#ffffff1c,0_2px_5px_#000] hover:brightness-125") +
        (isFocused ? " outline-2 outline-[#E8C98F]" : isConfirmed && option ? ` outline-2 ${isPast ? "outline-[#7DFF62]/40" : "outline-[#7DFF62]"}` : "") +
        (lockingIn ? " z-20" : "") // the sparks and "Game on" spill over neighbouring days
      }
      onClick={() => option && onOpen(option)}
      disabled={!option}
      style={{ WebkitTouchCallout: "none" }}
    >
      {option && (
        <span aria-hidden="true" className={`absolute inset-x-1 top-1 flex h-3.5 items-center justify-between ${isPast ? "opacity-55" : ""}`}>
          <span className="w-3">{option.is_bank_holiday && <Star size={12} />}</span>
          {Mark && <Mark.icon size={14} strokeWidth={3.5} className={Mark.colour} />}
          <span className="w-3">{isConfirmed && !lockingIn && <Lock size={12} className="text-[#7DFF62]" />}</span>
        </span>
      )}
      <span aria-hidden="true" className={isToday ? "underline decoration-[#E8C98F] decoration-2 underline-offset-2" : undefined}>{date.getDate()}</span>
      <span aria-hidden="true" className={`h-4 whitespace-nowrap text-[13px] font-semibold ${tally?.yes ? (isPast ? "text-[#7DFF62]/60" : "text-[#7DFF62]") : "text-[#C9C4B8]"}`}>
        {tally?.yes ? `${tally.yes} in` : ""}
      </span>
      {lockingIn && <LockInFlourish onDone={() => onLockInShown(iso)} />}
    </button>
  );
}

// --- Month Grid ---
export function MonthGrid({ year, month, poll, tallies, myUserId, onOpenDay, confirmedDates, freshLocks, onLockInShown, focusIso, isCurrentMonth = false }: { year: number, month: number, poll: PollWithDetails, tallies: Map<string, OptionTally>, myUserId?: string, onOpenDay: (option: PollOption, date: Date) => void, confirmedDates: Set<string>, freshLocks: ReadonlySet<string>, onLockInShown: (iso: string) => void, focusIso?: string | null, isCurrentMonth?: boolean }) {
  const monthName = new Date(year, month, 1).toLocaleDateString("en-GB", { month: "long" });

  // Header numbers: game nights on offer this month, and how many you're in for.
  const { nights, myIns, locked } = useMemo(() => {
    const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
    const ids = new Set<string>();
    let lockedCount = 0;
    for (const o of poll.options) {
      if (!o.game_date.startsWith(prefix)) continue;
      ids.add(o.id);
      if (confirmedDates.has(o.game_date)) lockedCount++;
    }
    const mine = myUserId
      ? poll.rsvps.filter((r) => r.user_id === myUserId && r.response === "yes" && ids.has(r.poll_option_id)).length
      : 0;
    return { nights: ids.size, myIns: mine, locked: lockedCount };
  }, [year, month, poll, myUserId, confirmedDates]);

  // Build calendar days
  const days = useMemo(() => {
    const start = new Date(year, month, 1);
    const end = new Date(year, month + 1, 0);

    // Pad start (0=Sun, 1=Mon)
    let startOffset = start.getDay() - 1;
    if (startOffset === -1) startOffset = 6; // Sunday is 6th index in Mon-first week

    const paddedDays: (Date | null)[] = Array(startOffset).fill(null);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      paddedDays.push(new Date(d));
    }
    return paddedDays;
  }, [year, month]);

  return (
    <div className="pt-5">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="text-[19px] font-bold leading-tight text-white">
          {monthName} {year}
          {isCurrentMonth && <span className="ml-2 text-[14.5px] font-semibold text-[#E8C98F]">this month</span>}
        </h3>
        <p className="flex flex-wrap items-center gap-x-3 text-[14.5px] font-semibold text-[#C9C4B8]">
          <span>{nights} {nights === 1 ? "night" : "nights"}</span>
          {myIns > 0 && <span className="text-[#7DFF62]">You&apos;re in {myIns}</span>}
          {locked > 0 && (
            <span className="inline-flex items-center gap-1 text-[#7DFF62]">
              <Lock size={13} aria-hidden="true" />
              {locked} locked
            </span>
          )}
        </p>
      </div>

      <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[13px] font-semibold text-[#C9C4B8]" aria-hidden="true">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((date, i) => {
          if (!date) return <div key={`empty-${i}`} />;

          const iso = toIsoDate(date);
          const option = poll.options.find(o => o.game_date === iso);
          const tally = option ? tallies.get(option.id) : null;
          const myVote = (myUserId && option) ? poll.rsvps.find(r => r.poll_option_id === option.id && r.user_id === myUserId)?.response : null;
          return (
            <DayCell
              key={iso}
              date={date}
              iso={iso}
              option={option}
              tally={tally}
              myVote={myVote}
              isConfirmed={confirmedDates.has(iso)}
              onOpen={(opt) => onOpenDay(opt, date)}
              isFocused={focusIso === iso}
              justLocked={freshLocks.has(iso)}
              onLockInShown={onLockInShown}
            />
          );
        })}
      </div>
    </div>
  );
}
