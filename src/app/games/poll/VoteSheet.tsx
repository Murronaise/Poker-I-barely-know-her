// The day-detail vote sheet — split out of PollsCalendarClient.tsx because
// it's a pure display piece: given the tapped day's data and a handful of
// callbacks, it renders the Yes/Maybe/No picker, the split bar, who's voted
// in each group, and the admin confirm/cancel actions. PollsCalendarClient
// still owns all the state (pollsAggregated, confirmedDates, voteSheet) and
// every Supabase call; this file only owns how the sheet looks.
//
// FoilEdge, formatDateLong and the UserMap type are small page-local pieces
// duplicated here rather than shared — same convention already used for
// these across the app (e.g. FoilEdge in src/app/account/page.tsx,
// formatDateLong in src/components/PollLoginPrompt.tsx).

import { Check, ChevronRight, HelpCircle, Lock, MessageCirclePlus, Send, Star, UserMinus, Users, X } from "lucide-react";
import { createPortal } from "react-dom";
import AddedForYou from "@/components/AddedForYou";
import { optimizedAvatarSrc } from "@/components/PlayerAvatar";
import { Skeleton } from "@/components/Skeleton";
import { whatsappShareUrl } from "@/lib/calendar-share";
import { groupMessage, shortBox, type DropOuts, type NightNow } from "@/lib/drop-out-words";
import { todayUk } from "@/lib/format";
import type { OptionTally, PollOption, RsvpResponse } from "@/lib/polls";
import { hostTold } from "./answers";

type UserMap = Record<string, { player_name: string; avatar_url: string | null }>;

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

function formatDateLong(iso: string): string {
  return new Date(iso + "T00:00:00").toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
}

/** A locked-in night without enough people. `dropOuts` is undefined while it's being read, and null if it can't be. */
export type ShortNight = { night: NightNow; dropOuts: DropOuts | null | undefined };

// --- Hosts only: how many more a locked-in night needs, who's pulled out, who's been asked, and a way to ask everyone else ---
function ShortBox({ night, text }: { night: NightNow; text: string | null }) {
  const link = `${window.location.origin}/games/poll?date=${night.date}`;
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
    { key: "yes", label: "In", icon: Check, color: "text-[#39FF14]" },
    { key: "maybe", label: "Maybe", icon: HelpCircle, color: "text-yellow-400" },
    { key: "no", label: "Can't make it", icon: X, color: "text-red-400" },
  ];

  const voteButtons: { value: RsvpResponse; label: string; icon: typeof Check; on: string; idle: string }[] = [
    { value: "yes", label: "Yes", icon: Check, on: "bg-[#39FF14] border-[#39FF14] text-black shadow-[0_0_18px_rgba(57,255,20,0.45)]", idle: "hover:border-[#39FF14]/50 hover:text-[#39FF14]" },
    { value: "maybe", label: "Maybe", icon: HelpCircle, on: "bg-yellow-400/20 border-yellow-400/70 text-yellow-300 shadow-[0_0_14px_rgba(234,179,8,0.25)]", idle: "hover:border-yellow-400/50 hover:text-yellow-300" },
    { value: "no", label: "No", icon: X, on: "bg-red-500/20 border-red-500/70 text-red-400 shadow-[0_0_14px_rgba(239,68,68,0.25)]", idle: "hover:border-red-500/50 hover:text-red-400" },
  ];

  const yesN = tally?.yes ?? 0;
  const maybeN = tally?.maybe ?? 0;
  const noN = tally?.no ?? 0;
  const answered = yesN + maybeN + noN;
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
        className={`relative w-full sm:max-w-sm bg-[#0E1117]/95 backdrop-blur-xl border rounded-t-3xl sm:rounded-3xl p-5 pt-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 max-h-[85vh] overflow-y-auto ${
          isConfirmed
            ? "border-[#39FF14]/35 shadow-[0_-10px_60px_rgba(0,0,0,0.6),0_0_40px_rgba(57,255,20,0.12)]"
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
                ? "bg-[#39FF14]/10 border-[#39FF14]/40"
                : option.is_bank_holiday
                  ? "bg-amber-400/10 border-amber-400/30"
                  : "bg-white/[0.04] border-white/10"
            }`}
            aria-hidden="true"
          >
            <span className={`text-xs font-black tracking-wider ${isConfirmed ? "text-[#39FF14]" : "text-cyan-300/80"}`}>{stubMonth}</span>
            <span className="text-[26px] leading-none font-black tabular-nums text-white my-0.5">{date.getDate()}</span>
            <span className="text-xs font-bold tracking-wide text-white/55">{stubWeekday}</span>
          </div>
          <div className="min-w-0 flex-1 flex flex-col justify-center">
            <p className="text-lg font-black tracking-tight leading-tight">{dateLabel}</p>
            <p className="text-sm text-white/60 font-semibold mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="tabular-nums">{option.start_time.slice(0, 5)}</span>
              {option.is_bank_holiday && (
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <Star size={11} className="fill-amber-400" aria-hidden="true" />
                  Bank holiday weekend
                </span>
              )}
            </p>
            {isConfirmed && (
              <span className="self-start inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full text-xs font-black tracking-wider uppercase text-black bg-[#39FF14] shadow-[0_0_10px_rgba(57,255,20,0.5)]">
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

        <div>
          <p className="text-xs font-black tracking-[0.16em] uppercase text-white/55 mb-2">Your RSVP</p>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Your RSVP">
            {voteButtons.map((b) => {
              const active = myVote === b.value;
              return (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => onVote(b.value)}
                  aria-pressed={active}
                  className={`min-h-16 flex flex-col items-center justify-center gap-1 rounded-xl border text-xs md:text-sm font-black uppercase tracking-widest transition-all active:scale-95 ${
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
        </div>

        {answered > 0 && (
          // Split bar: everyone who's answered, by answer.
          <div className="mt-5" aria-hidden="true">
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-white/5 gap-px">
              {yesN > 0 && <span className="h-full bg-[#39FF14] shadow-[0_0_8px_rgba(57,255,20,0.6)]" style={{ width: `${(yesN / answered) * 100}%` }} />}
              {maybeN > 0 && <span className="h-full bg-yellow-400/80" style={{ width: `${(maybeN / answered) * 100}%` }} />}
              {noN > 0 && <span className="h-full bg-red-500/70" style={{ width: `${(noN / answered) * 100}%` }} />}
            </div>
            <div className="mt-1.5 flex justify-between text-xs font-black tracking-wider uppercase tabular-nums">
              <span className="text-[#39FF14]">{yesN} in</span>
              <span className="text-yellow-400/80">{maybeN} maybe</span>
              <span className="text-red-400/80">{noN} out</span>
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-col gap-4 max-h-56 overflow-y-auto pr-1">
          {groups.map((g) => {
            const voters = (tally?.voters[g.key] ?? []).map((uid) => ({
              ...(users[uid] ?? { player_name: "Unknown", avatar_url: null }),
              uid,
              // "told Toby", and for hosts "asked 18:44".
              note: [addedBy[uid] && `told ${hostTold(addedBy[uid], myUserId, users)}`, box?.notes[uid]].filter(Boolean).join(", "),
            }));
            if (voters.length === 0) return null;
            return (
              <div key={g.key}>
                <p className={`text-xs font-black tracking-[0.12em] uppercase mb-2 flex items-center gap-1.5 ${g.color}`}>
                  <g.icon size={12} strokeWidth={3} aria-hidden="true" />
                  {g.label} ({voters.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {voters.map((u) => (
                    <div
                      key={u.uid}
                      className={`flex items-center gap-2 rounded-full border pl-0.5 pr-3 py-0.5 ${
                        g.key === "yes"
                          ? "bg-[#39FF14]/[0.07] border-[#39FF14]/25"
                          : g.key === "maybe"
                            ? "bg-yellow-400/[0.06] border-yellow-400/20"
                            : "bg-red-500/[0.06] border-red-500/20"
                      }`}
                    >
                      {u.avatar_url ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img {...optimizedAvatarSrc(u.avatar_url, 36)} alt="" className="w-7 h-7 rounded-full object-cover border border-white/10 bg-white/5" />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center border border-white/10">
                          <span className="text-xs font-black text-white/60">{u.player_name.charAt(0).toUpperCase()}</span>
                        </div>
                      )}
                      <span className="text-sm font-bold">
                        {u.player_name}
                        {u.note && <span className="ml-0.5 text-[12.5px] font-semibold text-white/60"> {u.note}</span>}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {answered === 0 && (
            <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-4 py-5 text-center">
              <Users size={20} className="mx-auto mb-1.5 text-white/25" aria-hidden="true" />
              <p className="text-white/60 text-sm font-semibold">No one&apos;s answered yet</p>
              <p className="text-white/50 text-xs mt-0.5">Be the first to call it.</p>
            </div>
          )}
        </div>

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
            className="mt-5 w-full min-h-11 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#39FF14] text-black font-black uppercase text-sm tracking-widest shadow-[0_0_14px_rgba(57,255,20,0.3)] hover:shadow-[0_0_24px_rgba(57,255,20,0.6)] transition-shadow"
          >
            <Lock size={14} aria-hidden="true" />
            Confirm this date
          </button>
        )}
        {canCancel && (
          <button
            type="button"
            onClick={onCancelNight}
            className="mt-5 w-full min-h-11 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-400 font-black uppercase text-sm tracking-widest transition-colors"
          >
            Cancel this game night
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
