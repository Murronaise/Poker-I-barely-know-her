"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/Skeleton";
import { useState, useEffect, useRef } from "react";
import Link from "@/lib/groups/nav";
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
} from "@/components/icons";
import { toast } from "sonner";
import { guestSettleLine } from "@/lib/guests";
import NightPhotos from "@/components/NightPhotos";
import PayEachOther from "@/components/PayEachOther";
import PlayerAvatar from "@/components/PlayerAvatar";
import ResultsBoard from "@/components/ResultsBoard";
import GameLog from "@/components/GameLog";
import SideBets from "@/components/SideBets";
import GameReactions from "@/components/GameReactions";
import type { GameReaction } from "@/lib/game-reactions-db";
import type { SideBet } from "@/lib/side-bets-db";
import type { StackTimeline } from "@/lib/stack-timeline";
import StoryOfTheNightCard from "@/components/StoryOfTheNight";
import HandOfTheNight from "@/components/HandOfTheNight";
import { savedNightHand } from "@/lib/hand-of-the-night";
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
import { formatCurrency, formatGameDate } from "@/lib/format";
import { gamePaymentsLoginHref } from "@/lib/game-share";
import { formatMoneyPence } from "@/lib/money";

// Fetched only for a night that has a timeline: it brings the chart library with
// it. The placeholder is the height of the closed card, so nothing jumps.
const StackTimelineChart = dynamic(() => import("@/components/StackTimelineChart"), {
  ssr: false,
  loading: () => <Skeleton className="h-[46px] w-full rounded-2xl mb-4" />,
});

const getProviderStyle = (provider: PaymentProvider): string => {
  switch (provider) {
    case "paypal":
      // Vibrant PayPal blue theme: high contrast light blue text, dark blue/indigo translucent bg, distinct border
      return "bg-blue-600/15 border-blue-500/40 text-blue-400 hover:bg-blue-600/25 hover:border-blue-400 hover:text-blue-300 shadow-[0_0_12px_rgba(59,130,246,0.12)]";
    case "monzo":
      // Hot coral / orange Monzo theme
      return "bg-[#FF6F61]/10 border-[#FF6F61]/30 text-[#FF6F61] hover:bg-[#FF6F61]/20 hover:border-[#FF6F61] hover:text-[#ff7880] shadow-[0_0_12px_rgba(255,79,90,0.08)]";
    default:
      return "bg-white/5 border-white/10 text-white/60 hover:bg-white/10";
  }
};


/** Small "Guest" pill next to a one-night guest's name. */
/** The buy-in / cash-out / food figures behind a payment. Each stays on one line. */
function PaymentBreakdown({
  buyInPence,
  cashOutPence,
  foodPence,
}: {
  buyInPence: number;
  cashOutPence: number;
  foodPence: number;
}) {
  const parts = [
    { label: "In", pence: buyInPence },
    { label: "Out", pence: cashOutPence },
    { label: "Food", pence: foodPence },
    // They paid for it, so everyone else's shares come to them.
    { label: "Food back", pence: -foodPence },
  ].filter((part) => part.pence > 0);

  return (
    <div className="bg-black/30 border border-white/5 rounded-lg px-2.5 py-1.5 text-sm text-white/65">
      <span className="flex flex-wrap gap-x-4 gap-y-0.5 tabular-nums">
        {parts.map((part) => (
          <span key={part.label} className="whitespace-nowrap">
            {part.label} {formatCurrency(part.pence / 100)}
          </span>
        ))}
      </span>
    </div>
  );
}

type GameHistoryDetailsProps = {
  /** Shown straight under the results card. */
  afterResults?: React.ReactNode;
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

/** The game was edited after this payment: say what's left, and which way. */
function StaleTickNote({
  player,
  host,
  paidPence,
  openPence,
}: {
  player: string;
  host: string;
  paidPence: number;
  openPence: number;
}) {
  const [from, to] = openPence < 0 ? [player, host] : [host, player];
  return (
    <p className="text-sm font-bold text-amber-300/90">
      Settled at {formatCurrency(paidPence / 100)}, then edited. {from} still owes {to}{" "}
      {formatCurrency(Math.abs(openPence) / 100)}
    </p>
  );
}

export default function GameHistoryDetails({
  afterResults,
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
  const nightHand = savedNightHand(eventLog)?.hand;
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
  // Someone who paid before the game was edited is only chased for the rest.
  const unpaidRows = settlements
    .filter((s) => !settledPlayers.has(s.from.toLowerCase()))
    .map((s) => {
      const tick = settlementRecordsRaw[s.from.toLowerCase()];
      const staleness = computeTickStaleness(Boolean(tick), tick?.settledAmountPence, -s.pence);
      return staleness.stale ? { ...s, pence: Math.max(0, -staleness.openPence) } : s;
    })
    .filter((s) => s.pence > 0);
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
      toast.success("Copied. Paste it into WhatsApp.");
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
    return `on ${formatGameDate(new Date(iso))}`;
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
    <div
      className="rise-in bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl flex flex-col overflow-hidden shrink-0 mb-6 shadow-xl"
      style={{ ["--rise-delay" as string]: "80ms" }}
    >
      {/* Full-Width Segmented Tab Switcher (Evenly Split): box score vs. till receipt */}
      <div className="flex gap-1 bg-black/40 border-b border-white/10 p-1 shrink-0 w-full">
        <button
          onClick={() => setActiveTab("standings")}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-black rounded-xl transition-all duration-200 ${
            activeTab === "standings"
              ? "bg-[#7DFF62]/15 border border-[#7DFF62]/40 text-[#7DFF62] shadow-[0_0_12px_rgba(57,255,20,0.15)]"
              : "border border-transparent text-white/55 hover:text-white"
          }`}
        >
          <Crown size={16} />
          Standings
        </button>
        <button
          onClick={() => setActiveTab("payments")}
          className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-black rounded-xl transition-all duration-200 ${
            activeTab === "payments"
              ? "bg-cyan-400/15 border border-cyan-400/40 text-cyan-300 shadow-[0_0_12px_rgba(232,201,143,0.18)]"
              : "border border-transparent text-white/55 hover:text-white"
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
            {/* Box-score header */}
            <div className="hidden md:flex items-end justify-between gap-4 border-b border-white/10 pb-4 mb-1">
              <div>
                <h2 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
                  <Crown className="text-yellow-400" size={20} />
                  Final standings
                </h2>
              </div>
              <p className="text-xs text-white/60">Food isn&apos;t counted here.</p>
            </div>

            <ResultsBoard rows={ranked} avatarMap={avatarMap} />

            {guestRows.length > 0 && (
              <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/5 px-3.5 py-3 text-xs text-white/70">
                <p className="font-black text-cyan-300 mb-1">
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

            {/* Totals: a scoreboard strip under the box score */}
            <div className="grid grid-cols-3 rounded-xl border border-white/10 bg-black/35 divide-x divide-white/10 overflow-hidden">
              <div className="px-2 py-2.5 text-center min-w-0">
                <p className="text-xs font-black text-white/55 mb-0.5">Buy-ins</p>
                <p className="font-mono text-sm md:text-base font-black text-white/85 tabular-nums truncate">{formatCurrency(totalBuyIn)}</p>
              </div>
              <div className="px-2 py-2.5 text-center min-w-0">
                <p className="text-xs font-black text-white/55 mb-0.5 flex items-center justify-center gap-1">
                  <Pizza size={10} className="text-pink-400 shrink-0" /> Food
                </p>
                <p className="font-mono text-sm md:text-base font-black text-pink-400/85 tabular-nums truncate">{formatCurrency(totalFood)}</p>
              </div>
              <div className="px-2 py-2.5 text-center min-w-0 bg-[#7DFF62]/[0.06]">
                <p className="text-xs font-black text-cyan-400/70 mb-0.5">Total pot</p>
                <p className="font-mono text-sm md:text-base font-black text-cyan-400 tabular-nums truncate drop-shadow-[0_0_8px_rgba(232,201,143,0.4)]">{formatCurrency(game.totalPot)}</p>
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
                  )}
                  , so the difference was shared out between the cash-outs.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            {/* Payments Header */}
            <div className="flex items-center justify-between border-b border-dashed border-white/15 pb-4 mb-1 flex-wrap gap-2">
              <div>
                <h2 className="text-lg font-black tracking-tight text-white flex items-center gap-2">
                  <ArrowRightSquare className="text-cyan-400" size={20} />
                  Who pays who
                </h2>
                <p className="text-sm text-white/65 mt-0.5">
                  {settlements.length > 0
                    ? `Losers pay ${settlements[0].to}, then ${settlements[0].to} pays the winners.`
                    : "Who owes what from the night."}
                </p>
              </div>
              {userIsAdmin && (
                <div className="flex flex-wrap items-center gap-2">
                  {!isDeleted && unpaidCount > 0 && (
                    <button
                      type="button"
                      onClick={copyWhatsAppReminder}
                      className="inline-flex items-center gap-1.5 min-h-11 px-3 rounded-lg bg-white/5 hover:bg-[#7DFF62]/10 border border-white/10 hover:border-[#7DFF62]/40 text-white/70 hover:text-[#7DFF62] font-bold text-xs transition-all disabled:opacity-50"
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
              <div className="relative overflow-hidden rounded-2xl border border-[#7DFF62]/35 bg-[#7DFF62]/[0.06] backdrop-blur-xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 shadow-[0_0_24px_rgba(57,255,20,0.12)] animate-fade-up">
                <div className="pointer-events-none absolute -top-16 -left-10 w-48 h-48 rounded-full bg-[radial-gradient(circle,_rgba(57,255,20,0.22)_0%,_transparent_70%)]" aria-hidden="true" />
                <div className="relative flex items-center gap-3 min-w-0 flex-1">
                  <div className="p-2.5 rounded-xl bg-black/30 border border-[#7DFF62]/30 shrink-0">
                    <LogIn className="text-[#7DFF62]" size={18} aria-hidden="true" />
                  </div>
                  <p className="text-sm md:text-base font-black text-white leading-snug">
                    Log in to jump straight to your own row
                  </p>
                </div>
                <Link
                  href={gamePaymentsLoginHref(game.id)}
                  className="relative inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-11 rounded-xl bg-[#7DFF62] text-[#070909] text-sm font-black shadow-[0_0_20px_rgba(57,255,20,0.4)] hover:shadow-[0_0_28px_rgba(57,255,20,0.6)] transition-shadow shrink-0"
                >
                  <LogIn size={15} aria-hidden="true" />
                  Log in
                </Link>
              </div>
            )}

            {settlements.length === 0 && payouts.length === 0 ? (
              <p className="font-mono text-sm text-white/55 py-8 text-center bg-black/10 border border-dashed border-white/15 rounded-xl">
                No payments needed for this night
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="receipt-slip flex flex-col">
                  <ReceiptHead
                    tone="red"
                    icon={<TrendingDown size={12} className="shrink-0" />}
                    title="Paying in"
                    count={settlements.length}
                    paid={settlements.filter((s) => settledPlayers.has(s.from.toLowerCase())).length}
                  />
                  {settlements.length === 0 ? (
                    <p className="font-mono text-xs text-white/60 py-6 text-center">
                      Nobody owes anything
                    </p>
                  ) : (
                    <div className="flex flex-col divide-y divide-dashed divide-white/15">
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
                          meta !== null,
                          meta?.settledAmountPence,
                          -s.pence,
                        );
                        return (
                          <div
                            key={`owe-${i}`}
                            ref={mine ? myRowRef : undefined}
                            className={`relative px-3.5 py-3.5 flex flex-col gap-3 transition-all duration-200 scroll-mt-24 ${
                              mine
                                ? "bg-[#7DFF62]/[0.06] shadow-[inset_3px_0_0_#7DFF62,0_0_20px_rgba(57,255,20,0.15)]"
                                : ""
                            }`}
                          >
                            {meta && !staleness.stale && <PaidStamp />}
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
                                  <p className="text-sm font-black text-white truncate">{s.from}</p>
                                  <p className="text-sm text-white/65">
                                    {meta && !staleness.stale ? "Paid" : "Owes"} {s.to}
                                  </p>
                                </div>
                              </div>
                              <p className={`font-mono text-lg font-black tabular-nums shrink-0 ${meta && !staleness.stale ? "text-white/70" : "text-red-400"}`}>
                                {formatCurrency(s.pence / 100)}
                              </p>
                            </div>

                            <PaymentBreakdown {...s} />

                            {/* Footer actions: settle state/links + button */}
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              {/* Left part: Payment links or Settled text */}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {providers.length > 0 && !meta ? (
                                  <>
                                    <span className="text-xs font-black text-white/60 mr-1">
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
                                          className={`inline-flex items-center justify-center min-h-10 px-3.5 rounded-xl text-sm font-black border transition-all duration-200 ${getProviderStyle(provider)}`}
                                        >
                                          {PROVIDER_LABEL[provider]}
                                        </a>
                                      );
                                    })}
                                  </>
                                ) : null}
                                {meta && !staleness.stale && (
                                  <p className="font-mono text-xs text-[#7DFF62]/80 tracking-wider truncate" title={new Date(meta.settledAt).toLocaleString()}>
                                    Paid {relativeTime(meta.settledAt)}
                                    {meta.settledByName ? ` · ${meta.settledByName}` : ""}
                                  </p>
                                )}
                                {staleness.stale && (
                                  <StaleTickNote player={s.from} host={s.to} {...staleness} />
                                )}
                              </div>

                              {/* Right part: action button */}
                              <div className="shrink-0 flex items-center gap-1.5 flex-wrap justify-end">
                                {isDeleted ? (
                                  <span className="text-xs font-black text-white/60">
                                    Night deleted, so no payments
                                  </span>
                                ) : !userIsAdmin && meta && !staleness.stale ? null : (
                                  // Players have the stamp and the date; the button's for the host.
                                  <SettlementSettleButton
                                    // A changed amount (edited game) resets the button to match.
                                    key={s.pence}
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
                  <ReceiptFoot />
                </div>

                {/* Outgoing (Admin Payouts) */}
                <div className="receipt-slip flex flex-col">
                  <ReceiptHead
                    tone="green"
                    icon={<TrendingUp size={12} className="shrink-0" />}
                    title="Paying out"
                    count={payouts.length}
                    paid={payouts.filter((p) => settledPlayers.has(p.to.toLowerCase())).length}
                  />
                  {userIsAdmin && payouts.length > 0 && (
                    <div className="px-3.5 pt-3">
                      <Link
                        href={`/admin/payouts?game=${encodeURIComponent(game.id)}`}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-11 rounded-lg text-sm font-black border bg-blue-600/15 border-blue-500/40 text-blue-300 hover:bg-blue-600/25 hover:border-blue-400 shadow-[0_0_12px_rgba(59,130,246,0.12)] transition-colors"
                      >
                        <Banknote size={14} aria-hidden="true" />
                        Pay the winners
                      </Link>
                    </div>
                  )}
                  {payouts.length === 0 ? (
                    <p className="font-mono text-xs text-white/60 py-6 text-center">
                      Nobody to pay out
                    </p>
                  ) : (
                    <div className="flex flex-col divide-y divide-dashed divide-white/15">
                      {payouts.map((p, i) => {
                        const receiverHandles = getHandlesFor(paymentHandles, p.to);
                        const providers = activeProviders(receiverHandles);
                        const meta = settlementMetaFor(p.to);
                        // B3 full fix: a payout row's live amount is always
                        // a credit (positive, ledger.ts convention) — p.pence
                        // is already that positive magnitude.
                        const staleness = computeTickStaleness(
                          meta !== null,
                          meta?.settledAmountPence,
                          p.pence,
                        );
                        return (
                          <div
                            key={`pay-${i}`}
                            className="relative px-3.5 py-3.5 flex flex-col gap-3 transition-all duration-200"
                          >
                            {meta && !staleness.stale && <PaidStamp />}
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
                                  <p className="text-sm font-black text-white truncate">{p.to}</p>
                                  <p className="text-sm text-white/65 truncate">
                                    {meta && !staleness.stale ? `Paid by ${p.from}` : `${p.from} owes them`}
                                  </p>
                                </div>
                              </div>
                              <p className={`font-mono text-lg font-black tabular-nums shrink-0 ${meta && !staleness.stale ? "text-white/70" : "text-[#7DFF62]"}`}>
                                {formatCurrency(p.pence / 100)}
                              </p>
                            </div>

                            <PaymentBreakdown {...p} />

                            {/* Footer actions: settle state/links + button */}
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              {/* Left part: Payment links or Settled text */}
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {userIsAdmin && providers.length > 0 && !meta ? (
                                  <>
                                    <span className="text-xs font-black text-white/60 mr-1">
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
                                          className={`inline-flex items-center justify-center min-h-10 px-3.5 rounded-xl text-sm font-black border transition-all duration-200 ${getProviderStyle(provider)}`}
                                        >
                                          {PROVIDER_LABEL[provider]}
                                        </a>
                                      );
                                    })}
                                  </>
                                ) : null}
                                {meta && !staleness.stale && (
                                  <p className="font-mono text-xs text-[#7DFF62]/80 tracking-wider truncate" title={new Date(meta.settledAt).toLocaleString()}>
                                    Paid {relativeTime(meta.settledAt)}
                                    {meta.settledByName ? ` · ${meta.settledByName}` : ""}
                                  </p>
                                )}
                                {staleness.stale && (
                                  <StaleTickNote player={p.to} host={p.from} {...staleness} />
                                )}
                              </div>

                              {/* Right part: Action button */}
                              <div className="shrink-0">
                                {isDeleted ? (
                                  <span className="text-xs font-black text-white/60">
                                    Night deleted, so no payments
                                  </span>
                                ) : !userIsAdmin && meta && !staleness.stale ? null : (
                                  // Players have the stamp and the date; the button's for the host.
                                  <SettlementSettleButton
                                    // A changed amount (edited game) resets the button to match.
                                    key={p.pence}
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
                  <ReceiptFoot />
                </div>
              </div>
            )}
            {userIsAdmin && !isDeleted && (
              <PayEachOther
                host={settlements[0]?.to ?? payouts[0]?.from ?? ""}
                night={formatGameDate(game.date)}
                owing={settlements.filter((o) => !settledPlayers.has(o.from.toLowerCase())).map((o) => ({ name: o.from, pence: o.pence }))}
                owed={payouts.filter((o) => !settledPlayers.has(o.to.toLowerCase())).map((o) => ({ name: o.to, pence: o.pence }))}
                avatarMap={avatarMap}
              />
            )}
          </div>
        )}
      </div>
    </div>
    {afterResults}
    {signedIn && !isDeleted && <NightPhotos gameId={game.id} />}
    <GameReactions gameId={game.id} initialReactions={reactions} />
    {nightHand && <HandOfTheNight hand={nightHand} avatarUrl={avatarMap[nightHand.player]} />}
    <StoryOfTheNightCard story={story} avatarMap={avatarMap} />
    {stackTimeline && <StackTimelineChart timeline={stackTimeline} />}
    <SideBets
      gameId={game.id}
      mode="history"
      initialBets={sideBets}
      playerNames={game.players.filter((p) => !p.guest).map((p) => p.name)}
      avatarMap={avatarMap}
    />
    <GameLog rows={eventLog} />
    </>
  );
}

/** Header of one till-slip column on the Payments tab. */
function ReceiptHead({
  tone,
  icon,
  title,
  count,
  paid,
}: {
  tone: "red" | "green";
  icon: React.ReactNode;
  title: string;
  count: number;
  paid: number;
}) {
  const color = tone === "red" ? "text-red-400" : "text-[#7DFF62]";
  return (
    <div className="px-3.5 pt-3 pb-2.5 border-b-2 border-double border-white/15">
      <p className="text-xs text-white/50 text-center">
        Poker night receipt
      </p>
      <h3 className={`mt-1.5 flex items-center justify-between gap-2 text-xs font-black ${color}`}>
        <span className="flex items-center gap-2 min-w-0">
          {icon}
          <span className="truncate">{title}</span>
        </span>
        <span className="shrink-0 text-white/55 tabular-nums">
          {count === 0 ? "" : paid === count ? "All paid" : `${paid} of ${count} paid`}
        </span>
      </h3>
    </div>
  );
}

/** Tear-off footer of a till slip: a fake barcode, purely decorative. */
function ReceiptFoot() {
  return (
    <div aria-hidden="true" className="mt-auto px-3.5 pt-2 pb-3 border-t border-dashed border-white/15">
      <div className="mx-auto h-5 w-32 opacity-25 bg-[repeating-linear-gradient(90deg,#fff_0_1px,transparent_1px_3px,#fff_3px_5px,transparent_5px_6px,#fff_6px_7px,transparent_7px_10px)]" />
    </div>
  );
}

/** Rubber "PAID" stamp on a settled receipt line, between the name and the amount. */
function PaidStamp() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute hidden min-[360px]:block right-[30%] top-[1.15rem] sm:right-[26%] select-none"
    >
      <span className="paid-stamp block px-1.5 py-px font-mono text-sm font-black tracking-[0.25em] text-[#7DFF62]/40">
        PAID
      </span>
    </span>
  );
}
