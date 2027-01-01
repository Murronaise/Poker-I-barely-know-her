"use client";

// The tournament table's pop-ups: somebody's knocked out, and the ••• menu.

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { motion, useReducedMotion } from "framer-motion";
import { Check, Handshake, Undo2, UserPlus, X } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { chipWords, cupMoney, ordinal } from "@/lib/tournament";
import type { KnownPlayer, PlayerState } from "./types";

export const GOLD =
  "rounded-2xl bg-[linear-gradient(#f3d184,#c9973a)] font-black text-[#1d1503] shadow-[inset_0_1px_0_rgba(255,255,255,0.5),0_3px_0_rgba(0,0,0,0.55)] active:translate-y-px disabled:opacity-40";
export const QUIET = "rounded-2xl border border-white/25 bg-white/[0.07] font-bold text-white active:translate-y-px disabled:opacity-40";

function Sheet({ title, words, art, onClose, children }: { title: string; words?: string; art?: string; onClose: () => void; children: ReactNode }) {
  const still = useReducedMotion();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  // On <body>: the page's own layer sits under the site's top bar (see CountUpSheet).
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tournament-sheet"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-end bg-black/80 text-white backdrop-blur-md md:justify-center md:p-6"
    >
      {art && <Image src={art} alt="" width={522} height={616} className="pointer-events-none min-h-0 w-auto shrink max-md:max-h-[15rem] md:max-h-[13rem]" />}
      <motion.div
        data-table-look="black"
        initial={still ? false : { y: 40 }}
        animate={{ y: 0 }}
        exit={still ? undefined : { y: 40 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        onClick={(e) => e.stopPropagation()}
        className="table-cloth table-rail max-h-[88%] w-full shrink-0 overflow-y-auto rounded-t-[1.6rem] border-[5px] border-b-0 px-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 md:max-w-md md:rounded-[1.6rem] md:border-b-[5px]"
      >
        <div className="flex items-start gap-2">
          <h2 id="tournament-sheet" className="flex-1 text-2xl font-black leading-tight tracking-tight">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-1.5 -mt-1 flex h-11 w-11 items-center justify-center text-white/70">
            <X size={20} />
          </button>
        </div>
        {words && <p className="text-[15px] text-white/85">{words}</p>}
        {children}
      </motion.div>
    </motion.div>,
    document.body,
  );
}

export function KnockOutSheet({
  player,
  place,
  others,
  bountyPence,
  buyBack,
  onDone,
  onClose,
}: {
  player: string;
  place: number;
  others: PlayerState[];
  bountyPence: number;
  /** What paying again costs and when it stops, or null once it has. */
  buyBack: { pence: number; untilLevel: number } | null;
  onDone: (by: string[], buysBackIn: boolean) => void;
  onClose: () => void;
}) {
  // With two left there's only one person it can have been.
  const [by, setBy] = useState<string[]>(() => (others.length === 1 ? [others[0].name] : []));
  const toggle = (name: string) => others.length > 1 && setBy((b) => (b.includes(name) ? b.filter((n) => n !== name) : [...b, name]));
  const wins = place === 2;
  const bounty = bountyPence > 0;
  return (
    <Sheet
      title={`${player}'s out in ${ordinal(place)}`}
      words={bounty ? `Who knocked them out? They get ${player}'s ${cupMoney(bountyPence)} bounty.` : "Who knocked them out?"}
      art="/tournament/glove.webp"
      onClose={onClose}
    >
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        {others.map((p) => {
          const on = by.includes(p.name);
          return (
            <button
              key={p.name}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(p.name)}
              className={`flex min-h-[3.4rem] min-w-0 items-center gap-2 rounded-2xl px-2.5 text-left font-semibold ${
                on ? "border-2 border-[#E8C98F] bg-[#4a390f]" : "border border-white/20 bg-[#070909]/85"
              }`}
            >
              <PlayerAvatar name={p.name} avatarUrl={p.avatar_url} size={36} />
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              {on && <Check size={17} strokeWidth={3.5} className="shrink-0 text-[#E8C98F]" aria-hidden />}
            </button>
          );
        })}
      </div>
      {others.length > 1 && <p className="my-3 text-center text-[15px] font-bold text-[#E8C98F]">Two players shared it? Tap them both.</p>}
      <button type="button" disabled={by.length === 0} onClick={() => onDone(by, false)} className={`${GOLD} min-h-[3.4rem] w-full px-3 text-base ${others.length > 1 ? "" : "mt-3"}`}>
        {by.length === 0
          ? "Tap who did it"
          : wins
            ? `${player}'s out, ${by[0]} wins`
            : !bounty
              ? `${player}'s out`
              : by.length === 1
                ? `${player}'s out, ${cupMoney(bountyPence)} to ${by[0]}`
                : `${player}'s out, bounty shared`}
      </button>
      {buyBack && (
        <>
          <button type="button" disabled={by.length === 0} onClick={() => onDone(by, true)} className={`${QUIET} mt-2 min-h-[3.4rem] w-full px-3 text-[15px]`}>
            {player} buys back in for {cupMoney(buyBack.pence)}
          </button>
          <p className="mt-2 text-center text-[13px] text-white/75">You can buy back in until level {buyBack.untilLevel} ends</p>
        </>
      )}
    </Sheet>
  );
}

const ROW = "flex min-h-[3.6rem] w-full items-center gap-3 rounded-2xl border border-white/15 bg-[#070909]/85 px-3.5 text-left disabled:opacity-45";

export function TournamentMoreSheet({
  lastOut,
  onUndo,
  canAdd,
  known,
  entryPence,
  onAdd,
  left,
  shareEachPence,
  onShare,
  children,
  onClose,
}: {
  /** The last player knocked out, to put back. */
  lastOut: string | null;
  onUndo: () => void;
  canAdd: boolean;
  known: KnownPlayer[];
  entryPence: number;
  onAdd: (name: string) => void;
  left: number;
  shareEachPence: number;
  onShare: () => void;
  children?: ReactNode;
  onClose: () => void;
}) {
  const [adding, setAdding] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [name, setName] = useState("");
  if (adding)
    return (
      <Sheet title="Somebody's late" words={`They pay ${cupMoney(entryPence)} and start with the same chips as everyone else.`} onClose={onClose}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim()) onAdd(name.trim());
          }}
          className="mt-3 grid gap-3"
        >
          {known.length > 0 && (
            <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto">
              {known.map((k) => (
                <button key={k.name} type="button" aria-pressed={name === k.name} onClick={() => setName(k.name)} className={`min-h-11 rounded-full border px-4 text-[15px] font-semibold ${name === k.name ? "border-[#E8C98F] bg-[#4a390f]" : "border-white/20 bg-[#070909]/85"}`}>
                  {k.name}
                </button>
              ))}
            </div>
          )}
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Or type a name" aria-label="Player's name" className="min-h-12 rounded-2xl border border-white/20 bg-[#070909]/85 px-4 text-base outline-none focus:border-[#E8C98F]" />
          <button type="submit" disabled={!name.trim()} className={`${GOLD} min-h-[3.4rem] px-3 text-base`}>
            {name.trim() ? `Add ${name.trim()}` : "Add them"}
          </button>
        </form>
      </Sheet>
    );
  if (sharing)
    return (
      <Sheet title="Stop here and share it?" words={`The ${left} players left get ${cupMoney(shareEachPence)} each from the prizes, and keep the bounties they've won. Everybody has to agree.`} onClose={onClose}>
        <button type="button" onClick={onShare} className={`${GOLD} mt-3 min-h-[3.4rem] w-full px-3 text-base`}>
          Everybody agrees, share it
        </button>
        <button type="button" onClick={onClose} className={`${QUIET} mt-2 min-h-[3.4rem] w-full px-3 text-base`}>
          Keep playing
        </button>
      </Sheet>
    );
  return (
    <Sheet title="More" onClose={onClose}>
      <div className="mt-2 grid gap-2">
        <button type="button" disabled={!lastOut} onClick={onUndo} className={ROW}>
          <Undo2 size={20} className="shrink-0 text-[#E8C98F]" aria-hidden />
          <span>
            <b className="block">Undo the last knock-out</b>
            <span className="text-sm text-white/70">{lastOut ? `Puts ${lastOut} back as they were` : "Nobody's out yet"}</span>
          </span>
        </button>
        <button type="button" disabled={!canAdd} onClick={() => setAdding(true)} className={ROW}>
          <UserPlus size={20} className="shrink-0 text-[#E8C98F]" aria-hidden />
          <span>
            <b className="block">Somebody&apos;s late</b>
            <span className="text-sm text-white/70">{canAdd ? "Add them to the table" : "Too late to join now"}</span>
          </span>
        </button>
        <button type="button" onClick={() => setSharing(true)} className={ROW}>
          <Handshake size={20} className="shrink-0 text-[#E8C98F]" aria-hidden />
          <span>
            <b className="block">Stop here and share it</b>
            <span className="text-sm text-white/70">Splits the prizes between the {left} left</span>
          </span>
        </button>
        {children}
      </div>
    </Sheet>
  );
}

/** Who's had their one top-up. Tap again to take it back. */
export function TopUpSheet({
  players,
  has,
  pence,
  chips,
  onSwitch,
  onClose,
}: {
  players: readonly { name: string; avatar_url?: string | null }[];
  has: (name: string) => boolean;
  pence: number;
  chips: number;
  onSwitch: (name: string) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Top-ups" words={`${cupMoney(pence)} for another ${chipWords(chips)} chips, once each. Tap everyone who's had theirs.`} onClose={onClose}>
      <div className="mt-3 grid max-h-[50vh] grid-cols-2 gap-2 overflow-y-auto">
        {players.map((p) => (
          <button
            key={p.name}
            type="button"
            aria-pressed={has(p.name)}
            onClick={() => onSwitch(p.name)}
            className={`flex min-h-[3.3rem] min-w-0 items-center gap-2 rounded-2xl border px-2.5 text-left ${has(p.name) ? "border-[#E8C98F] bg-[#4a390f]" : "border-white/20 bg-[#070909]/85"}`}
          >
            <PlayerAvatar name={p.name} avatarUrl={p.avatar_url} size={34} />
            <span className="min-w-0">
              <b className="block truncate text-[15px]">{p.name}</b>
              {has(p.name) && <span className="block text-[13px] text-[#E8C98F]">Topped up</span>}
            </span>
          </button>
        ))}
      </div>
      <button type="button" onClick={onClose} className={`${GOLD} mt-3 min-h-[3.4rem] w-full px-3 text-base`}>
        Done
      </button>
    </Sheet>
  );
}
