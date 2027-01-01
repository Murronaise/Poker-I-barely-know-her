"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "@/lib/groups/nav";
import { useReducedMotion } from "framer-motion";
import { Banknote, Brass, History, RefreshCw, Scale, UserRound } from "@/components/icons";
import NightDrawer from "@/components/vault/NightDrawer";
import { DO_IT } from "./ToolSheet";
import LeaderboardShifts from "@/components/LeaderboardShifts";
import UnlockedAchievements from "@/components/UnlockedAchievements";
import GameReactions from "@/components/GameReactions";
import ShareResultsButton from "@/components/ShareResultsButton";
import TestGameBanner from "@/components/TestGameBanner";
import type { PlayerState } from "./types";
import StandingsTable from "./StandingsTable";
import { gamePaymentsPath } from "@/lib/game-share";
import { formatMoney, formatMoneyPence } from "@/lib/money";
import { posterVersion } from "@/lib/poster-version";
import { isWin } from "@/lib/win-rule";
import { markRevealed, shouldReveal } from "@/lib/standings-reveal";
import { useBackOnline } from "@/lib/use-back-online";

/** A note with a coloured stripe down its left edge. */
const NOTE =
  "relative mt-4 flex items-start gap-3 rounded-2xl bg-[#15171A] pl-5 pr-4 py-3 before:absolute before:left-0 before:inset-y-3 before:w-[3px] before:rounded-r-full";
const BTN = "min-h-[50px] px-5 rounded-full font-bold text-[16px] border-2 active:translate-y-px transition-[background-color,transform]";
/** The look of every button that isn't the main one. */
const QUIET = "border-[#59636B] bg-[#0c0e10] text-white hover:bg-[#1a1e22]";

/** One thing to say and one thing to do, in the middle of an empty page. */
function OnePage({ icon, title, words, href, children }: { icon: string; title: string; words: string; href: string; children: ReactNode }) {
  return (
    <main className="flex min-h-0 flex-1 flex-col items-center justify-center px-6 py-10 text-center text-white">
      <Brass name={icon} size={72} />
      <h2 className="mt-4 text-[26px] font-bold">{title}</h2>
      <p className="mb-6 mt-1 max-w-sm text-[17px] text-[#C9C4B8]">{words}</p>
      <Link href={href} className={`${DO_IT} inline-flex max-w-xs items-center justify-center`}>
        {children}
      </Link>
    </main>
  );
}

/** Shown when a game was opened with nobody at the table. */
export function NoPlayersScreen() {
  return (
    <OnePage icon="seat" title="No players" words="This game has no players yet. Set up a new one to start tracking." href="/games/create">
      Set up a game
    </OnePage>
  );
}

/** Opened a live link for a game that has already been saved to history. */
export function FinishedGameScreen({ gameId, points = false }: { gameId: string; points?: boolean }) {
  return (
    <OnePage
      icon="end"
      title="This night's finished"
      words="This game has ended and its results are saved."
      href={`/games/${points ? "points" : "history"}/${encodeURIComponent(gameId)}`}
    >
      See the results
    </OnePage>
  );
}

/**
 * Where the save has got to. "already-saved": this id is in history from
 * another device, and nothing was overwritten.
 */
export type ResultsSaveState = "saving" | "saved" | "failed" | "already-saved";

/** Headline for each state. Practice games are never saved, so always "done". */
const HEADLINES: Record<ResultsSaveState, { title: string; sub: string }> = {
  saving: { title: "Saving the night", sub: "Keep this page open for a moment." },
  saved: { title: "Night saved", sub: "Here's how everyone did." },
  failed: { title: "Not saved yet", sub: "The game isn't in history yet." },
  "already-saved": {
    title: "Already saved",
    sub: "This night was already ended on another phone.",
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
  useBackOnline(saveState === "failed", onRetry);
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
    <main className="flex-1 min-h-0 overflow-auto pb-8 text-white">
      {isTest && <TestGameBanner ended named />}
      <div className="mx-auto max-w-2xl">
        {/* The night's chips go up once the reveal is over, in the space they'll take, so nothing moves. */}
        <div className="mx-auto max-w-[520px]">
        <NightDrawer
          rows={revealing ? [] : ranked.map((p) => ({ name: p.name, net: p.net }))}
          avatarMap={Object.fromEntries(players.map((p) => [p.name, p.avatar_url ?? ""]))}
          me={[]}
          pot={formatMoney(ranked.reduce((sum, p) => sum + p.buyIn, 0), { short: true })}
          where={`in the pot, ${ranked.length} played, ${ranked.filter((p) => isWin(p.net)).length} in profit`}
        />
        </div>
        <div className="relative z-10 mb-3 mt-2 px-4" role="status">
          {celebrate ? (
            <>
              <h1 className="rise-in text-[26px] font-bold leading-tight [overflow-wrap:anywhere]">
                {winners.map((p) => p.name).join(" & ")} {winners.length > 1 ? "share the win" : "wins the night"}
              </h1>
              <p className="text-[17px] text-[#C9C4B8]">
                <b className="text-[#7DFF62]">{formatMoney(winners[0].net, { signed: true })}</b>
                {winners.length > 1 && " each"}
                {isTest ? ". A test game, so nothing was saved." : ". Night saved."}
              </p>
            </>
          ) : (
            <>
              <h1 className={`text-[26px] font-bold leading-tight ${alarm ? "text-[#FF9F2E]" : ""}`}>{headline.title}</h1>
              <p className="text-[17px] text-[#C9C4B8]">{headline.sub}</p>
            </>
          )}
        </div>
        <div className="px-4">

        {shown === "failed" && (
          <div className={`${NOTE} mt-0 mb-5 flex-wrap items-center before:bg-[#FF9F2E]`} role="alert">
            <p className="text-[15px] leading-snug text-[#C9C4B8] flex-1 min-w-[12rem]">
              The save didn&apos;t go through. Your numbers are still on this phone, so keep the app open. It&apos;ll
              try again by itself when your signal&apos;s back. If it won&apos;t, check you&apos;re still logged in.
            </p>
            <button
              type="button"
              onClick={onRetry}
              className={`${BTN} inline-flex items-center gap-2 border-[#FF9F2E] bg-transparent text-white hover:bg-[#1a1e22]`}
            >
              <RefreshCw size={16} />
              Save again
            </button>
          </div>
        )}

        {shown === "already-saved" && (
          <div className={`${NOTE} mt-0 mb-5 flex-wrap items-center before:bg-[#FF9F2E]`} role="alert">
            <p className="text-[15px] leading-snug text-[#C9C4B8] flex-1 min-w-[12rem]">
              The figures below are from this phone and weren&apos;t saved. If the saved result is wrong, edit it from
              its page in history.
            </p>
            <Link
              href={`/games/history/${encodeURIComponent(gameId)}`}
              className={`${BTN} inline-flex items-center gap-2 border-[#FF9F2E] bg-transparent text-white hover:bg-[#1a1e22]`}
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
          <div className={`${NOTE} before:bg-[#FF9F2E]`}>
            <Scale size={16} className="text-yellow-400 shrink-0 mt-0.5" />
            <p className="text-[15px] leading-snug text-[#C9C4B8]">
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
              )}
              , so the difference was shared out between the cash-outs.
            </p>
          </div>
        )}

        {guests.length > 0 && (
          <div className={`${NOTE} before:bg-[#E8C98F]`}>
            <UserRound size={16} className="text-cyan-300 shrink-0 mt-0.5" />
            <p className="text-[15px] leading-snug text-[#C9C4B8]">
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
              className={`${BTN} w-full sm:w-auto min-h-13 inline-flex items-center justify-center gap-2 border-[#7DFF62] bg-[#7DFF62] font-bold text-black`}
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
              className={`${BTN} ${QUIET} px-2 sm:px-5 whitespace-nowrap disabled:opacity-50 disabled:pointer-events-none`}
            >
              Back to table
            </button>
            {/* The snapshot is cleared on a successful save in
                calculateResults — if the save failed, we DON'T want to
                clear here, otherwise the user loses the in-memory data
                they could otherwise recover via "Resume Live Session". */}
            <Link href="/" className={`${BTN} ${QUIET} px-2 sm:px-5 whitespace-nowrap inline-flex items-center justify-center`}>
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
      </div>
    </main>
  );
}
