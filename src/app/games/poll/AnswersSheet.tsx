// "Who's said what" (5.10): the host's sheet for adding what people have told
// them. Everyone's listed with a square per night, and tapping a name opens it in
// place. answers.ts decides what a tap means; useHostAnswers saves it.

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import { Check, ChevronDown, ChevronUp, Loader2, Send, X } from "lucide-react";
import LoadErrorNotice from "@/components/LoadErrorNotice";
import PlayerAvatar from "@/components/PlayerAvatar";
import { nightPart } from "@/components/home/night-bits";
import { SentPanel, useSendInvite } from "@/components/invite/SendInvite";
import type { Answer } from "@/lib/host-answers";
import type { PollOption, Rsvp, RsvpResponse } from "@/lib/polls";
import { allOf, ANSWER_WORDS, countIn, groupRows, howLine, personKey, type AnswerPerson, type AnswerRow } from "./answers";
import type { HostAnswers } from "./use-host-answers";

type UserMap = Record<string, { player_name: string; avatar_url: string | null }>;

const RESPONSES: RsvpResponse[] = ["yes", "maybe", "no"];
const ON: Record<RsvpResponse, string> = {
  yes: "border-[#39FF14] bg-[#39FF14] text-[#07130a] shadow-[0_0_12px_rgba(57,255,20,0.28)]",
  maybe: "border-yellow-400/65 bg-yellow-400/20 text-yellow-300",
  no: "border-red-500/60 bg-red-500/15 text-red-400",
};
// A name, then a column per night. The headings and the rows have to line up.
const COLUMNS =
  "grid items-center gap-x-1 grid-cols-[minmax(0,1fr)_repeat(var(--nights),36px)] min-[360px]:gap-x-1.5 min-[360px]:grid-cols-[minmax(0,1fr)_repeat(var(--nights),44px)]";

/** Scrolls a card's last buttons into view, but never its name out of it. */
function reveal(list: HTMLElement, card: Element, smooth: boolean) {
  const box = list.getBoundingClientRect();
  const at = card.getBoundingClientRect();
  const below = Math.min(at.bottom + 12 - box.bottom, at.top - box.top);
  if (below > 0) list.scrollBy({ top: below, behavior: smooth ? "smooth" : "auto" });
}

function Square({ answer }: { answer: Answer | null }) {
  return (
    <span className={`grid h-9 place-items-center rounded-[10px] border text-[17px] font-black transition-colors ${answer ? ON[answer.response] : "border-dashed border-white/15 text-white/35"}`}>
      {!answer ? "–" : answer.response === "maybe" ? "?" : answer.response === "yes" ? <Check size={17} strokeWidth={3} /> : <X size={17} strokeWidth={3} />}
    </span>
  );
}

function PersonCard({ row, nights, open, hostId, users, delay, invite, onToggle, onTap, onInvite }: {
  row: AnswerRow;
  nights: PollOption[];
  open: boolean;
  hostId: string;
  users: UserMap;
  delay: number;
  invite: ReturnType<typeof useSendInvite>;
  onToggle: (row: AnswerRow, card: Element) => void;
  onTap: HostAnswers["tap"];
  onInvite: (person: AnswerPerson) => void;
}) {
  const { person, says } = row;
  const mine = person.userId === hostId;
  const name = mine ? "You" : person.name;
  const line = !open ? howLine(row, hostId, users) : mine ? "What's your answer?" : `What did ${name} say?`;
  const summary = nights.map((n, i) => `${nightPart(n.game_date, { weekday: "long" })} ${says[i] ? ANSWER_WORDS[says[i].response].toLowerCase() : "no answer"}`);
  const quick = "flex min-h-11 items-center justify-center gap-[7px] rounded-xl border border-white/15 bg-white/5 px-1 text-[13px] font-extrabold transition-all hover:bg-white/10 active:scale-[0.97] min-[360px]:text-sm";

  return (
    <li
      data-open={open || undefined}
      style={{ "--rise-delay": `${delay}ms` } as CSSProperties}
      className={`rise-in mb-[5px] rounded-[15px] border transition-[border-color,box-shadow] duration-200 ${
        open
          ? "border-cyan-400/55 bg-[linear-gradient(rgba(34,211,238,0.09),rgba(255,255,255,0.03))] px-[11px] pb-3 pt-2.5 shadow-[0_0_26px_rgba(34,211,238,0.13)]"
          : "border-white/[0.09] bg-white/[0.045] hover:border-white/20"
      }`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${name}: ${summary.join(", ")}`}
        onClick={(e) => onToggle(row, e.currentTarget.parentElement!)}
        className={`w-full select-none rounded-[14px] text-left focus-visible:outline-2 focus-visible:outline-cyan-300 ${open ? "flex min-h-11 items-center justify-between gap-2" : `${COLUMNS} px-2.5 py-1.5`}`}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <PlayerAvatar name={person.name} avatarUrl={person.photo} size={open ? 42 : 36} festiveHat="none" className="rounded-full border border-white/15" />
          <span className="min-w-0">
            <span className={`block font-extrabold leading-tight ${open ? "text-lg [overflow-wrap:anywhere]" : "truncate text-base"}`}>{name}</span>
            {line && <span className="block text-[12.5px] font-semibold leading-tight text-white/60">{line}</span>}
          </span>
        </span>
        {open ? (
          <ChevronUp size={20} strokeWidth={3} className="mr-1.5 shrink-0 text-white/65" aria-hidden="true" />
        ) : (
          nights.map((n, i) => <Square key={n.id} answer={says[i]} />)
        )}
      </button>

      {open && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: "easeOut" }}>
          {nights.length > 1 && (
            <div className="mb-2.5 mt-[11px] grid grid-cols-2 gap-[7px]">
              <button type="button" onClick={() => void onTap(person, nights, says, "yes")} className={quick}>
                <Check size={15} strokeWidth={3} className="shrink-0 text-[#39FF14]" aria-hidden="true" />
                In for {allOf(nights)}
              </button>
              <button type="button" onClick={() => void onTap(person, nights, says, "no")} className={quick}>
                <X size={15} strokeWidth={3} className="shrink-0 text-red-400" aria-hidden="true" />
                Can&apos;t do {nights.length === 2 ? "either" : "any"}
              </button>
            </div>
          )}
          {nights.map((night, i) => (
            <div
              key={night.id}
              role="group"
              aria-label={nightPart(night.game_date, { weekday: "long", day: "numeric", month: "long" })}
              className="mt-1.5 grid grid-cols-[44px_repeat(3,minmax(0,1fr))] items-center gap-[5px] min-[360px]:grid-cols-[56px_repeat(3,minmax(0,1fr))] min-[360px]:gap-1.5"
            >
              <span aria-hidden="true" className="text-[15px] font-extrabold leading-none">
                {nightPart(night.game_date, { weekday: "short" })}
                <span className="mt-0.5 block text-xs font-bold text-white/60">{nightPart(night.game_date, { day: "numeric", month: "short" })}</span>
              </span>
              {RESPONSES.map((r) => {
                const on = says[i]?.response === r;
                return (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={on}
                    onClick={() => void onTap(person, [night], [says[i]], r)}
                    className={`flex min-h-[46px] items-center justify-center gap-1 rounded-xl border text-[13px] font-extrabold transition-all active:scale-95 min-[360px]:gap-1.5 min-[360px]:text-[14.5px] ${on ? ON[r] : "border-white/10 bg-white/[0.045] text-white/80 hover:bg-white/10"}`}
                  >
                    {r === "yes" && <Check size={15} strokeWidth={3} aria-hidden="true" />}
                    {r === "no" && <X size={15} strokeWidth={3} aria-hidden="true" />}
                    {ANSWER_WORDS[r]}
                  </button>
                );
              })}
            </div>
          ))}
          <div className="mt-[11px] flex items-center justify-between gap-2.5">
            <p className="text-[13px] font-semibold leading-snug text-white/65">
              {!person.onApp
                ? "Not on the app yet. Their answers will be there when they join."
                : `Counts straight away.${mine ? "" : ` ${name} can change it on the app.`}`}
            </p>
            {!person.onApp && (
              <button
                type="button"
                onClick={() => onInvite(person)}
                disabled={invite.busy !== null}
                className="flex min-h-11 shrink-0 items-center gap-[7px] rounded-xl border border-cyan-400/50 bg-cyan-400/10 px-3.5 text-sm font-extrabold text-cyan-300 transition-colors hover:bg-cyan-400/20 disabled:opacity-60"
              >
                {invite.busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
                {invite.busy ? "Making it…" : person.invited ? "Send again" : "Send invite"}
              </button>
            )}
          </div>
          {invite.sent && <SentPanel sent={invite.sent} onClose={invite.clear} className="mt-3" />}
        </motion.div>
      )}
    </li>
  );
}

export function AnswersSheet({ nights, rsvps, answers, hostId, users, onClose }: {
  /** One weekend's nights, in order. Never empty. */
  nights: PollOption[];
  rsvps: readonly Rsvp[];
  answers: HostAnswers;
  hostId: string;
  users: UserMap;
  onClose: () => void;
}) {
  const titleId = useId();
  const smooth = !useReducedMotion();
  const sheetRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const invite = useSendInvite();
  const [open, setOpen] = useState<string | null>(null);
  // Who's listed as answered. Only set as a card's opened, so nobody moves while it's being filled in.
  const [held, setHeld] = useState<ReadonlySet<string> | null>(null);
  const [showOthers, setShowOthers] = useState(false);
  /** Where the card just tapped was on the screen. */
  const tappedAt = useRef<number | null>(null);

  const rows = answers.rowsFor(nights);
  const answeredNow = () => new Set(rows.filter((r) => r.answered).map((r) => personKey(r.person)));
  const shown = held ?? answeredNow();
  const { waiting, answered, others } = groupRows(rows, shown, hostId);
  const counts = countIn(nights, rows, rsvps);

  const toggle = (row: AnswerRow, card: Element) => {
    const key = personKey(row.person);
    if (open === key) return setOpen(null);
    tappedAt.current = card.getBoundingClientRect().top;
    const next = answeredNow();
    // Everyone else moves to where they belong now, but not the one being tapped.
    if (shown.has(key)) next.add(key);
    else next.delete(key);
    setHeld(next);
    setOpen(key);
    invite.clear();
  };

  useLayoutEffect(() => {
    const list = listRef.current;
    const card = list?.querySelector("[data-open]");
    if (!list || !card || tappedAt.current === null) return;
    // The last card has just shut, so the list has shifted: put this one back under the finger.
    list.scrollTop += card.getBoundingClientRect().top - tappedAt.current;
    tappedAt.current = null;
    reveal(list, card, smooth);
  }, [open, smooth]);

  useEffect(() => {
    const card = listRef.current?.querySelector("[data-open]");
    if (invite.sent && listRef.current && card) reveal(listRef.current, card, smooth);
  }, [invite.sent, smooth]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    sheetRef.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const sendInvite = async (person: AnswerPerson) => {
    if (await invite.send(person.name)) answers.markInvited(person.name);
  };

  const card = (row: AnswerRow, i: number) => (
    <PersonCard
      key={personKey(row.person)}
      row={row}
      nights={nights}
      open={open === personKey(row.person)}
      hostId={hostId}
      users={users}
      delay={Math.min(i, 9) * 25}
      invite={invite}
      onToggle={toggle}
      onTap={answers.tap}
      onInvite={(person) => void sendInvite(person)}
    />
  );
  const group = (label: string, list: AnswerRow[]) =>
    list.length > 0 && (
      <>
        <h3 className="mx-0.5 mb-1.5 mt-2.5 flex items-center gap-[7px] text-xs font-black uppercase tracking-[0.13em] text-white/60">
          {label}
          <span className="rounded-full bg-white/10 px-[7px] py-px tracking-normal tabular-nums text-white">{list.length}</span>
        </h3>
        <ul>{list.map(card)}</ul>
      </>
    );

  const first = nights[0].game_date;
  const last = nights[nights.length - 1].game_date;
  const span = (options: Intl.DateTimeFormatOptions) => [...new Set([first, last].map((d) => nightPart(d, options)))].join("–");

  // On <body>, above the tab bar and the "Sign in" card, like the vote sheet.
  return createPortal(
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 sm:items-center sm:p-3"
    >
      <motion.div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        initial={{ y: 60 }}
        animate={{ y: 0 }}
        exit={{ y: 60, transition: { duration: 0.18, ease: "easeIn" } }}
        transition={{ type: "spring", damping: 30, stiffness: 340 }}
        onClick={(e) => e.stopPropagation()}
        style={{ "--nights": nights.length } as CSSProperties}
        className="relative flex h-[92dvh] w-full max-w-md flex-col rounded-t-3xl border border-b-0 border-white/10 bg-[#0E1117] px-3.5 pt-6 text-[#FAFAFA] shadow-[0_-10px_60px_rgba(0,0,0,0.6)] outline-none sm:h-[min(88dvh,800px)] sm:rounded-3xl sm:border-b"
      >
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[#39FF14]/70 to-transparent" />
        <span aria-hidden="true" className="absolute left-1/2 top-2 h-1 w-10 -translate-x-1/2 rounded-full bg-white/20 sm:hidden" />

        <div className="flex items-center gap-[13px]">
          <div aria-hidden="true" className="min-w-[66px] shrink-0 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-2 text-center">
            <span className="block text-xs font-black uppercase tracking-wider text-cyan-300/85">{span({ month: "short" })}</span>
            <span className="block whitespace-nowrap text-[21px] font-black leading-tight tracking-tight tabular-nums">{span({ day: "numeric" })}</span>
          </div>
          <div className="min-w-0">
            <h2 id={titleId} className="text-xl font-black leading-tight tracking-tight">Who&apos;s said what</h2>
            <p className="mt-[3px] text-sm font-semibold leading-snug text-white/65">Tap a name to add their answer.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1 -mt-1.5 ml-auto grid size-11 shrink-0 place-items-center self-start rounded-full border border-white/10 bg-white/5 text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X size={18} strokeWidth={3} aria-hidden="true" />
          </button>
        </div>
        <div aria-hidden="true" className="mb-[9px] mt-[13px] h-px shrink-0 bg-[repeating-linear-gradient(to_right,rgba(255,255,255,0.18)_0_4px,transparent_4px_8px)]" />

        {answers.people ? (
          <>
            <div className={`${COLUMNS} shrink-0 px-[11px] pb-2`}>
              <span />
              {nights.map((n, i) => (
                <span key={n.id} className="whitespace-nowrap text-center text-xs font-black uppercase leading-[1.3] tracking-wide text-white/75">
                  {nightPart(n.game_date, { weekday: "short" })}
                  {nights.length < 4 && <span className="max-[359px]:hidden"> {nightPart(n.game_date, { day: "numeric" })}</span>}
                  <span className="block normal-case tabular-nums text-[#39FF14]">{counts[i]} in</span>
                </span>
              ))}
            </div>
            <div ref={listRef} className="-mx-3.5 min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 pb-[calc(1.125rem+env(safe-area-inset-bottom))]">
              {group("No answer yet", waiting)}
              {group("Answered", answered)}
              {others.length > 0 && (
                <button
                  type="button"
                  aria-expanded={showOthers}
                  onClick={() => setShowOthers((now) => !now)}
                  className="mt-1 flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-1 text-left text-sm font-semibold text-white/65 transition-colors hover:text-white"
                >
                  {others.length} more on your players list who {others.length === 1 ? "hasn't" : "haven't"} played
                  <ChevronDown size={16} aria-hidden="true" className={`shrink-0 transition-transform ${showOthers ? "rotate-180" : ""}`} />
                </button>
              )}
              {showOthers && <ul className="mt-1">{others.map(card)}</ul>}
            </div>
          </>
        ) : answers.failed ? (
          <LoadErrorNotice what="the players" onRetry={() => void answers.load()} className="mt-6" />
        ) : (
          <div role="status" aria-label="Loading the players" className="mt-10">
            {Array.from({ length: 7 }, (_, i) => (
              <div key={i} className="mb-[5px] h-[50px] animate-pulse rounded-[15px] bg-white/5" />
            ))}
          </div>
        )}
      </motion.div>
    </motion.div>,
    document.body,
  );
}
