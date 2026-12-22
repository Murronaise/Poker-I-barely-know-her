// One month's calendar grid — split out of PollsCalendarClient.tsx because
// it's a pure display piece: given a poll, its tallies and a handful of
// callbacks, it lays out the month's days and triggers LockInFlourish on a
// freshly-locked night. PollsCalendarClient still owns all the state
// (pollsAggregated, confirmedDates, freshLocks) and every Supabase call;
// this file only owns how the grid and its day cells look.
//
// FoilEdge and toIsoDate are small page-local pieces duplicated here rather
// than shared — same convention already used for these across the app
// (e.g. FoilEdge in src/app/account/page.tsx, toIsoDate in
// src/components/home/use-next-game.ts and src/lib/bank-holidays.ts).

import { useMemo } from "react";
import { Lock, Star } from "lucide-react";
import { todayUk } from "@/lib/format";
import type { OptionTally, PollOption, PollWithDetails, RsvpResponse } from "@/lib/polls";
import LockInFlourish from "./LockInFlourish";

// --- Foil edge: the thin lit strip along a card's top, same family as the
// ticket cards on Home/Games. Static (no animation), so nothing to contain. ---
const FOIL_TONES = {
  green: "via-[#39FF14]/70",
  cyan: "via-cyan-300/60",
  amber: "via-amber-300/70",
  red: "via-red-400/70",
} as const;

function FoilEdge({ tone = "green" }: { tone?: keyof typeof FOIL_TONES }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute top-0 inset-x-6 h-px bg-gradient-to-r from-transparent ${FOIL_TONES[tone]} to-transparent`}
    />
  );
}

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

/**
 * Colour classes for one day cell, keyed only on vote state (never on
 * bank-holiday — that's shown separately via a small star icon so the
 * legend's 4 colours keep one meaning each, matching <VoteLegend />).
 */
export function dayCellColorClasses(option: PollOption | undefined, myVote: RsvpResponse | null | undefined, isPast: boolean): string {
  // Perf: up to ~190 of these render at once, so the ordinary branches are flat
  // colours and borders only — no blur, no shadow. Glow is kept to "you're in"
  // (one per vote you've cast) and hover, which only touches one cell at a time.
  if (!option) return "border-transparent text-white/25 font-medium cursor-default";
  if (isPast) {
    if (myVote === "yes") return "border-white/20 bg-white/10 text-white/70 cursor-pointer";
    if (myVote === "maybe") return "border-yellow-500/20 bg-yellow-500/[0.04] text-yellow-500/45 cursor-pointer";
    if (myVote === "no") return "border-red-500/15 bg-red-500/[0.04] text-red-500/45 cursor-pointer";
    return "border-white/[0.06] bg-black/25 text-white/25 cursor-pointer";
  }
  if (myVote === "yes") return "border-[#39FF14] bg-[#39FF14] text-black font-black shadow-[0_0_12px_rgba(57,255,20,0.45)] hover:bg-[#5bff3f] cursor-pointer";
  if (myVote === "maybe") return "border-yellow-400/70 bg-yellow-400/15 text-yellow-200 font-bold hover:border-yellow-300 hover:bg-yellow-400/25 cursor-pointer";
  // Diagonal stroke so "no" doesn't rely on red alone.
  if (myVote === "no") return "border-red-500/50 bg-red-500/10 bg-[linear-gradient(135deg,transparent_47%,rgba(239,68,68,0.3)_47%,rgba(239,68,68,0.3)_53%,transparent_53%)] text-red-300/80 hover:border-red-500/80 cursor-pointer";
  return "border-white/15 bg-white/[0.06] text-white/80 font-bold hover:border-[#39FF14]/50 hover:bg-[#39FF14]/[0.08] hover:text-white cursor-pointer";
}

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
  const btnClass = dayCellColorClasses(option, myVote, isPast);
  const lockingIn = justLocked && isConfirmed && !isPast && !!option;
  const iAmIn = myVote === "yes" && !isPast;
  // Extra chrome is only for the rare cells (a locked night, today); every
  // other day stays at the flat look from dayCellColorClasses.
  const lockedLook = isConfirmed && !!option && !isFocused;

  return (
    <button
      id={`day-${iso}`}
      aria-current={isFocused ? "date" : undefined}
      aria-label={dayAriaLabel(date, option, myVote, isConfirmed)}
      className={
        "aspect-square min-h-11 rounded-lg flex flex-col items-center justify-center relative transition-colors border text-sm tabular-nums select-none touch-manipulation scroll-mt-24 " +
        btnClass +
        (lockedLook
          ? isPast
            ? " ring-1 ring-[#39FF14]/30"
            : " ring-2 ring-[#39FF14]/80 ring-offset-1 ring-offset-[#0E1117] shadow-[0_0_14px_rgba(57,255,20,0.45)]"
          : "") +
        (isToday && !isFocused && !lockedLook ? " ring-1 ring-cyan-300/60" : "") +
        (isFocused ? " ring-2 ring-cyan-300 ring-offset-2 ring-offset-[#0E1117] shadow-[0_0_20px_rgba(103,232,249,0.5)]" : "") +
        (lockingIn ? " z-20" : "") // the sparks and "Game on" spill over neighbouring days
      }
      onClick={() => option && onOpen(option)}
      disabled={!option}
      style={{ WebkitTouchCallout: "none" }}
    >
      <span aria-hidden="true" className={tally && tally.yes > 0 ? "-mt-2" : undefined}>{date.getDate()}</span>
      {isToday && (
        <span
          aria-hidden="true"
          className={`absolute top-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full ${iAmIn ? "bg-black/60" : "bg-cyan-300 shadow-[0_0_4px_rgba(103,232,249,0.9)]"}`}
        />
      )}
      {option?.is_bank_holiday && (
        <Star
          size={9}
          aria-hidden="true"
          className={`absolute top-1 left-1 ${iAmIn ? "text-black/55 fill-black/55" : isPast ? "text-amber-400/50 fill-amber-400/50" : "text-amber-400 fill-amber-400"}`}
        />
      )}
      {isConfirmed && option && !lockingIn && (
        <span
          aria-hidden="true"
          className={`absolute top-0.5 right-0.5 flex items-center justify-center w-3.5 h-3.5 rounded-full ${
            iAmIn ? "bg-black/75" : isPast ? "bg-[#39FF14]/20" : "bg-[#39FF14]"
          }`}
        >
          <Lock size={8} strokeWidth={3} className={iAmIn ? "text-[#39FF14]" : isPast ? "text-[#39FF14]/70" : "text-black"} />
        </span>
      )}
      {tally && tally.yes > 0 && (
        <span
          aria-hidden="true"
          className={`absolute bottom-1 left-1/2 -translate-x-1/2 min-w-4 px-1 rounded-full text-xs leading-[15px] font-black text-center ${
            iAmIn
              ? "bg-black/20 text-black/75"
              : isPast
                ? "text-[#39FF14]/40"
                : "bg-[#39FF14]/15 text-[#39FF14]"
          }`}
        >
          {tally.yes}
        </span>
      )}
      {lockingIn && <LockInFlourish onDone={() => onLockInShown(iso)} />}
    </button>
  );
}

// --- Month Grid ---
const MONTH_SUITS = [
  { glyph: "♠", className: "text-[#39FF14]" },
  { glyph: "♥", className: "text-rose-400" },
  { glyph: "♣", className: "text-cyan-300" },
  { glyph: "♦", className: "text-amber-300" },
];

export function MonthGrid({ year, month, poll, tallies, myUserId, onOpenDay, confirmedDates, freshLocks, onLockInShown, focusIso, isCurrentMonth = false }: { year: number, month: number, poll: PollWithDetails, tallies: Map<string, OptionTally>, myUserId?: string, onOpenDay: (option: PollOption, date: Date) => void, confirmedDates: Set<string>, freshLocks: ReadonlySet<string>, onLockInShown: (iso: string) => void, focusIso?: string | null, isCurrentMonth?: boolean }) {
  const monthName = new Date(year, month, 1).toLocaleDateString("en-GB", { month: "long" });
  const suit = MONTH_SUITS[month % MONTH_SUITS.length];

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
    // One per month (3-6 on screen), so this card can carry the blur and glow
    // the ~190 day cells inside it deliberately don't. No overflow-hidden: the
    // lock-in flourish has to spill past the grid's edge.
    <div
      className={`relative h-full rounded-3xl bg-white/[0.04] backdrop-blur-xl border p-4 md:p-5 ${
        isCurrentMonth
          ? "border-[#39FF14]/25 shadow-[0_0_30px_rgba(57,255,20,0.07)]"
          : "border-white/10 shadow-[0_10px_30px_rgba(0,0,0,0.25)]"
      }`}
    >
      <FoilEdge tone={isCurrentMonth ? "green" : "cyan"} />

      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            aria-hidden="true"
            className={`shrink-0 w-9 h-11 rounded-md bg-[#0E1117] border border-white/15 flex flex-col items-center justify-center leading-none shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] ${suit.className}`}
          >
            <span className="text-xs font-black text-white/70">{String(month + 1).padStart(2, "0")}</span>
            <span className="text-lg">{suit.glyph}</span>
          </span>
          <div className="min-w-0">
            <h3 className="text-xl font-black uppercase tracking-[0.12em] leading-none bg-gradient-to-r from-[#39FF14] to-cyan-300 bg-clip-text text-transparent">
              {monthName}
            </h3>
            <p className="mt-1 text-xs font-black tracking-wide text-white/50 tabular-nums">
              {year}
              {isCurrentMonth && <span className="ml-1.5 inline-block tracking-normal text-cyan-300/80">· THIS MONTH</span>}
            </p>
          </div>
        </div>
        <div className="shrink-0 flex flex-col items-end gap-1 text-xs font-black uppercase tracking-wide tabular-nums">
          <span className="text-white/45">{nights} {nights === 1 ? "night" : "nights"}</span>
          {myIns > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-[#39FF14]/10 border border-[#39FF14]/30 text-[#39FF14]">
              You&apos;re in {myIns}
            </span>
          )}
          {locked > 0 && (
            <span className="inline-flex items-center gap-1 text-[#39FF14]/80">
              <Lock size={9} strokeWidth={3} aria-hidden="true" />
              {locked} locked
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center mb-2 pb-2 border-b border-dashed border-white/10">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <div
            key={i}
            className={`text-xs font-black uppercase tracking-wide ${i >= 4 ? "text-cyan-300/80" : "text-white/35"}`}
          >
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((date, i) => {
          if (!date) return <div key={`empty-${i}`} className="aspect-square" />;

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
