// The day-detail vote sheet — split out of PollsCalendarClient.tsx because
// it's a pure display piece: given the tapped day's data and a handful of
// callbacks, it renders the Yes/Maybe/No picker, a chair for everyone the night
// needs, who else has answered, and the admin confirm/cancel actions. PollsCalendarClient
// still owns all the state (pollsAggregated, confirmedDates, voteSheet) and
// every Supabase call; this file only owns how the sheet looks.
import { siteAddress } from "@/lib/groups/ask-site";
import { Armchair, Check, ChevronRight, HelpCircle, Lock, Send, Star, UserMinus, X } from "@/components/icons";
import { createPortal } from "react-dom";
import AddedForYou from "@/components/AddedForYou";
import PlayerAvatar from "@/components/PlayerAvatar";
import { Skeleton } from "@/components/Skeleton";
import { whatsappShareUrl } from "@/lib/calendar-share";
import { groupMessage, shortBox, type DropOuts, type NightNow } from "@/lib/drop-out-words";
import { formatStartTime, todayUk } from "@/lib/format";
import { Brass } from "@/components/icons";
import { GO, PLAIN, SHEET, STOP, VEIL } from "@/components/vault/kit";
import { ROW, RowWords } from "@/components/vault/Row";
import type { OptionTally, PollOption, RsvpResponse } from "@/lib/polls";
import { hostTold } from "./answers";

type UserMap = Record<string, { player_name: string; avatar_url: string | null }>;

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
    <div className="mb-5">
      <p className="flex items-center gap-2 text-[17px] font-bold text-[#FF9F2E]">
        <UserMinus size={19} strokeWidth={2.5} aria-hidden="true" />
        {night.quorum - night.inCount} more needed
      </p>
      {text === null ? <Skeleton className="mt-2 h-8" /> : <p className="mt-1 text-[15px] leading-snug text-[#C9C4B8]">{text}</p>}
      <a href={whatsappShareUrl(groupMessage(night, link))} target="_blank" rel="noopener noreferrer" className={`${PLAIN} mt-3 w-full`}>
        <Send size={17} aria-hidden="true" />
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

  const voteButtons: { value: RsvpResponse; label: string; icon: typeof Check; on: string }[] = [
    { value: "no", label: "No", icon: X, on: "text-[#FF6F61]" },
    { value: "maybe", label: "Maybe", icon: HelpCircle, on: "text-[#FF9F2E]" },
    { value: "yes", label: "Yes", icon: Check, on: "text-[#7DFF62]" },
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

  // On <body>, above the tab bar (z-50) and the floating "Sign in" card (z-58),
  // which used to sit on top of the names.
  return createPortal(
    <div className={VEIL} onClick={onClose}>
      <div className={`${SHEET} max-h-[90dvh]`} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`${dateLabel}, ${option.label}`}>
        <div className="mb-4 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-[22px] font-bold leading-tight">{dateLabel}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] font-semibold text-[#C9C4B8]">
              <span>{formatStartTime(option.start_time)}</span>
              {option.is_bank_holiday && (
                <span className="inline-flex items-center gap-1">
                  <Star size={13} aria-hidden="true" />
                  Bank holiday weekend
                </span>
              )}
              {isConfirmed && (
                <span className="inline-flex items-center gap-1 text-[#7DFF62]">
                  <Lock size={14} aria-hidden="true" />
                  Confirmed
                </span>
              )}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center text-[#C9C4B8] hover:text-white">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {short && <ShortBox night={short.night} text={box?.text ?? null} />}

        {!isPastDay && <div>
          <h3 className="mb-2 text-[17px] font-bold">Can you make it?</h3>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Can you make it?">
            {voteButtons.map((b) => {
              const active = myVote === b.value;
              return (
                <button
                  key={b.value}
                  type="button"
                  onClick={() => onVote(b.value)}
                  aria-pressed={active}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-[10px] bg-black/60 text-[17px] font-bold transition-colors ${
                    active ? `${b.on} shadow-[inset_0_0_0_2px_currentColor]` : "text-[#C9C4B8] shadow-[inset_0_0_0_1px_#59636B] hover:bg-white/5"
                  }`}
                >
                  <b.icon size={18} strokeWidth={3} aria-hidden="true" />
                  {b.label}
                </button>
              );
            })}
          </div>
          {!isSignedIn && (
            <p className="mt-2.5 text-[15px] text-[#C9C4B8]">Tap your answer, then log in to save it.</p>
          )}
          {addedForMe && <AddedForYou host={hostTold(addedForMe, myUserId, users)} className="mt-2.5" />}
          {myVote && (
            <button
              type="button"
              onClick={() => onVote(null)}
              className="-mb-2 mt-1 min-h-11 text-[15px] font-semibold text-[#C9C4B8] underline decoration-white/30 underline-offset-4 transition-colors hover:text-white"
            >
              Take back my answer
            </button>
          )}
        </div>}

        {/* A chair for everyone who's in, then empty ones until there's a game. */}
        <div className={isPastDay ? "" : "mt-5"}>
          <h3 className="text-[17px] font-bold">{countLine(yesN, quorum, isPastDay)}</h3>
          <ul className="mt-4 grid grid-cols-4 gap-x-1.5 gap-y-4 min-[400px]:grid-cols-5">
            {votersOf("yes").map((u) => (
              <li key={u.uid} className="flex min-w-0 flex-col items-center gap-1 text-center">
                <PlayerAvatar name={u.player_name} avatarUrl={u.avatar_url ?? undefined} size={46} className="rounded-full" />
                <span className="w-full truncate text-[14.5px] font-semibold leading-tight">{u.uid === myUserId ? "You" : u.player_name}</span>
                {u.note && <span className="text-[13px] leading-tight text-[#C9C4B8]">{u.note}</span>}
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
                <div key={g.key} className="flex items-start gap-2 text-[15px] leading-snug">
                  <span className={`mt-px inline-flex shrink-0 items-center gap-1.5 font-bold ${g.color}`}>
                    <g.icon size={14} strokeWidth={3} aria-hidden="true" />
                    {g.label}
                  </span>
                  <span className="min-w-0 text-[#C9C4B8]">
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
            className={`${ROW} mt-3 border-t`}
          >
            <Brass name="message" size={27} />
            <RowWords title="Someone told you?" detail="Add their answer" />
            <ChevronRight size={17} aria-hidden="true" className="shrink-0 text-white/60" />
          </button>
        )}
        {canConfirm && (
          <button
            type="button"
            onClick={onConfirmDate}
            className={`${GO} mt-5 w-full`}
          >
            <Lock size={17} aria-hidden="true" />
            Lock this night in
          </button>
        )}
        {canCancel && (
          <button
            type="button"
            onClick={onCancelNight}
            className={`${STOP} mt-5 w-full`}
          >
            Cancel this night
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
