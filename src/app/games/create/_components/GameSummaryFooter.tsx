"use client";

// The "Tonight's table" sign-off card at the bottom of the create-game
// setup sheet — split out of page.tsx as a pure display piece: it only
// summarises state the page already computed, plus the test-mode toggle
// and the Start button. The page still owns testMode and startGame
// (the actual game-creation submission) unchanged; this file just renders
// the summary chips and calls onTestModeChange / onStart, same as before.

import { venueHere } from "@/lib/groups/settings";
import type { CSSProperties, ReactNode } from "react";
import { CircleDollarSign, Coins, FlaskConical, ListOrdered, MapPin, Timer, Trophy, Users } from "@/components/icons";
import { formatMoney } from "@/lib/money";
import type { ScheduleMode } from "@/components/BlindScheduleEditor";
import { entryPence } from "@/lib/tournament";
import StartButton from "./StartButton";
import type { TournamentSetup } from "./TournamentStep";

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
  chipsEach,
  scheduleMode,
  tournament,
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
  /** Set on a points night: "1,000". */
  chipsEach: string | null;
  scheduleMode: ScheduleMode;
  /** Set when the night is a tournament, which has no blinds or buy-in of its own here. */
  tournament: TournamentSetup | null;
  isAdminUser: boolean;
  testMode: boolean;
  onTestModeChange: (checked: boolean) => void;
  onStart: () => void;
}) {
  return (
    <div
      style={{ "--rise-delay": "400ms" } as CSSProperties}
      className="rise-in relative shrink-0 rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-xl"
    >
      <div className="px-4 pt-3 pb-3">
        <p className="text-xs font-bold text-white/55 mb-2">
          Tonight&apos;s table
        </p>
        <div className="flex flex-wrap gap-1.5">
          <SummaryChip>
            <Users size={11} className="text-[#7DFF62]/70" /> {selectedPlayers.length} seated
          </SummaryChip>
          <SummaryChip>
            <MapPin size={11} className="text-pink-400/70" /> {venue.trim() || venueHere()}
          </SummaryChip>
          {tournament ? (
            <>
              <SummaryChip>
                <Trophy size={11} className="text-yellow-400/70" /> Tournament
              </SummaryChip>
              <SummaryChip>
                <Coins size={11} className="text-[#7DFF62]/70" /> {formatMoney(entryPence(tournament.state) / 100)} each
              </SummaryChip>
              <SummaryChip>
                <Timer size={11} className="text-yellow-400/70" /> about {tournament.hours} hours
              </SummaryChip>
            </>
          ) : (
            <>
          {!chipsEach && <SummaryChip>
            <CircleDollarSign size={11} className="text-cyan-400/70" /> {formatMoney(smallBlind)}/{formatMoney(bigBlind)}
          </SummaryChip>}
          <SummaryChip>
            <Timer size={11} className="text-yellow-400/70" /> {blindTimer}m
          </SummaryChip>
          <SummaryChip>
            <Coins size={11} className="text-[#7DFF62]/70" />{" "}
            {chipsEach ? `${chipsEach} chips each` : defaultBuyIn > 0 ? `${formatMoney(defaultBuyIn)} buy-in` : "Blank buy-in"}
          </SummaryChip>
          {!chipsEach && <SummaryChip>
            <ListOrdered size={11} className="text-cyan-400/70" />{" "}
            {scheduleMode === "double" ? "Blinds double" : scheduleMode === "step" ? "Blinds step up" : scheduleMode === "custom" ? "Custom schedule" : "Manual levels"}
          </SummaryChip>}
            </>
          )}
        </div>
      </div>
      {/* Perforation */}
      <div aria-hidden className="relative h-0 border-t-2 border-dashed border-white/10">
        <span className="absolute -left-2.5 -top-2.5 w-5 h-5 rounded-full bg-[#070909] border-r border-white/10" />
        <span className="absolute -right-2.5 -top-2.5 w-5 h-5 rounded-full bg-[#070909] border-l border-white/10" />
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
              <span className={`text-sm font-black ${testMode ? "text-amber-400" : "text-white/80"}`}>
                Test game
              </span>
              <span className="text-sm text-white/60">
                Try features out. Never counts towards stats, history or settlements, and sends no notifications.
              </span>
            </span>
          </label>
        )}
        <StartButton disabled={selectedPlayers.length < 2} test={testMode && isAdminUser} onStart={onStart} />
        {selectedPlayers.length < 2 && (
          <p className="text-center text-xs font-bold text-red-400/80 animate-pulse mt-1">
            Pick at least two players to start
          </p>
        )}
      </div>
    </div>
  );
}
