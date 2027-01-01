// The day-detail vote sheet — split out of PollsCalendarClient.tsx because
// it's a pure display piece: given the tapped day's data and a handful of
// callbacks, it renders the Yes/Maybe/No picker, a chair for everyone the night
// needs, who else has answered, and the admin confirm/cancel actions. PollsCalendarClient
// still owns all the state (pollsAggregated, confirmedDates, voteSheet) and
// every Supabase call; this file only owns how the sheet looks.
//
// FoilEdge, formatDateLong and the UserMap type are small page-local pieces
// duplicated here rather than shared — same convention already used for
// these across the app (e.g. FoilEdge in src/app/account/page.tsx,
// formatDateLong in src/components/PollLoginPrompt.tsx).

import { siteAddress } from "@/lib/groups/ask-site";
import { Armchair, Check, ChevronRight, HelpCircle, Lock, MessageCirclePlus, Send, Star, UserMinus, X } from "@/components/icons";
import { createPortal } from "react-dom";
import AddedForYou from "@/components/AddedForYou";
import PlayerAvatar from "@/components/PlayerAvatar";
import { Skeleton } from "@/components/Skeleton";
import { whatsappShareUrl } from "@/lib/calendar-share";
import { groupMessage, shortBox, type DropOuts, type NightNow } from "@/lib/drop-out-words";
import { formatStartTime, todayUk } from "@/lib/format";
import type { OptionTally, PollOption, RsvpResponse } from "@/lib/polls";
import { hostTold } from "./answers";

type UserMap = Record<string, { player_name: string; avatar_url: string | null }>;

// --- Foil edge: the thin lit strip along a card's top, same family as the
// ticket cards on Home/Games. Static (no animation), so nothing to contain. ---
const FOIL_TONES = {
  green: "via-[#7DFF62]/70",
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

function formatDateLong(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long",
  });
}

/** "2 in, 2 more makes a game". */
function countLine(yes: number, quorum: number, past: boolean): string {
  if (yes === 0) return past ? "Nobody was in" : "Nobody's in yet";
  if (past) return `${yes} said yes`;
  const short = quorum - yes;
  return short > 0 ? `${yes} in, ${short} more ${short === 1 ? "makes" : "make"} a game` : `${yes} in, enough for a game`;
}

/** A locked-in night without enough people. `dropOuts` is undefined while it's being read, and null if it can't be. */
export type ShortNight = { night: NightNow; dropOuts: DropOuts | null | undefined };

// --- Hosts only: how many more a locked-in night needs, who's pulled out, who's been asked, and a way to ask everyone else ---
function ShortBox({ night, text }: { night: NightNow; text: string | null }) {
  const link = `${window.location.origin}${siteAddress(`/games/poll?date=${night.date}`)}`;
  return (
    <div className="mb-4 rounded-2xl border border-amber-400/35 bg-amber-400/[0.08] p-3.5">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl border border-amber-400/30 bg-amber-400/15 text-amber-300">
          <UserMinus size={19} strokeWidth={2.5} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-base font-black leading-tight text-amber-300">{night.quorum - night.inCount} more needed</p>
          {text === null ? <Skeleton className="mt-2 h-8" /> : <p className="mt-1 text-sm font-semibold leading-snug text-white/80">{text}</p>}
        </div>
      </div>
      <a
        href={whatsappShareUrl(groupMessage(night, link))}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-amber-400/45 bg-amber-400/15 px-3 text-sm font-extrabold text-amber-200 transition-colors hover:border-amber-400/70 hover:bg-amber-400/25"
      >
        <Send size={15} strokeWidth={2.5} aria-hidden="true" />
        Ask the group on WhatsApp
      </a>
    </div>
  );
}

// --- Vote sheet: tap a day to choose Yes/Maybe/No, see who's voted, and (admin) confirm/cancel the night ---
export function VoteSheet({
  state,
  tally,
  myVote,
  myUserId,
  addedBy,
  users,
  isSignedIn,
  isAdmin,
  short,
  quorum,
  onVote,
  onAddAnswer,
  onConfirmDate,
  onCancelNight,
  onClose,
}: {
  state: { option: PollOption; date: Date; isConfirmed: boolean } | null;
  tally: OptionTally | undefined;
  myVote: RsvpResponse | null;
  myUserId: string | undefined;
  /** The host who added each answer that isn't someone's own vote, by the player's user id. */
  addedBy: Readonly<Record<string, string>>;
  users: UserMap;
  isSignedIn: boolean;
  isAdmin: boolean;
  /** Hosts only, while the night's locked in and short. */
  short: ShortNight | null;
  /** How many it takes for a game. */
  quorum: number;
  /** null takes their answer back. */
  onVote: (response: RsvpResponse | null) => void;
  /** Hosts only: add what someone's told them. */
  onAddAnswer?: () => void;
  onConfirmDate: () => void;
  onCancelNight: () => void;
  onClose: () => void;
}) {
  if (!state) return null;
  const { option, date, isConfirmed } = state;
  const dateLabel = formatDateLong(option.game_date);
  const isPastDay = date < todayUk();
  const canConfirm = isAdmin && !isConfirmed && !isPastDay;
  const canCancel = isAdmin && isConfirmed;
  const addedForMe = myUserId && myVote ? addedBy[myUserId] : undefined;
  const says = { yes: tally?.voters.yes ?? [], maybe: tally?.voters.maybe ?? [] };
  const box = short && short.dropOuts !== undefined ? shortBox(short.dropOuts, says, (id) => users[id]?.player_name, new Date()) : null;

  const groups: { key: RsvpResponse; label: string; icon: typeof Check; color: string }[] = [
    { key: "maybe", label: "Maybe", icon: HelpCircle, color: "text-amber-400" },
    { key: "no", label: "Can't make it", icon: X, color: "text-red-400" },
  ];

  const voteButtons: { value: RsvpResponse; label: string; icon: typeof Check; on: string; idle: string }[] = [
    { value: "yes", label: "Yes", icon: Check, on: "bg-[#7DFF62] border-[#7DFF62] text-black shadow-[0_0_18px_rgba(57,255,20,0.45)]", idle: "hover:border-[#7DFF62]/50 hover:text-[#7DFF62]" },
    { value: "maybe", label: "Maybe", icon: HelpCircle, on: "bg-amber-400/20 border-amber-400/70 text-amber-300 shadow-[0_0_14px_rgba(234,179,8,0.25)]", idle: "hover:border-amber-400/50 hover:text-amber-300" },
    { value: "no", label: "No", icon: X, on: "bg-red-500/20 border-red-500/70 text-red-400 shadow-[0_0_14px_rgba(255,111,97,0.25)]", idle: "hover:border-red-500/50 hover:text-red-400" },
  ];

  const yesN = tally?.yes ?? 0;
  const answered = yesN + (tally?.maybe ?? 0) + (tally?.no ?? 0);
  const emptySeats = isPastDay ? 0 : Math.max(0, quorum - yesN);
  const votersOf = (key: RsvpResponse) =>
    (tally?.voters[key] ?? []).map((uid) => ({
      ...(users[uid] ?? { player_name: "Someone", avatar_url: null }),
      uid,
      // "told Toby", and for hosts "asked 6:44pm".
      note: [addedBy[uid] && `told ${hostTold(addedBy[uid], myUserId, users)}`, box?.notes[uid]].filter(Boolean).join(", "),
    }));
  const stubMonth = date.toLocaleDateString("en-GB", { month: "short" }).toUpperCase();
  const stubWeekday = date.toLocaleDateString("en-GB", { weekday: "short" }).toUpperCase();

  // On <body>, above the tab bar (z-50) and the floating "Sign in" card (z-58),
  // which used to sit on top of the names.
  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-3"
      onClick={onClose}
    >
      <div
        className={`relative w-full sm:max-w-sm bg-[#070909]/95 backdrop-blur-xl border rounded-t-3xl sm:rounded-3xl p-5 pt-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 max-h-[90dvh] overflow-y-auto ${
          isConfirmed
            ? "border-[#7DFF62]/35 shadow-[0_-10px_60px_rgba(0,0,0,0.6),0_0_40px_rgba(57,255,20,0.12)]"
            : "border-white/10 shadow-[0_-10px_60px_rgba(0,0,0,0.6)]"
        }`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`${dateLabel}, ${option.label}`}
      >
        <FoilEdge tone={option.is_bank_holiday ? "amber" : "green"} />
        {/* Grab handle, phone only (the sheet rises from the bottom there). */}
        <span aria-hidden="true" className="sm:hidden absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-white/20" />

        <div className="flex items-stretch gap-3.5">
          {/* Date stub, torn off the ticket. */}
          <div
            className={`relative shrink-0 w-16 rounded-xl flex flex-col items-center justify-center py-2 border ${
              isConfirmed
                ? "bg-[#7DFF62]/10 border-[#7DFF62]/40"
                : option.is_bank_holiday
                  ? "bg-amber-400/10 border-amber-400/30"
                  : "bg-white/[0.04] border-white/10"
            }`}
            aria-hidden="true"
          >
            <span className={`text-xs font-black tracking-wider ${isConfirmed ? "text-[#7DFF62]" : "text-cyan-300/80"}`}>{stubMonth}</span>
            <span className="text-[26px] leading-none font-black tabular-nums text-white my-0.5">{date.getDate()}</span>
            <span className="text-xs font-bold tracking-wide text-white/55">{stubWeekday}</span>
          </div>
          <div className="min-w-0 flex-1 flex flex-col justify-center">
            <p className="text-lg font-black tracking-tight leading-tight">{dateLabel}</p>
            <p className="text-sm text-white/60 font-semibold mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="tabular-nums">{formatStartTime(option.start_time)}</span>
              {option.is_bank_holiday && (
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <Star size={11} className="fill-amber-400" aria-hidden="true" />
                  Bank holiday weekend
                </span>
              )}
            </p>
            {isConfirmed && (
              <span className="self-start inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-xs font-black text-black bg-[#7DFF62] shadow-[0_0_10px_rgba(57,255,20,0.5)]">
                <Lock size={10} aria-hidden="true" />
                Confirmed
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="self-start inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/5 border border-white/10 text-white/60 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Perforation between the stub header and the body. */}
        <div aria-hidden="true" className="my-4 h-px bg-[repeating-linear-gradient(to_right,rgba(255,255,255,0.18)_0_4px,transparent_4px_8px)]" />

        {short && <ShortBox night={short.night} text={box?.text ?? null} />}

        {!isPastDay && <div>
          <h3 className="mb-2 text-base font-black tracking-tight">Can you make it?</h3>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Can you make it?">
            {voteButtons.map((b) => {
              const active = myVote === b.value;
              return (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => onVote(b.value)}
                  aria-pressed={active}
                  className={`min-h-16 flex flex-col items-center justify-center gap-1 rounded-xl border text-[15px] font-black transition-all active:scale-95 ${
                    active ? b.on : `bg-white/[0.04] border-white/10 text-white/70 hover:bg-white/[0.08] ${b.idle}`
                  }`}
                >
                  <b.icon size={18} strokeWidth={3} aria-hidden="true" />
                  {b.label}
                </button>
              );
            })}
          </div>
          {!isSignedIn && (
            <p className="text-sm text-white/70 mt-2.5">Tap your answer, then log in to save it.</p>
          )}
          {addedForMe && <AddedForYou host={hostTold(addedForMe, myUserId, users)} className="mt-2.5" />}
          {myVote && (
            <button
              type="button"
              onClick={() => onVote(null)}
              className="-mb-2 mt-1 min-h-11 text-sm font-semibold text-white/65 underline decoration-white/30 underline-offset-4 transition-colors hover:text-white"
            >
              Take back my answer
            </button>
          )}
        </div>}

        {/* A chair for everyone who's in, then empty ones until there's a game. */}
        <div className={isPastDay ? "" : "mt-5"}>
          <h3 className="text-base font-black tracking-tight">{countLine(yesN, quorum, isPastDay)}</h3>
          <ul className="mt-4 grid grid-cols-4 gap-x-1.5 gap-y-4 min-[400px]:grid-cols-5">
            {votersOf("yes").map((u) => (
              <li key={u.uid} className="flex min-w-0 flex-col items-center gap-1 text-center">
                <PlayerAvatar name={u.player_name} avatarUrl={u.avatar_url ?? undefined} size={46} className="rounded-full ring-2 ring-[#7DFF62]/70" />
                <span className="w-full truncate text-sm font-bold leading-tight">{u.uid === myUserId ? "You" : u.player_name}</span>
                {u.note && <span className="text-xs font-semibold leading-tight text-white/65">{u.note}</span>}
              </li>
            ))}
            {Array.from({ length: emptySeats }, (_, i) => (
              <li key={i} aria-hidden="true" className="flex min-w-0 flex-col items-center gap-1">
                <span className="grid h-[46px] w-[46px] place-items-center rounded-full border-2 border-dashed border-white/20 text-white/35">
                  <Armchair size={18} />
                </span>
              </li>
            ))}
          </ul>
        </div>

        {answered > yesN && (
          <div className="mt-4 flex flex-col gap-2.5">
            {groups.map((g) => {
              const voters = votersOf(g.key);
              if (voters.length === 0) return null;
              return (
                <div key={g.key} className="flex items-start gap-2 text-sm leading-snug">
                  <span className={`mt-px inline-flex shrink-0 items-center gap-1.5 font-black ${g.color}`}>
                    <g.icon size={14} strokeWidth={3} aria-hidden="true" />
                    {g.label}
                  </span>
                  <span className="min-w-0 font-semibold text-white/80">
                    {voters.map((u) => `${u.uid === myUserId ? "You" : u.player_name}${u.note ? ` (${u.note})` : ""}`).join(", ")}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {onAddAnswer && !isPastDay && (
          <button
            type="button"
            onClick={onAddAnswer}
            className="mt-4 flex min-h-11 w-full items-center gap-2 rounded-xl border border-cyan-400/30 bg-cyan-400/[0.08] px-3 py-2 text-left text-sm font-extrabold text-cyan-200 transition-colors hover:border-cyan-400/50 hover:bg-cyan-400/15"
          >
            <MessageCirclePlus size={17} strokeWidth={2.5} aria-hidden="true" className="shrink-0 text-cyan-400" />
            Someone told you? Add their answer
            <ChevronRight size={15} strokeWidth={3} aria-hidden="true" className="ml-auto shrink-0 text-white/50" />
          </button>
        )}
        {canConfirm && (
          <button
            type="button"
            onClick={onConfirmDate}
            className="mt-4 w-full min-h-12 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#7DFF62] text-black font-black text-base shadow-[0_0_14px_rgba(57,255,20,0.3)] hover:shadow-[0_0_24px_rgba(57,255,20,0.6)] transition-shadow"
          >
            <Lock size={14} aria-hidden="true" />
            Lock this night in
          </button>
        )}
        {canCancel && (
          <button
            type="button"
            onClick={onCancelNight}
            className="mt-4 w-full min-h-12 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-400 font-black text-base transition-colors"
          >
            Cancel this night
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
