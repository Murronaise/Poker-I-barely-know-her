"use client";

// The sheets a points night uses: one player's options, adding someone, and
// counting the chips at the end.

import { useState } from "react";
import { Layers, LogOut, Undo2, UserMinus, UserPlus, type LucideIcon } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { chipCount } from "@/lib/points-night";
import ToolSheet, { DO_IT } from "./ToolSheet";
import type { KnownPlayer } from "./types";

const FIELD =
  "min-h-12 w-full rounded-xl border border-white/15 bg-black/40 px-4 text-lg font-bold tabular-nums text-white placeholder:text-white/40 focus:border-[#A9B4BD] focus:outline-none focus:ring-1 focus:ring-[#A9B4BD]";

function Choice({ icon: Icon, title, words, onClick }: { icon: LucideIcon; title: string; words: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-16 w-full items-center gap-3.5 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-left transition-colors hover:border-[#A9B4BD]/60 active:bg-[#A9B4BD]/10"
    >
      <Icon size={22} className="shrink-0 text-[#C3CCD2]" aria-hidden />
      <span>
        <b className="block text-base font-bold">{title}</b>
        <span className="block text-sm text-white/70">{words}</span>
      </span>
    </button>
  );
}

export function PointsPlayerSheet({
  name,
  out,
  stack,
  onOut,
  onStack,
  onNotOut,
  onStackBack,
  onRemove,
  onClose,
}: {
  name: string;
  out: boolean;
  stack: number;
  /** Null for the last one in, who can't go out. */
  onOut: (() => void) | null;
  onStack: () => void;
  onNotOut: () => void;
  /** Null if they've only had the one. */
  onStackBack: (() => void) | null;
  /** Null when there'd be too few left. */
  onRemove: (() => void) | null;
  onClose: () => void;
}) {
  return (
    <ToolSheet title={name} onClose={onClose}>
      <div className="grid gap-2.5 pt-1">
        {out ? (
          <Choice icon={Undo2} title="Not out after all" words="Puts them back as they were." onClick={onNotOut} />
        ) : (
          onOut && <Choice icon={LogOut} title="Out of chips" words="They've lost the lot." onClick={onOut} />
        )}
        <Choice
          icon={Layers}
          title={out ? "Back in with a new stack" : "Another stack"}
          words={`${chipCount(stack)} more chips. It comes off their score at the end.`}
          onClick={onStack}
        />
        {onStackBack && <Choice icon={Undo2} title="Take a stack back" words={`For a slip. ${chipCount(stack)} fewer chips on the table.`} onClick={onStackBack} />}
        {onRemove && <Choice icon={UserMinus} title="Not playing after all" words="Takes them and their chips off the table." onClick={onRemove} />}
      </div>
    </ToolSheet>
  );
}

export function PointsAddSheet({ known, stack, onAdd, onClose }: { known: KnownPlayer[]; stack: number; onAdd: (name: string, guest: boolean) => void; onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const name = typed.trim();
  return (
    <ToolSheet title="Add a player" onClose={onClose}>
      <p className="mb-3 text-base text-white/80">They start with {chipCount(stack)} chips, the same as everyone.</p>
      {known.length > 0 && (
        <ul className="mb-4 grid grid-cols-2 gap-2">
          {known.map((k) => (
            <li key={k.name}>
              <button
                type="button"
                onClick={() => onAdd(k.name, false)}
                className="flex min-h-12 w-full items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-2.5 text-left font-bold hover:border-[#A9B4BD]/60"
              >
                <PlayerAvatar name={k.name} avatarUrl={k.avatar_url} size={30} />
                <span className="truncate">{k.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <label htmlFor="points-guest" className="mb-1.5 block text-sm font-bold text-white/80">
        Or a guest, just for tonight
      </label>
      <input id="points-guest" value={typed} onChange={(e) => setTyped(e.target.value)} maxLength={40} placeholder="Their name" className={FIELD} />
      <button type="button" disabled={!name} onClick={() => onAdd(name, true)} className={`${DO_IT} mt-3 flex items-center justify-center gap-2`}>
        <UserPlus size={20} aria-hidden /> Add guest
      </button>
    </ToolSheet>
  );
}

/** Chips as typed: digits only, so "2,500" and "2 500" both work. */
const toChips = (typed: string | undefined): number | null => {
  const digits = (typed ?? "").replace(/\D/g, "");
  return digits ? Number(digits) : null;
};

export function PointsCountSheet({
  players,
  total,
  onDone,
  onClose,
}: {
  /** Everyone still in. */
  players: { name: string; avatar_url?: string }[];
  /** Every chip on the table. */
  total: number;
  onDone: (chips: Record<string, number>) => void;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState<Record<string, string>>({});
  const blank = players.filter((p) => toChips(typed[p.name]) === null);
  const gap = total - players.reduce((sum, p) => sum + (toChips(typed[p.name]) ?? 0), 0);
  // Once there's only one left to count, they've got whatever's missing.
  const rest = blank.length === 1 && players.length > 1 && gap > 0 ? blank[0].name : null;
  // Every chip's been found, so anyone left blank hasn't got any.
  const ready = gap === 0;
  return (
    <ToolSheet title="Count the chips" onClose={onClose}>
      <div
        aria-live="polite"
        className={`mb-3 rounded-2xl border px-4 py-3 ${
          ready ? "border-[#7DFF62]/50 bg-[#7DFF62]/10" : gap < 0 ? "border-red-400/60 bg-red-500/10" : "border-white/15 bg-black/30"
        }`}
      >
        <p className={`text-2xl font-black tabular-nums ${ready ? "text-[#7DFF62]" : gap < 0 ? "text-red-300" : ""}`}>
          {ready ? "All there" : gap < 0 ? `${chipCount(-gap)} too many` : `${chipCount(gap)} to find`}
        </p>
        <p className="text-sm text-white/75 tabular-nums">{chipCount(total)} chips on the table</p>
      </div>
      <ul className="grid gap-2">
        {players.map((p) => (
          <li key={p.name} className="flex items-center gap-3">
            <PlayerAvatar name={p.name} avatarUrl={p.avatar_url} size={38} />
            <span className="min-w-0 flex-1 truncate text-base font-bold">{p.name}</span>
            {rest === p.name && (
              <button
                type="button"
                onClick={() => setTyped({ ...typed, [p.name]: String(gap) })}
                className="min-h-11 shrink-0 rounded-xl border border-[#A9B4BD]/50 px-3 text-sm font-bold text-[#DFE5E9]"
              >
                The rest
              </button>
            )}
            <input
              aria-label={`${p.name}'s chips`}
              inputMode="numeric"
              value={typed[p.name] ?? ""}
              onChange={(e) => setTyped({ ...typed, [p.name]: e.target.value.replace(/\D/g, "").slice(0, 9) })}
              placeholder="0"
              className={`${FIELD} !w-28 shrink-0 text-right`}
            />
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={!ready}
        onClick={() => onDone(Object.fromEntries(players.map((p) => [p.name, toChips(typed[p.name]) ?? 0])))}
        className={`${DO_IT} mt-4`}
      >
        See who won
      </button>
    </ToolSheet>
  );
}
