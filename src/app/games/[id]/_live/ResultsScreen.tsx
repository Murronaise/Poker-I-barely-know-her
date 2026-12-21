"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useReducedMotion } from "framer-motion";
import { Check, History, LoaderCircle, Plus, RefreshCw, Scale, TriangleAlert, UserRound, Users } from "lucide-react";
import LeaderboardShifts from "@/components/LeaderboardShifts";
import UnlockedAchievements from "@/components/UnlockedAchievements";
import GameReactions from "@/components/GameReactions";
import ShareResultsButton from "@/components/ShareResultsButton";
import TestGameBanner from "@/components/TestGameBanner";
import type { PlayerState } from "./types";
import { GuestBadge } from "./PlayerRosterRows";
import StandingsTable from "./StandingsTable";
import { formatMoneyPence } from "@/lib/money";
import { markRevealed, shouldReveal } from "@/lib/standings-reveal";

// Felt-and-rail pieces shared with the live table (see TableAudit): a dark
// padded rail round a green felt face, and a stitched seam just inside it.
const RAIL =
  "relative isolate overflow-hidden rounded-[1.5rem] border-[5px] border-[#14100c] bg-[#0a0d0b] bg-[radial-gradient(ellipse_at_50%_0%,rgba(22,101,52,0.34),rgba(8,30,17,0.45)_55%,rgba(0,0,0,0.65))] shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_0_1px_rgba(255,255,255,0.06),0_18px_50px_rgba(0,0,0,0.55)]";
const SEAM =
  "absolute inset-1.5 rounded-[1.05rem] border border-dashed border-white/[0.07] pointer-events-none -z-10";
/** A note slipped onto the rail: sunk well with a coloured stripe down its left edge. */
const NOTE =
  "relative mt-4 flex items-start gap-3 rounded-xl border border-white/[0.07] bg-black/45 shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)] pl-5 pr-4 py-3 before:absolute before:left-0 before:inset-y-2.5 before:w-[3px] before:rounded-r-full";
/** Tactile button that presses down into the rail. */
const BTN =
  "min-h-11 px-5 py-3 rounded-xl font-bold tracking-widest uppercase text-sm border shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_0_rgba(0,0,0,0.55)] active:translate-y-px active:shadow-[0_1px_0_rgba(0,0,0,0.55)] transition-[border-color,box-shadow,background-color,transform]";

/** Shown when a game was opened with nobody at the table. */
export function NoPlayersScreen() {
  return (
    <main className="flex-1 min-h-0 flex items-center justify-center px-6 py-10 text-[#FAFAFA]">
      {/* Look: an empty table — the felt-and-rail card with nobody seated. */}
      <div className={`${RAIL} max-w-md w-full text-center p-8`}>
        <div aria-hidden className={SEAM} />
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full border-2 border-dashed border-[#39FF14]/40 bg-black/45 shadow-[inset_0_2px_6px_rgba(0,0,0,0.6)] mb-5">
          <Users className="text-[#39FF14]" size={26} />
        </div>
        <h2 className="text-2xl font-black tracking-tight uppercase mb-2">No Players</h2>
        <p className="text-white/60 mb-6 text-base">This session has no players configured. Set up a new game to start tracking.</p>
        <Link
          href="/games/create"
          className="inline-flex items-center gap-2 px-6 py-3 bg-[#39FF14] text-black font-black tracking-widest uppercase rounded-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_4px_0_rgba(0,0,0,0.55),0_0_30px_rgba(57,255,20,0.35)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_4px_0_rgba(0,0,0,0.55),0_0_40px_rgba(57,255,20,0.55)] active:translate-y-[3px] active:shadow-[0_1px_0_rgba(0,0,0,0.55)] transition-[box-shadow,transform]"
        >
          <Plus size={18} />
          Configure Session
        </Link>
      </div>
    </main>
  );
}

/** Opened a live link for a game that has already been saved to history. */
export function FinishedGameScreen({ gameId }: { gameId: string }) {
  return (
    <main className="flex-1 min-h-0 flex items-center justify-center px-6 py-10 text-[#FAFAFA]">
      <div className={`${RAIL} max-w-md w-full text-center p-8`}>
        <div aria-hidden className={SEAM} />
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full border-2 border-dashed border-[#39FF14]/40 bg-black/45 shadow-[inset_0_2px_6px_rgba(0,0,0,0.6)] mb-5">
          <Check className="text-[#39FF14]" size={26} />
        </div>
        <h2 className="text-2xl font-black tracking-tight uppercase mb-2">Game Finished</h2>
        <p className="text-white/60 mb-6 text-base">This game has ended and its results are saved.</p>
        <Link
          href={`/games/history/${encodeURIComponent(gameId)}`}
          className="inline-flex items-center gap-2 px-6 py-3 bg-[#39FF14] text-black font-black tracking-widest uppercase rounded-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_4px_0_rgba(0,0,0,0.55),0_0_30px_rgba(57,255,20,0.35)] active:translate-y-[3px] active:shadow-[0_1px_0_rgba(0,0,0,0.55)] transition-[box-shadow,transform]"
        >
          <History size={18} />
          See the results
        </Link>
      </div>
    </main>
  );
}

/**
 * Where the save has got to. "already-saved": this id is in history from
 * another device, and nothing was overwritten.
 */
export type ResultsSaveState = "saving" | "saved" | "failed" | "already-saved";

/** Headline for each state. Practice games are never saved, so always "done". */
const HEADLINES: Record<ResultsSaveState, { eyebrow: string; title: string; sub: string }> = {
  saving: { eyebrow: "Closing the table", title: "Saving Game", sub: "Keep this page open for a moment." },
  saved: { eyebrow: "Table closed", title: "Game Finalized", sub: "Final settlement report." },
  failed: { eyebrow: "Table still open", title: "Not Saved Yet", sub: "The game isn't in history yet." },
  "already-saved": {
    eyebrow: "Nothing overwritten",
    title: "Already Saved",
    sub: "This game was already ended on another device.",
  },
};

/** Final settlement report after "End Game". */
export default function ResultsScreen({
  gameId,
  players,
  venue,
  isTest,
  saveState,
  chipDiscrepancyPence,
  onRetry,
  onBackToTable,
}: {
  gameId: string;
  players: PlayerState[];
  venue: string;
  isTest: boolean;
  saveState: ResultsSaveState;
  /** Try the save again after it failed. */
  onRetry: () => void;
  /** Set when a chip mismatch was auto-balanced evenly before finalizing
   * (positive = over the pot, negative = short); null/0 when it wasn't. */
  chipDiscrepancyPence?: number | null;
  onBackToTable: () => void;
}) {
  // In `games` now, which is where the share image and reactions read from.
  const saved = saveState === "saved";
  const shown: ResultsSaveState = isTest ? "saved" : saveState;
  const headline = HEADLINES[shown];
  const alarm = shown === "failed" || shown === "already-saved";

  // Food is intentionally excluded from the finalized ranking — it
  // settles separately at the table, not as part of the chip pot.
  const ranked = [...players]
    .map((p) => ({ ...p, net: (p.cashOut || 0) - p.buyIn }))
    .sort((a, b) => b.net - a.net);

  const hasDiscrepancy = !!chipDiscrepancyPence;

  // One-night guests are part of tonight's record above, but never of the
  // lifetime panels below (leaderboard moves, achievements).
  const guests = ranked.filter((p) => p.guest);
  const registered = players.filter((p) => !p.guest);

  // AN2: the drumroll reveal plays the first time this game's results appear,
  // and never for people who've asked their device for reduced motion.
  const reduceMotion = !!useReducedMotion();
  const [revealing, setRevealing] = useState(
    () => !reduceMotion && shouldReveal({ gameId, playerCount: players.length }),
  );
  useEffect(() => {
    markRevealed(gameId);
  }, [gameId]);

  return (
    <main className="flex-1 min-h-0 overflow-auto px-6 xl:px-12 py-6 text-[#FAFAFA]">
      {isTest && <TestGameBanner ended />}
      <div className="max-w-4xl mx-auto">
        {/* Look: closing out the table — a dealer-button style badge, then
            the last hand laid out on the felt below. */}
        <div className="flex items-center gap-4 mb-5">
          <div className="shrink-0 w-12 h-12 rounded-full border-[3px] border-[#14100c] bg-[radial-gradient(circle_at_50%_35%,rgba(57,255,20,0.25),rgba(8,30,17,0.9))] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_0_0_1px_rgba(57,255,20,0.3),0_0_18px_rgba(57,255,20,0.25)] flex items-center justify-center">
            <div className="w-9 h-9 rounded-full border border-dashed border-[#39FF14]/50 flex items-center justify-center">
              {shown === "saving" ? (
                <LoaderCircle className="text-[#39FF14] motion-safe:animate-spin" size={18} strokeWidth={3} />
              ) : alarm ? (
                <TriangleAlert className="text-yellow-400" size={18} strokeWidth={3} />
              ) : (
                <Check className="text-[#39FF14]" size={18} strokeWidth={3} />
              )}
            </div>
          </div>
          <div className="min-w-0" role="status">
            <p className="text-[11px] font-bold uppercase tracking-widest text-white/60">{headline.eyebrow}</p>
            <h1
              className={`text-2xl md:text-3xl font-black tracking-tight uppercase leading-none mt-0.5 ${
                alarm ? "text-yellow-400" : ""
              }`}
            >
              {headline.title}
            </h1>
            <p className="text-white/60 mt-1 text-base">{headline.sub}</p>
          </div>
        </div>

        {shown === "failed" && (
          <div className={`${NOTE} mt-0 mb-5 flex-wrap items-center before:bg-yellow-400/80`} role="alert">
            <p className="text-sm text-white/70 flex-1 min-w-[12rem]">
              The save didn&apos;t go through. Your numbers are still on this phone, so don&apos;t close the app:
              check your signal (and that you&apos;re still signed in), then save again.
            </p>
            <button
              type="button"
              onClick={onRetry}
              className={`${BTN} inline-flex items-center gap-2 border-yellow-400/50 bg-yellow-400/15 text-yellow-300 hover:border-yellow-400/80`}
            >
              <RefreshCw size={16} />
              Save again
            </button>
          </div>
        )}

        {shown === "already-saved" && (
          <div className={`${NOTE} mt-0 mb-5 flex-wrap items-center before:bg-yellow-400/80`} role="alert">
            <p className="text-sm text-white/70 flex-1 min-w-[12rem]">
              The figures below are from this phone and weren&apos;t saved. If the saved result is wrong, edit it from
              its page in history.
            </p>
            <Link
              href={`/games/history/${encodeURIComponent(gameId)}`}
              className={`${BTN} inline-flex items-center gap-2 border-yellow-400/50 bg-yellow-400/15 text-yellow-300 hover:border-yellow-400/80`}
            >
              <History size={16} />
              See saved result
            </Link>
          </div>
        )}

        <StandingsTable
          ranked={ranked}
          revealing={revealing}
          onRevealDone={() => setRevealing(false)}
        />

        {hasDiscrepancy && (
          <div className={`${NOTE} before:bg-yellow-400/80`}>
            <Scale size={16} className="text-yellow-400 shrink-0 mt-0.5" />
            <p className="text-sm text-white/70">
              {chipDiscrepancyPence! > 0 ? (
                <>
                  Chips counted up{" "}
                  <span className="font-bold text-yellow-400">
                    {formatMoneyPence(chipDiscrepancyPence!)}
                  </span>{" "}
                  over the buy-ins
                </>
              ) : (
                <>
                  Chips were{" "}
                  <span className="font-bold text-yellow-400">
                    {formatMoneyPence(Math.abs(chipDiscrepancyPence!))}
                  </span>{" "}
                  short of the buy-ins
                </>
              )}{" "}
              — split evenly across all {players.length} players (about{" "}
              {formatMoneyPence(Math.abs(chipDiscrepancyPence!) / players.length)} each).
            </p>
          </div>
        )}

        {guests.length > 0 && (
          <div className={`${NOTE} before:bg-cyan-300/70`}>
            <UserRound size={16} className="text-cyan-300 shrink-0 mt-0.5" />
            <p className="text-sm text-white/70">
              {guests.map((g) => g.name).join(", ")} {guests.length === 1 ? "is a" : "are"} one-night{" "}
              {guests.length === 1 ? "guest" : "guests"}: counted in tonight&apos;s results, but not in
              leaderboards or lifetime stats. They have no account, so settle up with{" "}
              {guests.length === 1 ? "them" : "each of them"} in person.
            </p>
          </div>
        )}

        {/* Emoji reactions: only once the game is saved (that's when the
            history page exists) and never on a practice game. */}
        {saved && !isTest && <GameReactions gameId={gameId} />}

        <div className="mt-5 flex flex-wrap justify-start gap-3">
          {saved && !isTest && (
            <ShareResultsButton
              gameId={gameId}
              className={`${BTN} border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.02))] text-white/85 hover:border-white/20 disabled:opacity-60 inline-flex items-center gap-2`}
            />
          )}
          <button
            onClick={onBackToTable}
            // Going back mid-save would restart autosave under the save itself.
            disabled={shown === "saving"}
            className={`${BTN} disabled:opacity-50 disabled:pointer-events-none border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.02))] text-white/85 hover:border-white/20`}
          >
            Back to Table
          </button>
          {/* The snapshot is cleared on a successful save in
              calculateResults — if the save failed, we DON'T want to
              clear here, otherwise the user loses the in-memory data
              they could otherwise recover via "Resume Live Session". */}
          <Link href="/">
            <button className={`${BTN} px-6 font-black border-[#39FF14]/45 bg-[linear-gradient(180deg,rgba(57,255,20,0.18),rgba(57,255,20,0.06))] text-[#39FF14] hover:border-[#39FF14]/70 hover:shadow-[0_0_16px_rgba(57,255,20,0.3)]`}>
              Return to Dashboard
            </button>
          </Link>
        </div>

        {/* Held back until the reveal is over, so they can't give away the
            winner or set off their own confetti first. */}
        {!revealing && saved && !isTest && (
          <UnlockedAchievements gameId={gameId} players={registered} location={venue} />
        )}

        {!revealing && (saved || isTest) && (
          <LeaderboardShifts gameId={gameId} players={registered} location={venue} />
        )}
      </div>
    </main>
  );
}
