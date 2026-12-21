"use client";

// The "Tonight's table" sign-off card at the bottom of the create-game
// setup sheet — split out of page.tsx as a pure display piece: it only
// summarises state the page already computed, plus the test-mode toggle
// and the Start button. The page still owns testMode and startGame
// (the actual game-creation submission) unchanged; this file just renders
// the summary chips and calls onTestModeChange / onStart, same as before.

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { CircleDollarSign, Coins, FlaskConical, ListOrdered, MapPin, Play, Timer, Users } from "lucide-react";
import { DEFAULT_VENUE } from "@/lib/local-store";
import { formatMoney } from "@/lib/money";
import type { ScheduleMode } from "@/components/BlindScheduleEditor";

function SummaryChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 max-w-full text-xs font-bold tabular-nums px-2 py-1 rounded-lg bg-black/30 border border-white/10 text-white/75 [&>svg]:shrink-0 truncate">
      {children}
    </span>
  );
}

export default function GameSummaryFooter({
  selectedPlayers,
  venue,
  smallBlind,
  bigBlind,
  blindTimer,
  defaultBuyIn,
  scheduleMode,
  isAdminUser,
  testMode,
  onTestModeChange,
  onStart,
}: {
  selectedPlayers: string[];
  venue: string;
  smallBlind: number;
  bigBlind: number;
  blindTimer: number;
  defaultBuyIn: number;
  scheduleMode: ScheduleMode;
  isAdminUser: boolean;
  testMode: boolean;
  onTestModeChange: (checked: boolean) => void;
  onStart: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: 0.4, ease: "easeOut" }}
      className="relative shrink-0 rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-xl"
    >
      <div className="px-4 pt-3 pb-3">
        <p className="font-mono text-[11px] md:text-xs font-bold tracking-[0.3em] uppercase text-white/55 mb-2">
          Tonight&apos;s table
        </p>
        <div className="flex flex-wrap gap-1.5">
          <SummaryChip>
            <Users size={11} className="text-[#39FF14]/70" /> {selectedPlayers.length} seated
          </SummaryChip>
          <SummaryChip>
            <MapPin size={11} className="text-pink-400/70" /> {venue.trim() || DEFAULT_VENUE}
          </SummaryChip>
          <SummaryChip>
            <CircleDollarSign size={11} className="text-cyan-400/70" /> {formatMoney(smallBlind)}/{formatMoney(bigBlind)}
          </SummaryChip>
          <SummaryChip>
            <Timer size={11} className="text-yellow-400/70" /> {blindTimer}m
          </SummaryChip>
          <SummaryChip>
            <Coins size={11} className="text-[#39FF14]/70" />{" "}
            {defaultBuyIn > 0 ? `${formatMoney(defaultBuyIn)} buy-in` : "Blank buy-in"}
          </SummaryChip>
          <SummaryChip>
            <ListOrdered size={11} className="text-cyan-400/70" />{" "}
            {scheduleMode === "double" ? "Auto-double" : scheduleMode === "custom" ? "Custom schedule" : "Manual levels"}
          </SummaryChip>
        </div>
      </div>
      {/* Perforation */}
      <div aria-hidden className="relative h-0 border-t-2 border-dashed border-white/10">
        <span className="absolute -left-2.5 -top-2.5 w-5 h-5 rounded-full bg-[#0E1117] border-r border-white/10" />
        <span className="absolute -right-2.5 -top-2.5 w-5 h-5 rounded-full bg-[#0E1117] border-l border-white/10" />
      </div>
      <div className="flex flex-col gap-2 p-3">
        {isAdminUser && (
          <label
            className={`flex items-center gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-colors ${
              testMode
                ? "bg-amber-400/10 border-amber-400/60"
                : "bg-black/20 border-white/10 border-dashed hover:border-amber-400/40"
            }`}
          >
            <input
              type="checkbox"
              checked={testMode}
              onChange={(e) => onTestModeChange(e.target.checked)}
              className="w-5 h-5 accent-amber-400 shrink-0"
            />
            <FlaskConical className={testMode ? "text-amber-400" : "text-white/55"} size={18} />
            <span className="flex flex-col min-w-0">
              <span className={`text-sm font-black tracking-widest uppercase ${testMode ? "text-amber-400" : "text-white/80"}`}>
                Test game
              </span>
              <span className="text-xs text-white/60">
                Try features out. Never counts towards stats, history or settlements, and sends no notifications.
              </span>
            </span>
          </label>
        )}
        <button
          onClick={onStart}
          disabled={selectedPlayers.length < 2}
          className={`w-full py-3.5 rounded-xl font-black text-lg tracking-widest uppercase flex items-center justify-center gap-3 transition-all active:scale-[0.98] ${
            selectedPlayers.length < 2
              ? "bg-white/10 text-white/50 cursor-not-allowed"
              : testMode && isAdminUser
                ? "bg-amber-400 text-black hover:bg-amber-300 shadow-[0_0_30px_rgba(251,191,36,0.4)]"
                : "bg-[#39FF14] text-black hover:bg-[#32e011] shadow-[0_0_30px_rgba(57,255,20,0.4)]"
          }`}
        >
          {testMode && isAdminUser ? <FlaskConical size={18} /> : <Play fill="currentColor" size={18} />}
          {testMode && isAdminUser ? "Start Test Session" : "Start Session"}
        </button>
        {selectedPlayers.length < 2 && (
          <p className="text-center text-xs font-bold tracking-widest uppercase text-red-400/80 animate-pulse mt-1">
            Select at least 2 players to start
          </p>
        )}
      </div>
    </motion.div>
  );
}
