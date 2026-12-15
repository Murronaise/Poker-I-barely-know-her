import Link from "next/link";
import { Check, Crown, Plus, Scale, UserRound, Users } from "lucide-react";
import LeaderboardShifts from "@/components/LeaderboardShifts";
import UnlockedAchievements from "@/components/UnlockedAchievements";
import GameReactions from "@/components/GameReactions";
import ShareResultsButton from "@/components/ShareResultsButton";
import TestGameBanner from "@/components/TestGameBanner";
import type { PlayerState } from "./types";
import { GuestBadge } from "./PlayerRosterRows";
import { formatMoney, formatMoneyPence } from "@/lib/money";

/** Shown when a game was opened with nobody at the table. */
export function NoPlayersScreen() {
  return (
    <main className="flex-1 min-h-0 flex items-center justify-center px-6 py-10 text-[#FAFAFA]">
      <div className="max-w-md w-full text-center bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#39FF14]/10 border border-[#39FF14]/20 mb-5">
          <Users className="text-[#39FF14]" size={28} />
        </div>
        <h2 className="text-2xl font-black tracking-tight uppercase mb-2">No Players</h2>
        <p className="text-white/50 mb-6 text-base">This session has no players configured. Set up a new game to start tracking.</p>
        <Link
          href="/games/create"
          className="inline-flex items-center gap-2 px-6 py-3 bg-[#39FF14] text-black font-black tracking-widest uppercase rounded-2xl shadow-[0_0_30px_rgba(57,255,20,0.4)] hover:shadow-[0_0_40px_rgba(57,255,20,0.6)] transition-shadow"
        >
          <Plus size={18} />
          Configure Session
        </Link>
      </div>
    </main>
  );
}

/** Final settlement report after "End Game". */
export default function ResultsScreen({
  gameId,
  players,
  venue,
  isTest,
  saved,
  chipDiscrepancyPence,
  onBackToTable,
}: {
  gameId: string;
  players: PlayerState[];
  venue: string;
  isTest: boolean;
  /** True once the game is in `games` (the share image reads from there). */
  saved: boolean;
  /** Set when a chip mismatch was auto-balanced evenly before finalizing
   * (positive = over the pot, negative = short); null/0 when it wasn't. */
  chipDiscrepancyPence?: number | null;
  onBackToTable: () => void;
}) {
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

  return (
    <main className="flex-1 min-h-0 overflow-auto px-6 xl:px-12 py-6 text-[#FAFAFA]">
      {isTest && <TestGameBanner ended />}
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-4 mb-6">
          <div className="p-3 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/20">
            <Check className="text-[#39FF14]" size={24} />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight uppercase leading-none">
              Game Finalized
            </h1>
            <p className="text-white/50 mt-1 text-base">Final settlement report.</p>
          </div>
        </div>

        {/* Mobile portrait can't fit the money columns side-by-side.
            Wrapping in a horizontal scroll container with a min-width
            keeps every column readable instead of being crushed
            off-screen. */}
        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <div className="min-w-[560px]">
              <div className="grid grid-cols-4 gap-4 px-5 py-3 border-b border-white/10 bg-black/40 text-sm font-bold text-white/40 uppercase tracking-wider">
                <div>Player</div>
                <div className="text-right">Buy-in</div>
                <div className="text-right">Cash Out</div>
                <div className="text-right text-[#39FF14]">Game Profit</div>
              </div>
              <div className="divide-y divide-white/5">
                {ranked.map((p, i) => (
                  <div
                    key={p.name}
                    className="grid grid-cols-4 gap-4 px-5 py-3 items-center hover:bg-white/5 transition-colors"
                  >
                    <div className="font-bold flex items-center gap-2">
                      {/* Crown is always in the DOM so the column
                          width doesn't jump when the leader changes
                          between players. */}
                      <Crown
                        size={14}
                        className={`shrink-0 ${i === 0 ? "text-yellow-400" : "invisible"}`}
                      />
                      <span>{p.name}</span>
                      {p.guest && <GuestBadge />}
                    </div>
                    <div className="text-right text-white/70 text-base">{formatMoney(p.buyIn)}</div>
                    <div className="text-right text-white/70 text-base">{formatMoney(p.cashOut || 0)}</div>
                    <div
                      className={`text-right font-black text-xl ${
                        p.net >= 0 ? "text-[#39FF14]" : "text-red-400"
                      }`}
                    >
                      {formatMoney(p.net, { signed: true })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {hasDiscrepancy && (
          <div className="mt-4 flex items-start gap-3 bg-yellow-400/5 border border-yellow-400/20 rounded-xl px-4 py-3">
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
          <div className="mt-4 flex items-start gap-3 bg-cyan-400/5 border border-cyan-400/20 rounded-xl px-4 py-3">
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
              className="px-5 py-3 bg-white/5 hover:bg-white/10 disabled:opacity-60 transition-colors rounded-xl font-bold tracking-widest uppercase border border-white/10 text-base inline-flex items-center gap-2"
            />
          )}
          <button
            onClick={onBackToTable}
            className="px-5 py-3 bg-white/5 hover:bg-white/10 transition-colors rounded-xl font-bold tracking-widest uppercase border border-white/10 text-base"
          >
            Back to Table
          </button>
          {/* The snapshot is cleared on a successful save in
              calculateResults — if the save failed, we DON'T want to
              clear here, otherwise the user loses the in-memory data
              they could otherwise recover via "Resume Live Session". */}
          <Link href="/">
            <button className="px-6 py-3 bg-[#39FF14]/10 border border-[#39FF14]/40 text-[#39FF14] hover:bg-[#39FF14]/20 transition-colors rounded-xl font-black tracking-widest uppercase shadow-xl text-base">
              Return to Dashboard
            </button>
          </Link>
        </div>

        {saved && !isTest && (
          <UnlockedAchievements gameId={gameId} players={registered} location={venue} />
        )}

        <LeaderboardShifts gameId={gameId} players={registered} location={venue} />
      </div>
    </main>
  );
}
