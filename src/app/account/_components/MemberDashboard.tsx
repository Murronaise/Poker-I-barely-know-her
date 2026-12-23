// The account page's identity + dashboard section — split out of page.tsx
// (pure relocation, no behavior change). Purely presentational: page.tsx
// still owns and computes every value passed in (unlinked, firstRun,
// sessionCount, profileHref, owesMoney, etc.) and still performs every data
// fetch (games, keys, balance) itself — this file only owns how that data
// is laid out, same props in, same JSX out.

import Link from "next/link";
import { UserX, BadgeCheck, Camera, ChevronRight } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import WelcomeCard from "@/components/WelcomeCard";
import AccountBalance from "@/components/AccountBalance";
import { FormCard } from "@/components/MeDashboard";
import NextGameVoteCard from "@/components/NextGameVoteCard";
import { gameDateKey } from "@/lib/format";
import { type HistoricalGame } from "@/lib/historical-games";
import { FoilEdge } from "./cardChrome";

type MemberDashboardProps = {
  unlinked: boolean;
  displayName: string;
  profileHref: string | null;
  avatarUrl: string | null;
  gamesLoaded: boolean;
  sessionCount: number;
  firstRun: boolean;
  owesMoney: boolean;
  userId: string;
  games: HistoricalGame[];
  keys: string[] | null;
};

export default function MemberDashboard({
  unlinked,
  displayName,
  profileHref,
  avatarUrl,
  gamesLoaded,
  sessionCount,
  firstRun,
  owesMoney,
  userId,
  games,
  keys,
}: MemberDashboardProps) {
  return (
    <>
      {/* Your Profile — links the auth account to the historical player
          profile by name match. Encourages users to claim their stats. */}
      {unlinked && (
        <section
          aria-labelledby="unlinked-heading"
          className="relative overflow-hidden bg-gradient-to-br from-amber-500/[0.12] via-white/[0.04] to-transparent backdrop-blur-xl border border-amber-400/30 rounded-2xl p-5 md:p-6 mb-6 shadow-[0_0_24px_rgba(234,179,8,0.08)] animate-fade-up"
        >
          <FoilEdge tone="amber" />
          <div className="flex items-start gap-4">
            {/* Empty card slot: dashed outline where the member card would be. */}
            <div aria-hidden="true" className="shrink-0 w-14 h-14 rounded-full border-2 border-dashed border-amber-400/50 bg-amber-400/5 flex items-center justify-center">
              <UserX size={22} className="text-amber-300" />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 mb-1.5 px-2 py-0.5 rounded-full text-xs font-black tracking-wider uppercase text-amber-300 bg-amber-400/10 border border-amber-400/30">
                Unclaimed
              </span>
              <h2 id="unlinked-heading" className="text-lg md:text-xl font-black uppercase tracking-tight leading-tight">Not linked to a player yet</h2>
              <p className="text-sm text-white/60 mt-1.5 max-w-xl">
                You&apos;re logged in, but there&apos;s no player called{" "}
                <span className="font-bold text-white">{displayName || "your name"}</span>{" "}
                on the roster, so there are no games to show. Ask Toby to add you as a player,
                or to rename your account if you already play under a different name.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Member card: the signed-in player's "club card" — avatar in a foil
          ring, verified chip, session count stamped on, and a stub that
          leads to the full profile. */}
      {!unlinked && profileHref && (
        <div className="relative mb-6">
        <Link
          href={profileHref}
          className="group relative block overflow-hidden rounded-2xl border border-[#39FF14]/30 hover:border-[#39FF14]/60 bg-[linear-gradient(135deg,rgba(57,255,20,0.10)_0%,rgba(255,255,255,0.04)_45%,rgba(34,211,238,0.08)_100%)] backdrop-blur-xl shadow-[0_0_30px_rgba(57,255,20,0.08)] hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-[border-color,box-shadow] animate-fade-up"
        >
          <FoilEdge />
          {/* Faint suit watermark — decoration only. */}
          <span aria-hidden="true" className="pointer-events-none absolute -right-3 -top-6 text-[120px] leading-none text-white/[0.035] font-black select-none">
            ♠
          </span>
          <div className="flex items-stretch">
            <div className="flex-1 min-w-0 flex items-center gap-4 p-4 md:p-5">
              <div className="relative shrink-0 rounded-full p-[2px] bg-[conic-gradient(from_200deg,#39FF14,#22d3ee,#39FF14_60%,rgba(57,255,20,0.2),#39FF14)] shadow-[0_0_18px_rgba(57,255,20,0.35)]">
                <PlayerAvatar
                  name={displayName}
                  avatarUrl={avatarUrl}
                  size={60}
                  className="rounded-full border-2 border-[#0E1117] shrink-0"
                />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="inline-flex items-center gap-1 text-xs font-black tracking-wider uppercase text-black bg-[#39FF14] rounded-full px-2 py-0.5 shadow-[0_0_10px_rgba(57,255,20,0.5)]">
                    <BadgeCheck size={11} aria-hidden="true" />
                    Verified
                  </span>
                  <span aria-hidden="true" className="text-xs tracking-[0.3em] text-white/25">♠♥♦♣</span>
                </div>
                <p className="text-xl md:text-2xl font-black tracking-tight leading-tight group-hover:text-[#39FF14] transition-colors truncate">
                  {displayName}
                </p>
                {gamesLoaded ? (
                  <p className="text-sm text-white/65 mt-0.5">
                    {sessionCount > 0
                      ? `${sessionCount} night${sessionCount === 1 ? "" : "s"} on record`
                      : "No history yet — your stats will appear after your first night"}
                  </p>
                ) : (
                  <span className="mt-1.5 block h-4 w-44 rounded bg-white/10 animate-pulse [contain:paint]" />
                )}
              </div>
            </div>
            {/* Stub: perforated edge + session count, like a ticket tear-off. */}
            <div className="relative shrink-0 w-20 sm:w-24 flex flex-col items-center justify-center gap-1 border-l border-dashed border-white/15 bg-black/20 px-2">
              <span aria-hidden="true" className="absolute -top-2 -left-2 w-4 h-4 rounded-full bg-[#0E1117] border border-[#39FF14]/30" />
              <span aria-hidden="true" className="absolute -bottom-2 -left-2 w-4 h-4 rounded-full bg-[#0E1117] border border-[#39FF14]/30" />
              {gamesLoaded && sessionCount > 0 ? (
                <>
                  <span className="text-2xl md:text-3xl font-black leading-none text-[#39FF14] drop-shadow-[0_0_8px_rgba(57,255,20,0.5)] tabular-nums">
                    {sessionCount}
                  </span>
                  <span className="text-xs font-black tracking-wide uppercase text-white/60">
                    {sessionCount === 1 ? "Night" : "Nights"}
                  </span>
                </>
              ) : gamesLoaded ? (
                <span className="text-sm font-black tracking-widest uppercase text-[#39FF14] drop-shadow-[0_0_8px_rgba(57,255,20,0.5)]">New</span>
              ) : (
                <span className="text-xs font-black tracking-wider uppercase text-white/60 text-center">Profile</span>
              )}
              <span className="inline-flex items-center text-xs font-black tracking-wide uppercase text-white/50 group-hover:text-[#39FF14] transition-colors mt-1">
                View
                <ChevronRight size={12} aria-hidden="true" />
              </span>
            </div>
          </div>
        </Link>
        {/* Beside the card's own link, not inside it. It sits on the photo's corner. */}
        <Link
          href={`${profileHref}?photo=1`}
          aria-label={avatarUrl ? "Change your photo" : "Add a photo"}
          className="absolute left-[46px] md:left-[50px] top-1/2 flex h-11 w-11 items-center justify-center rounded-full"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#0E1117] bg-[#39FF14] text-black">
            <Camera size={14} strokeWidth={2.5} aria-hidden="true" />
          </span>
        </Link>
        </div>
      )}

      {/* Dashboard: next game + RSVP, running balance, recent form. A
          player with no games yet gets the welcome card instead of the
          (empty) money and form cards. */}
      {!unlinked && (
        <div className="flex flex-col gap-4 mb-8">
          {firstRun && (
            <WelcomeCard playerName={displayName} rsvpHref="#next-game" />
          )}
          {/* When the player owes money, the Balance card jumps above
              Next Game (E4) — a brand-new player can't owe anything, so
              this never fires alongside firstRun. */}
          <div className={!firstRun && owesMoney ? "order-2" : undefined}>
            <NextGameVoteCard id="next-game" playedThrough={gameDateKey(games[0]?.date)} keepWhenEmpty calendarFeed />
          </div>
          {!firstRun && (
            <div
              className={`grid grid-cols-1 md:grid-cols-2 gap-4 items-start ${
                owesMoney ? "order-1" : ""
              }`}
            >
              {/* Running balance across every unsettled game. */}
              <AccountBalance userId={userId} games={games} gamesLoaded={gamesLoaded} />
              <FormCard games={games} gamesLoaded={gamesLoaded} keys={keys} />
            </div>
          )}
        </div>
      )}
    </>
  );
}
