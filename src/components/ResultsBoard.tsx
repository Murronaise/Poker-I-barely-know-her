"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Crown } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { formatCurrency } from "@/lib/format";

type Row = {
  name: string;
  net: number;
  buyIn: number;
  cashOut: number;
  food: number;
  /** One-night guest: no profile page to link to. */
  guest?: boolean;
};

/**
 * A night's results as one winners-and-losers board: every player on a shared
 * zero line, wins growing right and losses left, so the whole table fits on a
 * phone screen. `rows` must already be sorted best first.
 */
export default function ResultsBoard({
  rows,
  avatarMap,
}: {
  rows: Row[];
  avatarMap: Record<string, string | null | undefined>;
}) {
  // Phones open one row at a time; from md up every row shows its figures.
  const [open, setOpen] = useState<string | null>(rows[0]?.name ?? null);
  const reduceMotion = useReducedMotion();
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.net)));

  return (
    <div className="-mx-5 -mt-5 md:mx-0 md:mt-0 md:rounded-2xl md:border md:border-white/10 overflow-hidden">
      <div className="flex justify-between gap-2 px-3 py-2.5 text-[11px] font-black tracking-widest uppercase">
        <span className="text-red-400">Lost</span>
        <span className="text-white/40 md:hidden">Tap for details</span>
        <span className="text-[#39FF14]">Won</span>
      </div>
      <ul>
        {rows.map((p, i) => {
          const up = p.net >= 0;
          const winner = i === 0 && p.net > 0;
          const isOpen = open === p.name;
          return (
            <li key={p.name} className={`border-t border-white/[0.06] ${winner ? "bg-yellow-400/[0.07]" : ""}`}>
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : p.name)}
                aria-expanded={isOpen}
                className="w-full flex items-center gap-2.5 px-3 py-2 min-h-[52px] text-left md:cursor-default"
              >
                <PlayerAvatar
                  name={p.name}
                  avatarUrl={avatarMap[p.name]}
                  size={36}
                  className={`rounded-full border-2 shrink-0 ${winner ? "border-yellow-400" : "border-white/15"}`}
                />
                <span className="flex-1 min-w-0">
                  <span className="flex items-center justify-between gap-2 text-sm font-black">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{p.name}</span>
                      {winner && <Crown size={13} aria-label="Winner" className="shrink-0 fill-yellow-400 text-yellow-400" />}
                      {p.guest && (
                        <span className="shrink-0 rounded-full border border-cyan-400/40 bg-cyan-400/10 px-1.5 py-px text-[10px] font-black uppercase tracking-widest text-cyan-300">
                          Guest
                        </span>
                      )}
                    </span>
                    <span className={`tabular-nums whitespace-nowrap ${up ? "text-[#39FF14]" : "text-red-400"}`}>
                      {formatCurrency(p.net, true)}
                    </span>
                  </span>
                  <span aria-hidden="true" className="relative block h-2.5 mt-1.5 rounded-full bg-white/5">
                    <motion.span
                      initial={reduceMotion ? false : { scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.5, delay: i * 0.05, ease: "easeOut" }}
                      style={{ width: `${(Math.abs(p.net) / max) * 50}%`, originX: up ? 0 : 1 }}
                      className={`absolute inset-y-0 block ${
                        up
                          ? "left-1/2 rounded-r-full bg-[#39FF14] shadow-[0_0_10px_rgba(57,255,20,0.4)]"
                          : "right-1/2 rounded-l-full bg-red-400 shadow-[0_0_10px_rgba(248,113,113,0.4)]"
                      }`}
                    />
                    <span className="absolute left-1/2 -top-[3px] -bottom-[3px] w-0.5 bg-white/35" />
                  </span>
                </span>
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                  className={`md:hidden shrink-0 text-white/30 transition-transform ${isOpen ? "rotate-180" : ""}`}
                />
              </button>
              <div
                className={`${isOpen ? "flex" : "hidden md:flex"} flex-wrap items-center gap-x-3 md:gap-x-4 gap-y-1 pl-3 md:pl-[58px] pr-3 pb-2.5 text-xs font-semibold text-white/50 tabular-nums`}
              >
                <span className="whitespace-nowrap">In {formatCurrency(p.buyIn)}</span>
                <span className="whitespace-nowrap">Out {formatCurrency(p.cashOut)}</span>
                {p.food > 0 && <span className="whitespace-nowrap text-yellow-400/80">Food {formatCurrency(p.food)}</span>}
                {!p.guest && (
                  <Link
                    href={`/profile/${encodeURIComponent(p.name.toLowerCase().replace(/ /g, "-"))}`}
                    className="ml-auto min-h-8 inline-flex items-center whitespace-nowrap font-black uppercase tracking-widest text-white/60 hover:text-[#39FF14]"
                  >
                    Profile →
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
