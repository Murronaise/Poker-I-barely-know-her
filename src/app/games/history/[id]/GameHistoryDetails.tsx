"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Crown,
  ArrowRightSquare,
  TrendingDown,
  TrendingUp,
  Pizza,
  Banknote,
  LogIn,
  Scale,
  MessageCircle,
} from "lucide-react";
import { toast } from "sonner";
import { guestSettleLine } from "@/lib/guests";
import PlayerAvatar from "@/components/PlayerAvatar";
import GameLog from "@/components/GameLog";
import SideBets from "@/components/SideBets";
import GameReactions from "@/components/GameReactions";
import type { GameReaction } from "@/lib/game-reactions-db";
import type { SideBet } from "@/lib/side-bets-db";
import StackTimelineChart from "@/components/StackTimelineChart";
import type { StackTimeline } from "@/lib/stack-timeline";
import StoryOfTheNightCard from "@/components/StoryOfTheNight";
import AfterGameChecklist from "@/components/AfterGameChecklist";
import { type GameEventRow } from "@/lib/game-events-db";
import { type StoryOfTheNight } from "@/lib/story-of-night";
import SettlementSettleButton from "@/components/SettlementSettleButton";
import ShareGamePosterButton, { useResultsPosterShare } from "@/components/ShareGamePosterButton";
import {
  activeProviders,
  buildPaymentLink,
  getHandlesFor,
  PROVIDER_LABEL,
  type PaymentHandles,
  type PaymentProvider,
} from "@/lib/payment-links";
import { type HistoricalGame } from "@/lib/historical-games";
import { type SettlementRecord } from "@/lib/settlements-db";
import { computeTickStaleness } from "@/lib/settlement-amount";
import { formatCurrency } from "@/lib/format";
import { gamePaymentsLoginHref } from "@/lib/game-share";
import { formatMoneyPence } from "@/lib/money";

const getProviderStyle = (provider: PaymentProvider): string => {
  switch (provider) {
    case "paypal":
      // Vibrant PayPal blue theme: high contrast light blue text, dark blue/indigo translucent bg, distinct border
      return "bg-blue-600/15 border-blue-500/40 text-blue-400 hover:bg-blue-600/25 hover:border-blue-400 hover:text-blue-300 shadow-[0_0_12px_rgba(59,130,246,0.12)]";
    case "monzo":
      // Hot coral / orange Monzo theme
      return "bg-[#ff4f5a]/10 border-[#ff4f5a]/30 text-[#ff4f5a] hover:bg-[#ff4f5a]/20 hover:border-[#ff4f5a] hover:text-[#ff7880] shadow-[0_0_12px_rgba(255,79,90,0.08)]";
    default:
      return "bg-white/5 border-white/10 text-white/50 hover:bg-white/10";
  }
};


/** A standings row: a link to the player's profile, or a plain box for a
 * one-night guest (they have no profile page). */
function RankRow({
  guest,
  href,
  className,
  children,
}: {
  guest?: boolean;
  href: string;
  className: string;
  children: React.ReactNode;
}) {
  if (guest) return <div className={className}>{children}</div>;
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

type GameHistoryDetailsProps = {
  game: HistoricalGame;
  ranked: Array<{
    name: string;
    buyIn: number;
    cashOut: number;
    food: number;
    net: number;
    /** One-night guest: no profile page, no payments (see src/lib/guests.ts). */
    guest?: boolean;
  }>;
  avatarMap: Record<string, string>;
  settlements: Array<{
    from: string;
    to: string;
    pence: number;
    buyInPence: number;
    cashOutPence: number;
    foodPence: number;
  }>;
  payouts: Array<{
    to: string;
    from: string;
    pence: number;
    buyInPence: number;
    cashOutPence: number;
    foodPence: number;
  }>;
  userIsAdmin: boolean;
  settledPlayersList: string[];
  paymentHandles: Map<string, PaymentHandles>;
  settlementRecordsRaw: Record<string, SettlementRecord>;
  totalBuyIn: number;
  totalFood: number;
  /** Lower-cased roster names the signed-in viewer plays under. */
  viewerKeys: string[];
  /** Tab to open on (from ?tab=payments, read by the server page). */
  initialTab?: "standings" | "payments";
  /** A signed-in visitor (any role). Signed-out visitors get a sign-in banner. */
  signedIn: boolean;
  /** Soft-deleted game: hide every control that pays or reminds. */
  isDeleted: boolean;
  /**
   * This game's rebuy/bust/undo/exchange log (B10), oldest first. Empty for
   * an older game saved before this shipped, or when the game_events
   * migration hasn't been applied yet — GameLog renders nothing in that
   * case, so no card appears at all.
   */
  eventLog: GameEventRow[];
  /**
   * F9 "story of the night" (first out / most rebuys / biggest comeback),
   * already derived server-side from `eventLog` plus each player's actual
   * final net. Every field is independently nullable — StoryOfTheNightCard
   * renders nothing when all three are null (see that component).
   */
  story: StoryOfTheNight;
  /** R2 stack-over-time lines, or null when there's nothing worth drawing. */
  stackTimeline: StackTimeline | null;
  /** R6: side-bets set for this night (`[]` = none, or migration not applied). */
  sideBets: SideBet[];
  /** M3: emoji reactions, or `null` when the table isn't available yet. */
  reactions: GameReaction[] | null;
};

export default function GameHistoryDetails({
  game,
  ranked,
  avatarMap,
  settlements,
  payouts,
  userIsAdmin,
  settledPlayersList,
  paymentHandles,
  settlementRecordsRaw,
  totalBuyIn,
  totalFood,
  viewerKeys,
  initialTab = "standings",
  signedIn,
  isDeleted,
  eventLog,
  story,
  stackTimeline,
  sideBets,
  reactions,
}: GameHistoryDetailsProps) {
  const [activeTab, setActiveTab] = useState<"standings" | "payments">(initialTab);
  const settledPlayers = new Set(settledPlayersList);
  // Made when an admin opens the page, so the share sheet can open on the tap.
  // The fingerprint (players + poker nets) makes it remake the poster after an edit.
  const guestRows = ranked.filter((p) => p.guest);
  const posterFingerprint = game.players
    .map((p) => `${p.name}:${p.buyIn}:${p.cashOut}`)
    .join("|");
  const posterShare = useResultsPosterShare(game.id, userIsAdmin, posterFingerprint);

  // A signed-in player who still owes on this game: bring their own row into
  // view on the Payments tab.
  const myOwedRow = settlements.find(
    (s) => viewerKeys.includes(s.from.toLowerCase()) && !settledPlayers.has(s.from.toLowerCase()),
  )?.from;
  // Losers who haven't paid: who the WhatsApp reminder would chase.
  const unpaidRows = settlements.filter((s) => !settledPlayers.has(s.from.toLowerCase()));
  const unpaidCount = unpaidRows.length;
  // Winners who haven't been paid out yet — vacuously "all settled" when
  // there are no payouts at all.
  const allPayoutsSettled = payouts.every((p) => settledPlayers.has(p.to.toLowerCase()));

  // F7 "After the game" checklist — local-only "poster shared" tick (see
  // AfterGameChecklist.tsx for why; no DB field tracks this). Resets every
  // page load, same as H7's PreGameCheck.
  const [posterShared, setPosterShared] = useState(false);
  // Shown only when there's something a data-backed row still flags: a chip
  // discrepancy, unpaid incoming settlements, or unpaid outgoing payouts.
  // Deliberately NOT gated on the unpersisted poster checkbox — otherwise a
  // long-settled game from months ago would show this card on every single
  // visit purely because that one row always starts unticked. The standalone
  // "Share results on WhatsApp" button in the Payments tab still works
  // regardless of whether this card is showing.
  const showAfterGameChecklist =
    userIsAdmin && !isDeleted && (!!game.chipDiscrepancyPence || unpaidCount > 0 || !allPayoutsSettled);

  // Builds a plain-text WhatsApp chase message (names, amounts, the admin's
  // payment links) and copies it. No server call.
  const copyWhatsAppReminder = async () => {
    if (unpaidRows.length === 0) return;
    const receiver = unpaidRows[0].to;
    const handles = getHandlesFor(paymentHandles, receiver);
    const links = activeProviders(handles).flatMap((provider) => {
      const href = buildPaymentLink(provider, handles[provider]);
      return href ? [`${PROVIDER_LABEL[provider]} ${href}`] : [];
    });
    const lines = [
      `Still owe from poker at ${game.location} on ${game.date}:`,
      ...unpaidRows.map((s) => `- ${s.from}: ${formatMoneyPence(s.pence)}`),
    ];
    if (links.length > 0) lines.push(`Pay ${receiver}: ${links.join(" / ")}`);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast.success("Copied — paste into WhatsApp.");
    } catch {
      toast.error("Couldn't copy. Try again.");
    }
  };
  const myRowRef = useRef<HTMLDivElement | null>(null);
  const scrolledRef = useRef(false);
  useEffect(() => {
    if (activeTab !== "payments" || !myOwedRow || scrolledRef.current) return;
    const t = window.setTimeout(() => {
      scrolledRef.current = true;
      myRowRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 150);
    return () => window.clearTimeout(t);
  }, [activeTab, myOwedRow]);

  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setNow(Date.now());
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const relativeTime = (iso: string): string => {
    if (!now) return "just now";
    const ms = now - new Date(iso).getTime();
    if (!Number.isFinite(ms) || ms < 0) return "just now";
    const minutes = Math.floor(ms / 60_000);
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(iso).toLocaleDateString();
  };

  const settlementMetaFor = (playerName: string): SettlementRecord | null => {
    return settlementRecordsRaw[playerName.toLowerCase()] ?? null;
  };

  return (
    <>
    {showAfterGameChecklist && (
      <AfterGameChecklist
        hasChipDiscrepancy={!!game.chipDiscrepancyPence}
        unpaidCount={unpaidCount}
        allPayoutsSettled={allPayoutsSettled}
        posterShared={posterShared}
        onTogglePosterShared={() => setPosterShared((v) => !v)}
        onViewResults={() => setActiveTab("standings")}
        onChaseUnpaid={() => {
          setActiveTab("payments");
          void copyWhatsAppReminder();
        }}
        onViewPayouts={() => setActiveTab("payments")}
      />
    )}
    <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl flex flex-col overflow-hidden mb-8 shadow-xl">
      {/* Full-Width Segmented Tab Switcher (Evenly Split) */}
      <div className="flex bg-black/35 border-b border-white/10 p-1 shrink-0 w-full">
        <button
          onClick={() => setActiveTab("standings")}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-xs md:text-sm font-black tracking-widest uppercase rounded-xl transition-all duration-200 ${
            activeTab === "standings"
              ? "bg-[#39FF14]/15 border border-[#39FF14]/40 text-[#39FF14] shadow-[0_0_12px_rgba(57,255,20,0.15)]"
              : "border border-transparent text-white/40 hover:text-white"
          }`}
        >
          <Crown size={16} />
          Standings
        </button>
        <button
          onClick={() => setActiveTab("payments")}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-xs md:text-sm font-black tracking-widest uppercase rounded-xl transition-all duration-200 ${
            activeTab === "payments"
              ? "bg-[#39FF14]/15 border border-[#39FF14]/40 text-[#39FF14] shadow-[0_0_12px_rgba(57,255,20,0.15)]"
              : "border border-transparent text-white/40 hover:text-white"
          }`}
        >
          <ArrowRightSquare size={16} />
          Payments
        </button>
      </div>

      {/* Tab Contents */}
      <div className="p-5 md:p-6 flex flex-col">
        {activeTab === "standings" ? (
          <div className="flex flex-col gap-5">
            {/* Ranks Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-2">
              <div>
                <h2 className="text-lg font-black tracking-wider uppercase text-white flex items-center gap-2">
                  <Crown className="text-yellow-400" size={20} />
                  Game Standings
                </h2>
                <p className="text-xs text-white/50 mt-0.5">Final leaderboard and performance breakdown</p>
              </div>
            </div>

            {/* Winner Podium (Top 3) */}
            {ranked.length > 0 && (
              <div className="grid grid-cols-3 gap-2 sm:gap-3 mb-4 items-end pt-2 sm:px-1">
                {/* 2nd Place */}
                {ranked[1] && (
                  <div className="flex flex-col items-center text-center px-1 py-3 sm:p-3 bg-white/[0.02] border border-white/5 rounded-2xl relative min-w-0">
                    <div className="absolute top-0 -translate-y-1/2 bg-slate-300/10 text-slate-300 border border-slate-300/20 text-xs font-black uppercase whitespace-nowrap sm:tracking-wider px-1.5 sm:px-2 py-0.5 rounded-full">
                      {/* The narrowest phones only have room for "2nd". */}
                      2nd<span className="max-[359px]:hidden"> Place</span>
                    </div>
                    <div className="relative mt-2">
                      <PlayerAvatar
                        name={ranked[1].name}
                        avatarUrl={avatarMap[ranked[1].name]}
                        size={48}
                        className="rounded-full border-2 border-slate-400/50"
                      />
                    </div>
                    <p className="text-xs font-bold text-white/90 truncate w-full mt-2">{ranked[1].name}</p>
                    <span className="text-xs font-black text-[#39FF14] mt-1 tabular-nums whitespace-nowrap">
                      {formatCurrency(ranked[1].net, true)}
                    </span>
                  </div>
                )}

                {/* 1st Place */}
                {ranked[0] && (
                  <div className="flex flex-col items-center text-center px-1 py-4 sm:p-4 bg-[#39FF14]/5 border border-[#39FF14]/20 rounded-2xl relative min-w-0 shadow-[0_0_20px_rgba(57,255,20,0.04)] scale-105 z-10">
                    <div className="absolute top-0 -translate-y-1/2 bg-yellow-500/20 text-yellow-400 border border-yellow-500/30 text-xs font-black uppercase whitespace-nowrap sm:tracking-wider px-1.5 sm:px-2.5 py-0.5 rounded-full flex items-center gap-1">
                      <Crown size={9} className="fill-yellow-400 text-yellow-400" />
                      Winner
                    </div>
                    <div className="relative mt-2">
                      <PlayerAvatar
                        name={ranked[0].name}
                        avatarUrl={avatarMap[ranked[0].name]}
                        size={56}
                        className="rounded-full border-2 border-yellow-400 shadow-[0_0_15px_rgba(234,179,8,0.2)]"
                      />
                    </div>
                    <p className="text-sm font-black text-white truncate w-full mt-2">{ranked[0].name}</p>
                    <span className="text-sm font-black text-[#39FF14] mt-1 tabular-nums whitespace-nowrap">
                      {formatCurrency(ranked[0].net, true)}
                    </span>
                  </div>
                )}

                {/* 3rd Place */}
                {ranked[2] && (
                  <div className="flex flex-col items-center text-center px-1 py-3 sm:p-3 bg-white/[0.02] border border-white/5 rounded-2xl relative min-w-0">
                    <div className="absolute top-0 -translate-y-1/2 bg-amber-600/10 text-amber-500 border border-amber-600/20 text-xs font-black uppercase whitespace-nowrap sm:tracking-wider px-1.5 sm:px-2 py-0.5 rounded-full">
                      {/* The narrowest phones only have room for "3rd". */}
                      3rd<span className="max-[359px]:hidden"> Place</span>
                    </div>
                    <div className="relative mt-2">
                      <PlayerAvatar
                        name={ranked[2].name}
                        avatarUrl={avatarMap[ranked[2].name]}
                        size={48}
                        className="rounded-full border-2 border-amber-600/50"
                      />
                    </div>
                    <p className="text-xs font-bold text-white/90 truncate w-full mt-2">{ranked[2].name}</p>
                    <span className="text-xs font-black text-[#39FF14] mt-1 tabular-nums whitespace-nowrap">
                      {formatCurrency(ranked[2].net, true)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Leaderboard list */}
            <div className="flex flex-col gap-2">
              {ranked.map((p, i) => {
                const isProfit = p.net >= 0;
                return (
                  <RankRow
                    key={p.name}
                    guest={p.guest}
                    href={`/profile/${encodeURIComponent(p.name.toLowerCase().replace(/ /g, "-"))}`}
                    className="bg-white/[0.02] border border-white/5 hover:border-white/15 rounded-xl p-3 flex items-center justify-between gap-4 hover:bg-white/[0.04] hover:shadow-[0_4px_12px_rgba(0,0,0,0.15)] transition-all duration-200 group"
                  >
                    {/* Left: Rank, Avatar, Name */}
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="w-5 text-center font-mono text-xs font-bold text-white/40 group-hover:text-white/60 shrink-0">
                        {i + 1}
                      </span>
                      <PlayerAvatar
                        name={p.name}
                        avatarUrl={avatarMap[p.name]}
                        size={36}
                        className="rounded-full border border-white/10 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-sm text-white group-hover:text-[#39FF14] transition-colors truncate flex items-center gap-1.5">
                          <span className="truncate">{p.name}</span>
                          {p.guest && (
                            <span className="shrink-0 rounded-full border border-cyan-400/40 bg-cyan-400/10 px-1.5 py-px text-[10px] font-black uppercase tracking-widest text-cyan-300">
                              Guest
                            </span>
                          )}
                        </p>
                        {/* Mobile view sub-stats */}
                        <div className="flex items-center gap-2 mt-0.5 text-xs text-white/40 font-semibold md:hidden">
                          <span>In: {formatCurrency(p.buyIn)}</span>
                          <span>·</span>
                          <span>Out: {formatCurrency(p.cashOut)}</span>
                          {p.food > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-yellow-400/80">Food: {formatCurrency(p.food)}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Middle: Desktop view sub-stats */}
                    <div className="hidden md:flex items-center gap-6 text-right shrink-0">
                      <div className="w-16">
                        <span className="block text-xs font-bold text-white/50 uppercase tracking-wider">Buy-in</span>
                        <span className="text-xs font-bold text-white/70 tabular-nums">{formatCurrency(p.buyIn)}</span>
                      </div>
                      <div className="w-16">
                        <span className="block text-xs font-bold text-white/50 uppercase tracking-wider">Cash Out</span>
                        <span className="text-xs font-bold text-white/70 tabular-nums">{formatCurrency(p.cashOut)}</span>
                      </div>
                      <div className="w-16">
                        <span className="block text-xs font-bold text-white/50 uppercase tracking-wider">Food</span>
                        <span className="text-xs font-bold text-yellow-400/70 tabular-nums">
                          {p.food > 0 ? formatCurrency(p.food) : "—"}
                        </span>
                      </div>
                    </div>

                    {/* Right: Net profit badge */}
                    <div className="shrink-0 text-right w-20 md:w-24">
                      <span
                        className={`inline-flex items-center justify-end px-2.5 py-1.5 rounded-lg text-xs md:text-sm font-black w-full text-right ${
                          isProfit
                            ? "bg-[#39FF14]/10 border border-[#39FF14]/20 text-[#39FF14] shadow-[0_0_10px_rgba(57,255,20,0.03)]"
                            : "bg-red-500/10 border border-red-500/20 text-red-400"
                        }`}
                      >
                        {formatCurrency(p.net, true)}
                      </span>
                    </div>
                  </RankRow>
                );
              })}
            </div>

            {guestRows.length > 0 && (
              <div className="mt-3 rounded-xl border border-cyan-400/20 bg-cyan-400/5 px-3.5 py-3 text-xs text-white/70">
                <p className="font-black uppercase tracking-widest text-cyan-300 mb-1">
                  One-night {guestRows.length === 1 ? "guest" : "guests"}
                </p>
                <p>
                  Counted in this game&apos;s results, but not in leaderboards or lifetime stats, and not in the
                  Payments tab (no account). Settle up in person:{" "}
                  {guestRows
                    .map(
                      (g) =>
                        `${g.name} ${formatCurrency(g.net, true)} (${guestSettleLine(g)})`,
                    )
                    .join(" · ")}
                  .
                </p>
              </div>
            )}

            {/* Totals highlighted cards */}
            <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-white/10">
              <div className="bg-black/30 border border-white/5 rounded-xl p-3 text-center">
                <p className="text-xs font-black text-white/40 uppercase tracking-widest mb-1">Buy-ins</p>
                <p className="text-xs md:text-sm font-black text-white/80 tabular-nums">{formatCurrency(totalBuyIn)}</p>
              </div>
              <div className="bg-black/30 border border-white/5 rounded-xl p-3 text-center">
                <p className="text-xs font-black text-white/40 uppercase tracking-widest mb-1 flex items-center justify-center gap-1">
                  <Pizza size={10} className="text-yellow-400" /> Food Spend
                </p>
                <p className="text-xs md:text-sm font-black text-yellow-400/80 tabular-nums">{formatCurrency(totalFood)}</p>
              </div>
              <div className="bg-[#39FF14]/5 border border-[#39FF14]/10 rounded-xl p-3 text-center shadow-[0_0_15px_rgba(57,255,20,0.02)]">
                <p className="text-xs font-black text-[#39FF14]/60 uppercase tracking-widest mb-1">Total Pot</p>
                <p className="text-xs md:text-sm font-black text-[#39FF14] tabular-nums">{formatCurrency(game.totalPot)}</p>
              </div>
            </div>

            {!!game.chipDiscrepancyPence && (
              <div className="flex items-start gap-3 bg-yellow-400/5 border border-yellow-400/20 rounded-xl px-4 py-3">
                <Scale size={16} className="text-yellow-400 shrink-0 mt-0.5" />
                <p className="text-sm text-white/70">
                  {game.chipDiscrepancyPence > 0 ? (
                    <>
                      Chips counted up{" "}
                      <span className="font-bold text-yellow-400">
                        {formatMoneyPence(game.chipDiscrepancyPence)}
                      </span>{" "}
                      over the buy-ins
                    </>
                  ) : (
                    <>
                      Chips were{" "}
                      <span className="font-bold text-yellow-400">
                        {formatMoneyPence(Math.abs(game.chipDiscrepancyPence))}
                      </span>{" "}
                      short of the buy-ins
                    </>
                  )}{" "}
                  — split evenly across all {game.players.length} players (about{" "}
                  {formatMoneyPence(Math.abs(game.chipDiscrepancyPence) / game.players.length)} each).
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {/* Payments Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-2 flex-wrap gap-2">
              <div>
                <h2 className="text-lg font-black tracking-wider uppercase text-white flex items-center gap-2">
                  <ArrowRightSquare className="text-cyan-400" size={20} />
                  Ledger
                </h2>
                <p className="text-xs text-white/50 mt-0.5">Admin-collects-all settlements</p>
              </div>
              {userIsAdmin && (
                <div className="shrink-0 flex flex-wrap items-center gap-2">
                  {!isDeleted && unpaidCount > 0 && (
                    <button
                      type="button"
                      onClick={copyWhatsAppReminder}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-[#39FF14]/10 border border-white/10 hover:border-[#39FF14]/40 text-white/70 hover:text-[#39FF14] font-bold text-xs uppercase transition-all disabled:opacity-50"
                      title="Copy a chase message for the unpaid players, ready to paste into WhatsApp"
                    >
                      <MessageCircle size={13} />
                      Copy WhatsApp reminder
                    </button>
                  )}
                  <ShareGamePosterButton share={posterShare.share} busy={posterShare.busy} />
                </div>
              )}
            </div>

            {!signedIn && settlements.length > 0 && (
              <div className="relative overflow-hidden rounded-2xl border border-[#39FF14]/35 bg-[#39FF14]/[0.06] backdrop-blur-xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 shadow-[0_0_24px_rgba(57,255,20,0.12)] animate-fade-up">
                <div className="pointer-events-none absolute -top-16 -left-10 w-48 h-48 rounded-full bg-[radial-gradient(circle,_rgba(57,255,20,0.22)_0%,_transparent_70%)]" aria-hidden="true" />
                <div className="relative flex items-center gap-3 min-w-0 flex-1">
                  <div className="p-2.5 rounded-xl bg-black/30 border border-[#39FF14]/30 shrink-0">
                    <LogIn className="text-[#39FF14]" size={18} aria-hidden="true" />
                  </div>
                  <p className="text-sm md:text-base font-black text-white leading-snug">
                    Sign in to jump straight to your own row
                  </p>
                </div>
                <Link
                  href={gamePaymentsLoginHref(game.id)}
                  className="relative inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-11 rounded-xl bg-[#39FF14] text-[#0E1117] text-xs md:text-sm font-black tracking-widest uppercase shadow-[0_0_20px_rgba(57,255,20,0.4)] hover:shadow-[0_0_28px_rgba(57,255,20,0.6)] transition-shadow shrink-0"
                >
                  <LogIn size={15} aria-hidden="true" />
                  Sign in
                </Link>
              </div>
            )}

            {settlements.length === 0 && payouts.length === 0 ? (
              <p className="text-sm text-white/40 py-8 text-center bg-black/10 border border-dashed border-white/15 rounded-xl">
                No payments required for this session
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Incoming (Owed to Admin) */}
                <div className="flex flex-col gap-3">
                  <h3 className="text-xs font-black tracking-wider uppercase text-red-400 bg-red-500/10 border border-red-500/20 px-3 py-1.5 rounded-lg flex items-center gap-2">
                    <TrendingDown size={12} className="shrink-0" />
                    Incoming (Owed to Admin)
                  </h3>
                  {settlements.length === 0 ? (
                    <p className="text-xs text-white/50 py-6 text-center bg-black/10 border border-dashed border-white/5 rounded-xl">
                      No incoming payments pending
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {settlements.map((s, i) => {
                        const receiverHandles = getHandlesFor(paymentHandles, s.to);
                        const providers = activeProviders(receiverHandles);
                        const meta = settlementMetaFor(s.from);
                        const mine = s.from === myOwedRow;
                        // B3 full fix: a settlement row's live amount is
                        // always a debt (negative, ledger.ts convention) —
                        // flip s.pence's positive magnitude to compare
                        // against the signed amount stored at tick time.
                        const staleness = computeTickStaleness(
                          settledPlayers.has(s.from.toLowerCase()),
                          meta?.settledAmountPence,
                          -s.pence,
                        );
                        return (
                          <div
                            key={`owe-${i}`}
                            ref={mine ? myRowRef : undefined}
                            className={`relative rounded-xl p-3.5 flex flex-col gap-3 transition-all duration-200 scroll-mt-24 ${
                              mine
                                ? "bg-[#39FF14]/[0.05] border border-[#39FF14]/45 shadow-[0_0_20px_rgba(57,255,20,0.18)]"
                                : "bg-white/[0.02] border border-white/5 hover:border-white/10"
                            }`}
                          >
                            {/* Top row: avatar/name + amount */}
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <PlayerAvatar
                                  name={s.from}
                                  avatarUrl={avatarMap[s.from]}
                                  size={32}
                                  className="rounded-full border border-white/10 shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-black text-white truncate">{s.from}</p>
                                  <p className="text-xs text-white/40 uppercase tracking-widest font-bold">
                                    owes {s.to}
                                  </p>
                                </div>
                              </div>
                              <p className="text-base font-black text-red-400 tabular-nums shrink-0">
                                {formatCurrency(s.pence / 100)}
                              </p>
                            </div>

                            {/* Details: small mono box */}
                            <div className="bg-black/30 border border-white/5 rounded-lg px-2.5 py-1.5 flex items-center justify-between text-xs text-white/40 font-mono">
                              <span>Breakdown:</span>
                              <span className="tabular-nums">
                                {[
                                  s.buyInPence > 0 ? `Buy-in ${formatCurrency(s.buyInPence / 100)}` : null,
                                  s.cashOutPence > 0 ? `Cash-out ${formatCurrency(s.cashOutPence / 100)}` : null,
                                  s.foodPence > 0 ? `Food ${formatCurrency(s.foodPence / 100)}` : null,
                                ].filter(Boolean).join(" · ")}
                              </span>
                            </div>

                            {/* Footer actions: settle state/links + button */}
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/5 flex-wrap">
                              {/* Left part: Payment links or Settled text */}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {providers.length > 0 && !meta ? (
                                  <>
                                    <span className="text-xs font-black tracking-widest uppercase text-white/50 mr-1">
                                      Pay:
                                    </span>
                                    {providers.map((provider) => {
                                      const href = buildPaymentLink(provider, receiverHandles[provider], s.pence);
                                      if (!href) return null;
                                      return (
                                        <a
                                          key={provider}
                                          href={href}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className={`inline-flex items-center justify-center min-h-10 px-3.5 rounded-xl text-xs font-black tracking-widest uppercase border transition-all duration-200 ${getProviderStyle(provider)}`}
                                        >
                                          {PROVIDER_LABEL[provider]}
                                        </a>
                                      );
                                    })}
                                  </>
                                ) : null}
                                {meta && !staleness.stale && (
                                  <p className="text-xs text-[#39FF14]/80 tracking-wider truncate" title={new Date(meta.settledAt).toLocaleString()}>
                                    Paid {relativeTime(meta.settledAt)}
                                    {meta.settledByName ? ` · ${meta.settledByName}` : ""}
                                  </p>
                                )}
                                {staleness.stale && (
                                  <p className="text-xs text-amber-300/90 tracking-wider">
                                    Paid {formatCurrency(staleness.paidPence / 100)}, now owes{" "}
                                    {formatCurrency(staleness.morePence / 100)} more
                                  </p>
                                )}
                              </div>

                              {/* Right part: action button */}
                              <div className="shrink-0 flex items-center gap-1.5 flex-wrap justify-end">
                                {isDeleted ? (
                                  <span className="text-xs font-black tracking-widest uppercase text-white/50">
                                    Payments locked — game deleted
                                  </span>
                                ) : (
                                  <SettlementSettleButton
                                    gameId={game.id}
                                    playerName={s.from}
                                    isAdmin={userIsAdmin}
                                    initialSettled={settledPlayers.has(s.from.toLowerCase())}
                                  />
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Outgoing (Admin Payouts) */}
                <div className="flex flex-col gap-3">
                  <h3 className="text-xs font-black tracking-wider uppercase text-[#39FF14] bg-[#39FF14]/10 border border-[#39FF14]/20 px-3 py-1.5 rounded-lg flex items-center gap-2">
                    <TrendingUp size={12} className="shrink-0" />
                    Outgoing (Admin Payouts)
                  </h3>
                  {userIsAdmin && payouts.length > 0 && (
                    <Link
                      href={`/admin/payouts?game=${encodeURIComponent(game.id)}`}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-11 rounded-lg text-xs font-black tracking-widest uppercase border bg-blue-600/15 border-blue-500/40 text-blue-300 hover:bg-blue-600/25 hover:border-blue-400 shadow-[0_0_12px_rgba(59,130,246,0.12)] transition-colors"
                    >
                      <Banknote size={14} aria-hidden="true" />
                      Pay winners with PayPal
                    </Link>
                  )}
                  {payouts.length === 0 ? (
                    <p className="text-xs text-white/50 py-6 text-center bg-black/10 border border-dashed border-white/5 rounded-xl">
                      No outgoing payouts pending
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {payouts.map((p, i) => {
                        const receiverHandles = getHandlesFor(paymentHandles, p.to);
                        const providers = activeProviders(receiverHandles);
                        const meta = settlementMetaFor(p.to);
                        // B3 full fix: a payout row's live amount is always
                        // a credit (positive, ledger.ts convention) — p.pence
                        // is already that positive magnitude.
                        const staleness = computeTickStaleness(
                          settledPlayers.has(p.to.toLowerCase()),
                          meta?.settledAmountPence,
                          p.pence,
                        );
                        return (
                          <div
                            key={`pay-${i}`}
                            className="relative bg-white/[0.02] border border-white/5 rounded-xl p-3.5 flex flex-col gap-3 hover:border-white/10 transition-all duration-200"
                          >
                            {/* Top row: avatar/name + amount */}
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <PlayerAvatar
                                  name={p.to}
                                  avatarUrl={avatarMap[p.to]}
                                  size={32}
                                  className="rounded-full border border-white/10 shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-black text-white truncate">{p.to}</p>
                                  <p className="text-xs text-[#39FF14]/70 uppercase tracking-widest font-bold">
                                    receives from {p.from}
                                  </p>
                                </div>
                              </div>
                              <p className="text-base font-black text-[#39FF14] tabular-nums shrink-0">
                                {formatCurrency(p.pence / 100)}
                              </p>
                            </div>

                            {/* Details: small mono box */}
                            <div className="bg-black/30 border border-white/5 rounded-lg px-2.5 py-1.5 flex items-center justify-between text-xs text-white/40 font-mono">
                              <span>Breakdown:</span>
                              <span className="tabular-nums">
                                {[
                                  p.buyInPence > 0 ? `Buy-in ${formatCurrency(p.buyInPence / 100)}` : null,
                                  p.cashOutPence > 0 ? `Cash-out ${formatCurrency(p.cashOutPence / 100)}` : null,
                                  p.foodPence > 0 ? `Food ${formatCurrency(p.foodPence / 100)}` : null,
                                ].filter(Boolean).join(" · ")}
                              </span>
                            </div>

                            {/* Footer actions: settle state/links + button */}
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/5 flex-wrap">
                              {/* Left part: Payment links or Settled text */}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {providers.length > 0 && !meta ? (
                                  <>
                                    <span className="text-xs font-black tracking-widest uppercase text-white/50 mr-1">
                                      Pay:
                                    </span>
                                    {providers.map((provider) => {
                                      const href = buildPaymentLink(provider, receiverHandles[provider], p.pence);
                                      if (!href) return null;
                                      return (
                                        <a
                                          key={provider}
                                          href={href}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className={`inline-flex items-center justify-center min-h-10 px-3.5 rounded-xl text-xs font-black tracking-widest uppercase border transition-all duration-200 ${getProviderStyle(provider)}`}
                                        >
                                          {PROVIDER_LABEL[provider]}
                                        </a>
                                      );
                                    })}
                                  </>
                                ) : null}
                                {meta && !staleness.stale && (
                                  <p className="text-xs text-[#39FF14]/80 tracking-wider truncate" title={new Date(meta.settledAt).toLocaleString()}>
                                    Paid {relativeTime(meta.settledAt)}
                                    {meta.settledByName ? ` · ${meta.settledByName}` : ""}
                                  </p>
                                )}
                                {staleness.stale && (
                                  <p className="text-xs text-amber-300/90 tracking-wider">
                                    Paid {formatCurrency(staleness.paidPence / 100)}, now owed{" "}
                                    {formatCurrency(staleness.morePence / 100)} more
                                  </p>
                                )}
                              </div>

                              {/* Right part: Action button */}
                              <div className="shrink-0">
                                {isDeleted ? (
                                  <span className="text-xs font-black tracking-widest uppercase text-white/50">
                                    Payments locked — game deleted
                                  </span>
                                ) : (
                                  <SettlementSettleButton
                                    gameId={game.id}
                                    playerName={p.to}
                                    isAdmin={userIsAdmin}
                                    initialSettled={settledPlayers.has(p.to.toLowerCase())}
                                  />
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
    <GameReactions gameId={game.id} initialReactions={reactions} />
    <StoryOfTheNightCard story={story} />
    <StackTimelineChart timeline={stackTimeline} />
    <SideBets
      gameId={game.id}
      mode="history"
      initialBets={sideBets}
      playerNames={game.players.filter((p) => !p.guest).map((p) => p.name)}
    />
    <GameLog rows={eventLog} />
    </>
  );
}
