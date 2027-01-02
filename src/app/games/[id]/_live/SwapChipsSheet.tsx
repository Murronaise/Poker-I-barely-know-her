"use client";

// Small chips for big ones, or the other way, for anybody at the table, the host included. It suggests what comes
// back, and both sides have to be worth the same. Nobody's money changes, so there's nothing to agree with their phone.

import { useState } from "react";
import { Check, Minus, Plus } from "@/components/icons";
import { ChipSwatch } from "@/components/ChipRows";
import PlayerAvatar from "@/components/PlayerAvatar";
import Seg from "@/components/vault/Seg";
import type { ChipDenom } from "@/lib/chip-count";
import { exchangeBalance, suggestSwap, type ChipCountMap } from "@/lib/chip-requests";
import { formatMoneyPence } from "@/lib/money";
import { playSound } from "@/lib/sound-pack";
import { PILL, PILL_OFF } from "./cardSheet";
import ToolSheet, { DO_IT } from "./ToolSheet";

const STEP = "inline-flex h-11 w-10 shrink-0 items-center justify-center bg-white/[0.07] text-white/75 transition-colors hover:bg-white/15 active:bg-[#7DFF62]/20 disabled:text-white/25";

export default function SwapChipsSheet({
  players,
  set,
  onSwap,
  onClose,
}: {
  /** Whoever still has chips. */
  players: { name: string; avatar_url?: string }[];
  set: ChipDenom[];
  onSwap: (name: string, giving: ChipCountMap, receiving: ChipCountMap) => void;
  onClose: () => void;
}) {
  const [who, setWho] = useState<string | null>(null);
  const [bigger, setBigger] = useState(true);
  const [giving, setGiving] = useState<ChipCountMap>({});
  // Null until they choose for themselves: until then it's the suggestion.
  const [picked, setPicked] = useState<ChipCountMap | null>(null);
  const receiving = picked ?? suggestSwap(set, giving, bigger);
  const { givingPence, receivingPence, balanced } = exchangeBalance(set, giving, receiving);
  const gap = givingPence - receivingPence;

  if (!who) {
    return (
      <ToolSheet title="Swap chips" onClose={onClose}>
        <p className="text-[15px] text-[#C9C4B8]">{players.length ? "Who's swapping?" : "Nobody has any chips to swap."}</p>
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          {players.map((p) => (
            <button key={p.name} type="button" onClick={() => setWho(p.name)} className={`${PILL} ${PILL_OFF} min-h-14 min-w-0`}>
              <PlayerAvatar name={p.name} avatarUrl={p.avatar_url} size={32} className="shrink-0 rounded-full" />
              <span className={`min-w-0 flex-1 truncate text-left ${p.name.length > 9 ? "text-[14px] tracking-tight" : "text-[16px]"}`}>{p.name}</span>
            </button>
          ))}
        </div>
      </ToolSheet>
    );
  }

  const stepper = (d: ChipDenom, side: "give" | "get") => {
    const from = side === "give" ? giving : receiving;
    const n = from[d.id] ?? 0;
    const words = `${d.label} ${side === "give" ? "handed over" : "coming back"}`;
    const put = (next: number) => {
      const map = { ...from, [d.id]: Math.max(0, Math.min(9_999, next)) };
      if (side === "give") setGiving(map);
      else setPicked(map);
    };
    return (
      <span className="flex shrink-0 items-center overflow-hidden rounded-xl border border-white/10 bg-black/40">
        <button type="button" disabled={!n} aria-label={`One fewer ${words}`} onClick={() => { playSound("count", { gain: 0.7 }); put(n - 1); }} className={STEP}>
          <Minus size={16} aria-hidden="true" />
        </button>
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={words}
          value={n || ""}
          placeholder="0"
          onFocus={(e) => e.target.select()}
          onChange={(e) => put(Number(e.target.value.replace(/\D/g, "")))}
          className="h-11 w-9 bg-transparent text-center text-[18px] font-bold tabular-nums placeholder:text-white/30 focus:bg-black/60 focus:outline-none"
        />
        <button type="button" aria-label={`One more ${words}`} onClick={() => { playSound("count"); put(n + 1); }} className={STEP}>
          <Plus size={16} aria-hidden="true" />
        </button>
      </span>
    );
  };

  return (
    <ToolSheet
      title={`${who}: swap chips`}
      onClose={onClose}
      dock={
        <button type="button" disabled={!balanced} onClick={() => onSwap(who, giving, receiving)} className={DO_IT}>
          {balanced ? `Swap ${formatMoneyPence(givingPence)}` : "Swap them"}
        </button>
      }
    >
      <Seg
        label="Which way"
        options={[{ key: "up", label: "For bigger chips" }, { key: "down", label: "For smaller chips" }]}
        value={bigger ? "up" : "down"}
        onChange={(way) => { setBigger(way === "up"); setPicked(null); }}
      />
      <div className="mt-3 flex items-end justify-end gap-2 text-center text-[14px] leading-tight text-[#C9C4B8]">
        <span className="w-[118px]">Hands over<b className="block text-[18px] tabular-nums text-white">{formatMoneyPence(givingPence)}</b></span>
        <span className="w-[118px]">Gets back<b className="block text-[18px] tabular-nums text-white">{formatMoneyPence(receivingPence)}</b></span>
      </div>
      <ul className="mt-1.5">
        {set.map((d) => (
          <li key={d.id} className="flex items-center justify-end gap-2 border-t border-white/10 py-1.5">
            <span className="mr-auto flex min-w-0 flex-col items-center text-[13px] font-bold tabular-nums"><ChipSwatch color={d.color} size={24} />{d.pence < 100 ? `${d.pence}p` : formatMoneyPence(d.pence).replace(/\.00$/, "")}</span>
            {stepper(d, "give")}
            {stepper(d, "get")}
          </li>
        ))}
      </ul>
      <div role="status" className="flex min-h-14 flex-wrap items-center justify-center gap-x-3 pt-2 text-center text-[15px]">
        {!givingPence ? (
          <span className="text-[#C9C4B8]">Add the chips {who} is handing over.</span>
        ) : balanced ? (
          <span className="flex items-center gap-1.5 font-bold text-[#7DFF62]"><Check size={18} aria-hidden="true" />Both sides are worth the same</span>
        ) : (
          <>
            <span className="font-bold text-[#FF9F2E]">{formatMoneyPence(Math.abs(gap))} {gap > 0 ? "still to choose" : "too much coming back"}</span>
            {picked && <button type="button" onClick={() => setPicked(null)} className="min-h-11 px-2 font-bold text-[#7DFF62]">Work it out for me</button>}
          </>
        )}
      </div>
    </ToolSheet>
  );
}
