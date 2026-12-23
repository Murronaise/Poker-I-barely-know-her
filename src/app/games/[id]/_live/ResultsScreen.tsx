"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useReducedMotion } from "framer-motion";
import { Banknote, Check, Crown, History, LoaderCircle, Plus, RefreshCw, Scale, TriangleAlert, UserRound, Users } from "lucide-react";
import LeaderboardShifts from "@/components/LeaderboardShifts";
import UnlockedAchievements from "@/components/UnlockedAchievements";
import GameReactions from "@/components/GameReactions";
import ShareResultsButton from "@/components/ShareResultsButton";
import TestGameBanner from "@/components/TestGameBanner";
import type { PlayerState } from "./types";
import StandingsTable, { type RankedPlayer } from "./StandingsTable";
import PlayerAvatar from "@/components/PlayerAvatar";
import { gamePaymentsPath } from "@/lib/game-share";
import { formatMoney, formatMoneyPence } from "@/lib/money";
import { posterVersion } from "@/lib/poster-version";
import { isWin } from "@/lib/win-rule";
import { markRevealed, shouldReveal } from "@/lib/standings-reveal";
import { OffSeason } from "@/components/festive/Festive";

// Felt-and-rail pieces shared with the live table (see TableAudit): a dark
// padded rail round a green felt face, and a stitched seam just inside it.
const RAIL =
  "relative isolate overflow-hidden rounded-[1.5rem] border-[5px] table-rail table-cloth";
const SEAM =
  "absolute inset-1.5 rounded-[1.05rem] border border-dashed border-white/[0.07] pointer-events-none -z-10";
/** A note slipped onto the rail: sunk well with a coloured stripe down its left edge. */
const NOTE =
  "relative mt-4 flex items-start gap-3 rounded-xl border border-white/[0.07] bg-black/45 shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)] pl-5 pr-4 py-3 before:absolute before:left-0 before:inset-y-2.5 before:w-[3px] before:rounded-r-full";
/** Tactile button that presses down into the rail. */
const BTN =
  "min-h-11 px-5 py-3 rounded-xl font-bold tracking-widest uppercase text-sm border shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_0_rgba(0,0,0,0.55)] active:translate-y-px active:shadow-[0_1px_0_rgba(0,0,0,0.55)] transition-[border-color,box-shadow,background-color,transform]";

/** The look of every button that isn't the main one. */
const QUIET =
  "border-white/10 bg-[linear-gradient(180deg,rgba(255,255,255,0.08),rgba(255,255,255,0.02))] text-white/85 hover:border-white/25";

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
        <p className="text-white/85 mb-6 text-base">This game has no players yet. Set up a new one to start tracking.</p>
        <Link
          href="/games/create"
          className="inline-flex items-center gap-2 px-6 py-3 bg-[#39FF14] text-black font-black tracking-widest uppercase rounded-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_4px_0_rgba(0,0,0,0.55),0_0_30px_rgba(57,255,20,0.35)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_4px_0_rgba(0,0,0,0.55),0_0_40px_rgba(57,255,20,0.55)] active:translate-y-[3px] active:shadow-[0_1px_0_rgba(0,0,0,0.55)] transition-[box-shadow,transform]"
        >
          <Plus size={18} />
          Set Up a Game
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

/** The night's winner in lights (or winners, if level to the penny). */
function WinnerHero({ winners }: { winners: RankedPlayer[] }) {
  const shared = winners.length > 1;
  return (
    <div className="rise-in flex min-w-0 items-center gap-4" role="status">
      <span className="relative shrink-0">
        <span className="flex -space-x-5">
          {winners.slice(0, 3).map((p) => (
            <span
              key={p.name}
              className="rounded-full p-[3px] bg-[conic-gradient(from_210deg,#FDE68A,#FACC15,#FDE68A,#FACC15,#FDE68A)] shadow-[0_0_26px_rgba(250,204,21,0.45)]"
            >
              <PlayerAvatar festiveHat="gold" name={p.name} avatarUrl={p.avatar_url} size={shared ? 52 : 68} className="rounded-full border-2 border-[#0E1117]" />
            </span>
          ))}
        </span>
        {/* The crown sits over the last photo, unless that one is wearing a hat. */}
        <OffSeason name={winners.slice(0, 3).at(-1)?.name}>
          <Crown
            size={24}
            aria-hidden="true"
            className="absolute -top-3.5 -right-1 rotate-12 fill-yellow-400 text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.8)]"
          />
        </OffSeason>
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-black uppercase tracking-[0.14em] text-yellow-300">
          {shared ? "Joint winners" : "Tonight's winner"}
        </span>
        <h1 className="mt-1 text-2xl md:text-3xl font-black tracking-tight leading-tight [overflow-wrap:anywhere]">
          {winners.map((p) => p.name).join(" & ")}
        </h1>
        <span className="block text-xl font-black tabular-nums text-[#39FF14] drop-shadow-[0_0_10px_rgba(57,255,20,0.4)]">
          {formatMoney(winners[0].net, { signed: true })}
          {shared && <span className="text-sm text-white/60"> each</span>}
        </span>
      </span>
    </div>
  );
}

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

  // Everyone level at the top, to the penny (the same rule as the reveal).
  const winners = ranked.filter((p) => Math.round(p.net * 100) === Math.round(ranked[0].net * 100));
  // The name in lights waits for the reveal, and never hides a save problem.
  const celebrate = !revealing && shown === "saved" && winners.length > 0 && isWin(winners[0].net);
  const canSettle = saved && !isTest;

  return (
    <main className="flex-1 min-h-0 overflow-auto px-4 sm:px-6 xl:px-12 py-6 text-[#FAFAFA]">
      {isTest && <TestGameBanner ended />}
      <div className="max-w-4xl mx-auto">
        {/* Look: closing out the table — a dealer-button style badge, then
            the last hand laid out on the felt below. Once the reveal is
            over it makes way for the winner, in the same space, so the table
            doesn't move. */}
        <div className="flex min-h-[92px] items-center gap-4 mb-4">
          {celebrate ? (
            <WinnerHero winners={winners} />
          ) : (
            <>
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
                <p className="text-xs font-bold uppercase tracking-wider text-white/60">{headline.eyebrow}</p>
                <h1
                  className={`text-2xl md:text-3xl font-black tracking-tight uppercase leading-none mt-0.5 ${
                    alarm ? "text-yellow-400" : ""
                  }`}
                >
                  {headline.title}
                </h1>
                <p className="text-white/60 mt-1 text-base">{headline.sub}</p>
              </div>
            </>
          )}
        </div>

        {shown === "failed" && (
          <div className={`${NOTE} mt-0 mb-5 flex-wrap items-center before:bg-yellow-400/80`} role="alert">
            <p className="text-sm text-white/70 flex-1 min-w-[12rem]">
              The save didn&apos;t go through. Your numbers are still on this phone, so don&apos;t close the app:
              check your signal (and that you&apos;re still logged in), then save again.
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

        <dl className="mb-4 grid grid-cols-3 rounded-xl border border-white/[0.07] bg-black/45 shadow-[inset_0_2px_5px_rgba(0,0,0,0.6)] divide-x divide-white/[0.07]">
          {[
            { label: "Pot", value: formatMoney(ranked.reduce((sum, p) => sum + p.buyIn, 0)), tone: "text-cyan-300" },
            { label: "Players", value: String(ranked.length), tone: "text-violet-300" },
            { label: "In profit", value: String(ranked.filter((p) => isWin(p.net)).length), tone: "text-[#39FF14]" },
          ].map((s) => (
            <div key={s.label} className="min-w-0 px-2 py-2.5 text-center">
              <dt className="text-xs font-bold uppercase tracking-wider text-white/60">{s.label}</dt>
              <dd className={`mt-0.5 text-lg font-black tabular-nums truncate ${s.tone}`}>{s.value}</dd>
            </div>
          ))}
        </dl>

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

        {/* One clear next step (settling up, once there's a saved game to
            settle), then the rest at a quieter weight. */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {canSettle && (
            <Link
              href={gamePaymentsPath(gameId)}
              className={`${BTN} w-full sm:w-auto min-h-13 inline-flex items-center justify-center gap-2 border-[#39FF14] bg-[#39FF14] font-black text-black shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_3px_0_rgba(0,0,0,0.55),0_0_22px_rgba(57,255,20,0.3)] hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_3px_0_rgba(0,0,0,0.55),0_0_32px_rgba(57,255,20,0.5)]`}
            >
              <Banknote size={18} aria-hidden="true" />
              Settle up
            </Link>
          )}
          <div className="grid grid-cols-2 gap-3 sm:flex">
            {canSettle && (
              <ShareResultsButton
                gameId={gameId}
                version={posterVersion(JSON.stringify(ranked.map((p) => [p.name, p.buyIn, p.cashOut])))}
                className={`${BTN} ${QUIET} col-span-2 disabled:opacity-60 inline-flex items-center justify-center gap-2`}
              />
            )}
            <button
              type="button"
              onClick={onBackToTable}
              // Going back mid-save would restart autosave under the save itself.
              disabled={shown === "saving"}
              className={`${BTN} ${QUIET} px-2 sm:px-5 max-sm:text-xs max-sm:tracking-wider whitespace-nowrap disabled:opacity-50 disabled:pointer-events-none`}
            >
              Back to table
            </button>
            {/* The snapshot is cleared on a successful save in
                calculateResults — if the save failed, we DON'T want to
                clear here, otherwise the user loses the in-memory data
                they could otherwise recover via "Resume Live Session". */}
            <Link href="/" className={`${BTN} ${QUIET} px-2 sm:px-5 max-sm:text-xs max-sm:tracking-wider whitespace-nowrap inline-flex items-center justify-center`}>
              Home
            </Link>
          </div>
        </div>

        {/* Emoji reactions: only once the game is saved (that's when the
            history page exists) and never on a practice game. */}
        {saved && !isTest && <GameReactions gameId={gameId} />}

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
