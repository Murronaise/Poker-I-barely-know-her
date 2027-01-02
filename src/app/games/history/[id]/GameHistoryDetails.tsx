"use client";

// Under the open drawer: the results, who still has to pay who, and the rest of the night's story.

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "@/lib/groups/nav";
import { toast } from "sonner";
import { Brass, ChevronRight, MessageCircle } from "@/components/icons";
import AfterGameChecklist from "@/components/AfterGameChecklist";
import GameLog from "@/components/GameLog";
import GameReactions from "@/components/GameReactions";
import HandOfTheNight from "@/components/HandOfTheNight";
import NightPhotos from "@/components/NightPhotos";
import PayEachOther from "@/components/PayEachOther";
import PlayerAvatar from "@/components/PlayerAvatar";
import ShareGamePosterButton, { useResultsPosterShare } from "@/components/ShareGamePosterButton";
import SideBets from "@/components/SideBets";
import StoryOfTheNightCard from "@/components/StoryOfTheNight";
import Row from "@/components/vault/Row";
import { formatCurrency, formatGameDate } from "@/lib/format";
import type { GameEventRow } from "@/lib/game-events-db";
import type { GameReaction } from "@/lib/game-reactions-db";
import { gamePaymentsLoginHref } from "@/lib/game-share";
import { guestSettleLine } from "@/lib/guests";
import { savedNightHand } from "@/lib/hand-of-the-night";
import type { HistoricalGame } from "@/lib/historical-games";
import { formatMoney, formatMoneyPence } from "@/lib/money";
import { activeProviders, buildPaymentLink, getHandlesFor, PROVIDER_LABEL, type PaymentHandles } from "@/lib/payment-links";
import { profileSlug } from "@/lib/registered-players";
import { sessionStory, winnerShare } from "@/lib/session-story";
import { stillOpenPence } from "@/lib/settlement-amount";
import type { SettlementRecord } from "@/lib/settlements-db";
import type { SideBet } from "@/lib/side-bets-db";
import type { StackTimeline } from "@/lib/stack-timeline";
import type { StoryOfTheNight } from "@/lib/story-of-night";
import { wonWords } from "@/lib/winner-words";
import PaymentLine, { type Payment } from "./Lines";

// Fetched only for a night that has a timeline: it brings the chart library with it.
const StackTimelineChart = dynamic(() => import("@/components/StackTimelineChart"), { ssr: false });

const TABS = [
  ["standings", "Results"],
  ["payments", "Payments"],
  ["story", "Story"],
] as const;
type Tab = (typeof TABS)[number][0];

const H2 = "text-[19px] font-bold leading-tight text-white";
const QUIET = "text-[15px] font-medium leading-snug text-[#C9C4B8]";
const people = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

export type NightProps = {
  game: HistoricalGame;
  /** Best first. */
  ranked: { name: string; buyIn: number; cashOut: number; food: number; net: number; /** One-night guest: no profile page, no payments. */ guest?: boolean }[];
  avatarMap: Record<string, string>;
  /** Paying in to the host. */
  settlements: Payment[];
  /** The host paying out. */
  payouts: Payment[];
  userIsAdmin: boolean;
  /** Ticked, with nothing left open since. */
  settledPlayersList: string[];
  paymentHandles: Map<string, PaymentHandles>;
  settlementRecordsRaw: Record<string, SettlementRecord>;
  totalBuyIn: number;
  totalFood: number;
  foodPayer: string;
  /** Lower-cased roster names the signed-in viewer plays under. */
  viewerKeys: string[];
  /** Tab to open on (from ?tab=payments, read by the server page). */
  initialTab?: "standings" | "payments";
  /** A signed-in visitor (any role). Signed-out visitors are offered a log in. */
  signedIn: boolean;
  /** Soft-deleted game: hide every control that pays or reminds. */
  isDeleted: boolean;
  /** Rebuys, busts and so on, oldest first. Empty for a night from before there was a log. */
  eventLog: GameEventRow[];
  story: StoryOfTheNight;
  /** Null when there's nothing worth drawing. */
  stackTimeline: StackTimeline | null;
  sideBets: SideBet[];
  /** Null when they aren't available. */
  reactions: GameReaction[] | null;
  /** Shown in the story: badges earned, and the host's own notes. */
  badges?: ReactNode;
  notes?: ReactNode;
  /** Under every tab: the next game. */
  next?: ReactNode;
};

export default function GameHistoryDetails(props: NightProps) {
  const { game, avatarMap, settlements, payouts, userIsAdmin, paymentHandles, settlementRecordsRaw, viewerKeys, isDeleted, signedIn } = props;
  const [tab, setTab] = useState<Tab>(props.initialTab ?? "standings");
  const tabs = useRef<HTMLDivElement>(null);
  const settledPlayers = new Set(props.settledPlayersList);
  const tickOf = (name: string): SettlementRecord | null => settlementRecordsRaw[name.toLowerCase()] ?? null;
  const isSettled = (name: string) => settledPlayers.has(name.toLowerCase());

  // Made when the host opens the page, so the share sheet can open on the tap.
  // The fingerprint (players + poker nets) makes it remake the poster after an edit.
  const posterFingerprint = game.players.map((p) => `${p.name}:${p.buyIn}:${p.cashOut}`).join("|");
  const posterShare = useResultsPosterShare(game.id, userIsAdmin, posterFingerprint);

  // What's still to change hands: below nothing when it's coming in, above when it's going out.
  const open = [...settlements.map((s) => stillOpenPence(tickOf(s.from), -s.pence)), ...payouts.map((p) => stillOpenPence(tickOf(p.to), p.pence))].filter(Boolean);
  const toCome = open.filter((p) => p < 0);
  const toGo = open.filter((p) => p > 0);
  const total = (list: number[]) => Math.abs(list.reduce((sum, p) => sum + p, 0));

  // Who the WhatsApp reminder would chase. Someone who paid before the game was edited is only chased for the rest.
  const unpaidRows = settlements
    .map((s) => ({ ...s, pence: Math.max(0, -stillOpenPence(tickOf(s.from), -s.pence)) }))
    .filter((s) => !isSettled(s.from) && s.pence > 0);
  const allPayoutsSettled = payouts.every((p) => isSettled(p.to));

  // No field keeps track of this one, so it's only for this visit.
  const [posterShared, setPosterShared] = useState(false);
  // Only while something real is left, so an old settled night doesn't show it every time.
  const jobsLeft = userIsAdmin && !isDeleted && (!!game.chipDiscrepancyPence || unpaidRows.length > 0 || !allPayoutsSettled);

  const showTab = (next: Tab) => {
    setTab(next);
    const top = tabs.current?.getBoundingClientRect().top ?? 0;
    if (top < 60) tabs.current?.scrollIntoView({ block: "start" });
  };

  // Names, amounts and the host's payment links, copied for pasting. Nothing is sent.
  const copyWhatsAppReminder = async () => {
    if (unpaidRows.length === 0) return;
    const receiver = unpaidRows[0].to;
    const handles = getHandlesFor(paymentHandles, receiver);
    const links = activeProviders(handles).flatMap((provider) => {
      const href = buildPaymentLink(provider, handles[provider]);
      return href ? [`${PROVIDER_LABEL[provider]} ${href}`] : [];
    });
    const lines = [`Still owe from poker at ${game.location} on ${game.date}:`, ...unpaidRows.map((s) => `- ${s.from}: ${formatMoneyPence(s.pence)}`)];
    if (links.length > 0) lines.push(`Pay ${receiver}: ${links.join(" / ")}`);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast.success("Copied. Paste it into WhatsApp.");
    } catch {
      toast.error("Couldn't copy. Try again.");
    }
  };

  // Somebody who still owes on this night: bring their own line into view.
  const myOwedRow = settlements.find((s) => viewerKeys.includes(s.from.toLowerCase()) && !isSettled(s.from))?.from;
  const myRow = useRef<HTMLLIElement | null>(null);
  const scrolled = useRef(false);
  useEffect(() => {
    if (tab !== "payments" || !myOwedRow || scrolled.current) return;
    const t = window.setTimeout(() => {
      scrolled.current = true;
      myRow.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 150);
    return () => window.clearTimeout(t);
  }, [tab, myOwedRow]);

  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setNow(Date.now()), 0);
    return () => clearTimeout(t);
  }, []);
  const when = (iso: string): string => {
    const minutes = now === null ? 0 : Math.floor((now - new Date(iso).getTime()) / 60_000);
    if (!(minutes >= 1)) return "just now";
    if (minutes < 60) return `${minutes}m ago`;
    if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h ago`;
    return minutes < 7 * 24 * 60 ? `${Math.floor(minutes / (24 * 60))}d ago` : `on ${formatGameDate(new Date(iso))}`;
  };

  const host = settlements[0]?.to ?? payouts[0]?.from ?? "";
  const noLines = settlements.length === 0 && payouts.length === 0;
  const line = (payment: Payment, player: string) => (
    <PaymentLine
      key={player}
      payment={payment}
      player={player}
      gameId={game.id}
      tick={tickOf(player)}
      settled={isSettled(player)}
      handles={getHandlesFor(paymentHandles, payment.to)}
      avatarMap={avatarMap}
      isHost={userIsAdmin}
      isDeleted={isDeleted}
      mine={player === myOwedRow}
      rowRef={player === myOwedRow ? myRow : undefined}
      when={when}
    />
  );
  const paidOf = (names: string[]) => {
    const done = names.filter(isSettled).length;
    return done === names.length ? "All paid" : `${done} of ${names.length} paid`;
  };
  const nightHand = savedNightHand(props.eventLog)?.hand;

  return (
    <div className="px-5">
      <div ref={tabs} role="tablist" aria-label="What to see" className="flex scroll-mt-20 rounded-[10px] bg-[#0E1011] ring-1 ring-inset ring-white/10">
        {TABS.map(([id, name]) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            onClick={() => showTab(id)}
            className={`min-h-12 flex-1 rounded-[10px] text-[15px] font-bold ${tab === id ? "bg-[#7DFF62]/[0.14] text-[#7DFF62] ring-2 ring-inset ring-[#7DFF62]" : "text-[#C9C4B8]"}`}
          >
            {name}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="panel-standings" aria-labelledby="tab-standings" hidden={tab !== "standings"}>
        {jobsLeft && (
          <AfterGameChecklist
            hasChipDiscrepancy={!!game.chipDiscrepancyPence}
            unpaidCount={unpaidRows.length}
            allPayoutsSettled={allPayoutsSettled}
            posterShared={posterShared}
            onTogglePosterShared={() => setPosterShared((v) => !v)}
            onViewResults={() => document.getElementById("chips-note")?.scrollIntoView({ behavior: "smooth", block: "center" })}
            onChaseUnpaid={() => {
              showTab("payments");
              void copyWhatsAppReminder();
            }}
            onViewPayouts={() => showTab("payments")}
          />
        )}
        <Results {...props} />
        {!noLines && (
          <button type="button" onClick={() => showTab("payments")} className={`flex min-h-14 w-full items-center gap-2.5 border-b border-white/[0.08] text-left text-[17px] font-bold ${open.length ? "text-[#FFB45C]" : "text-[#7DFF62]"}`}>
            <span className="flex-1">
              {toCome.length ? `${people(toCome.length)} still to pay in` : toGo.length ? `${people(toGo.length)} still to be paid` : "Everyone has been paid"}
            </span>
            {open.length > 0 && formatMoneyPence(total(toCome.length ? toCome : toGo))}
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        )}
        <TheNight {...props} />
      </div>

      <div role="tabpanel" id="panel-payments" aria-labelledby="tab-payments" hidden={tab !== "payments"}>
        <div className="pb-1 pt-6 text-center">
          <p className={`font-bold leading-none ${open.length ? "text-[41px]" : "text-[32px] text-[#7DFF62]"}`}>{open.length ? formatMoneyPence(total(toCome) + total(toGo)) : noLines ? "Nothing to pay" : "All settled"}</p>
          {open.length > 0 && <p className="mt-1 text-[17px] font-semibold">still to be paid</p>}
          <p className={`mt-2 ${QUIET}`}>
            {noLines
              ? "No payments needed for this night."
              : open.length
                ? [toCome.length ? `${formatMoneyPence(total(toCome))} to come in` : "", toGo.length ? `${formatMoneyPence(total(toGo))} to go out` : ""].filter(Boolean).join(", ")
                : "Nobody owes anybody anything."}
          </p>
          {isDeleted && !noLines && <p className={`mt-1 ${QUIET}`}>Night deleted, so no payments.</p>}
          {settlements.length > 0 && open.length > 0 && <p className={`mt-1 ${QUIET}`}>Losers pay {host}, then {host} pays the winners.</p>}
        </div>

        {!signedIn && settlements.length > 0 && <Row icon="me" title="Log in to see your own" detail="It goes straight to what you owe or won" end="Log in" href={gamePaymentsLoginHref(game.id)} />}

        {settlements.length > 0 && (
          <section className="mt-5">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <h2 className={H2}>Paying in</h2>
              <span className={QUIET}>{paidOf(settlements.map((s) => s.from))}</span>
            </div>
            <ul>{settlements.map((s) => line(s, s.from))}</ul>
          </section>
        )}
        {payouts.length > 0 && (
          <section className="mt-5">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <h2 className={H2}>{host} pays the winners</h2>
              <span className={QUIET}>{paidOf(payouts.map((p) => p.to))}</span>
            </div>
            <ul>{payouts.map((p) => line(p, p.to))}</ul>
            {userIsAdmin && <Row icon="money" title="Pay the winners" detail="Monzo or PayPal, with the amount filled in" href={`/admin/payouts?game=${encodeURIComponent(game.id)}`} />}
          </section>
        )}
        {userIsAdmin && (
          <div className="mt-4 grid gap-2.5">
            {!isDeleted && unpaidRows.length > 0 && (
              <button type="button" onClick={copyWhatsAppReminder} className="inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full border-2 border-[#7DFF62] text-[17px] font-bold text-[#7DFF62]">
                <MessageCircle size={20} aria-hidden="true" />
                Copy WhatsApp reminder
              </button>
            )}
            <ShareGamePosterButton share={posterShare.share} busy={posterShare.busy} />
          </div>
        )}
        {userIsAdmin && !isDeleted && (
          <PayEachOther
            host={host}
            night={formatGameDate(game.date)}
            owing={settlements.filter((o) => !isSettled(o.from)).map((o) => ({ name: o.from, pence: o.pence }))}
            owed={payouts.filter((o) => !isSettled(o.to)).map((o) => ({ name: o.to, pence: o.pence }))}
            avatarMap={avatarMap}
          />
        )}
      </div>

      <div role="tabpanel" id="panel-story" aria-labelledby="tab-story" hidden={tab !== "story"}>
        <div className="peer">
          <StoryOfTheNightCard story={props.story} avatarMap={avatarMap} />
          {props.stackTimeline && <StackTimelineChart timeline={props.stackTimeline} me={viewerKeys} avatarMap={avatarMap} />}
          {nightHand && <HandOfTheNight hand={nightHand} avatarUrl={avatarMap[nightHand.player]} />}
          <GameReactions gameId={game.id} initialReactions={props.reactions} />
          {props.badges}
          {signedIn && !isDeleted && <NightPhotos gameId={game.id} />}
          <SideBets gameId={game.id} mode="history" initialBets={props.sideBets} playerNames={game.players.filter((p) => !p.guest).map((p) => p.name)} avatarMap={avatarMap} />
          <GameLog rows={props.eventLog} />
          {props.notes}
        </div>
        <p className={`hidden py-8 text-center peer-empty:block ${QUIET}`}>Nothing else was kept from this night.</p>
      </div>

      {props.next}
    </div>
  );
}

/** Everyone in order, with what they put in and took out. */
function Results({ game, ranked, avatarMap }: NightProps) {
  const pence = (net: number) => Math.round(net * 100);
  const winners = ranked.filter((p) => pence(p.net) > 0 && pence(p.net) === pence(ranked[0].net));
  const share = winnerShare(ranked[0]?.cashOut, game.totalPot);
  const how = sessionStory(ranked[0], ranked[1], share);
  return (
    <section aria-label="Results">
      <div className="pb-1.5 pt-5">
        <h2 className="text-[22px] font-bold leading-tight text-balance">
          {winners.length === 0 ? "Everyone broke even" : wonWords(winners.map((w) => w.name))}
          {winners.length > 0 && (
            <span className="whitespace-nowrap text-[#7DFF62]">
              {" "}
              {formatMoney(winners[0].net, { signed: true })}
              {winners.length > 1 && <span className="text-[15px] text-[#C9C4B8]"> each</span>}
            </span>
          )}
        </h2>
        {winners.length === 1 && (
          <p className={QUIET}>
            {how && `${how}. `}They cashed out {Math.round(share * 100)}% of the pot.
          </p>
        )}
      </div>
      <ol>
        {ranked.map((p) => {
          const inside = (
            <>
              <span className="w-5 shrink-0 text-[15px] font-semibold text-[#C9C4B8]">{1 + ranked.filter((o) => pence(o.net) > pence(p.net)).length}</span>
              <PlayerAvatar name={p.name} avatarUrl={avatarMap[p.name]} size={44} festiveHat="none" className="rounded-full" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[17px] font-bold leading-tight">{p.name}</span>
                <span className="block text-[14.5px] font-medium leading-snug text-[#C9C4B8]">
                  {p.guest && "Guest. "}
                  {formatMoney(p.buyIn, { short: true })} in, {formatMoney(p.cashOut, { short: true })} out
                </span>
              </span>
              <b className={`shrink-0 text-[19px] font-bold max-[359px]:text-[17px] ${pence(p.net) > 0 ? "text-[#7DFF62]" : pence(p.net) < 0 ? "text-[#FF6F61]" : "text-white"}`}>{formatCurrency(p.net, true)}</b>
            </>
          );
          const look = "flex min-h-[66px] items-center gap-3 max-[359px]:gap-2 border-b border-white/[0.08] py-2";
          return (
            <li key={p.name}>
              {p.guest ? (
                <div className={look}>{inside}</div>
              ) : (
                <Link href={`/profile/${profileSlug(p.name)}`} className={`${look} transition-colors hover:bg-white/[0.03]`}>
                  {inside}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The night's figures, the food, and anything worth knowing about the sums. */
function TheNight({ game, ranked, avatarMap, totalBuyIn, totalFood, foodPayer }: NightProps) {
  const guests = ranked.filter((p) => p.guest);
  const over = game.chipDiscrepancyPence ?? 0;
  const facts = [
    ["Pot", formatMoney(game.totalPot, { short: true })],
    ["Buy-ins", formatMoney(totalBuyIn, { short: true })],
    ["Players", guests.length ? `${ranked.length} (${guests.length} ${guests.length === 1 ? "guest" : "guests"})` : String(ranked.length)],
    ["Lasted", game.duration],
    ["Blinds", game.blinds],
    ["Food", formatMoney(totalFood, { short: true })],
  ].filter(([, value]) => value);
  return (
    <>
      {over !== 0 && (
        <p id="chips-note" className={`flex items-start gap-3 border-b border-white/[0.08] py-3 ${QUIET}`}>
          <Brass name="scales" size={24} />
          <span>
            {over > 0 ? "Chips counted up " : "Chips were "}
            <b className="font-bold text-white">{formatMoneyPence(Math.abs(over))}</b>
            {over > 0 ? " over the buy-ins" : " short of the buy-ins"}, so the difference was shared out between the cash-outs.
          </span>
        </p>
      )}
      {guests.length > 0 && (
        <p className={`flex items-start gap-3 border-b border-white/[0.08] py-3 ${QUIET}`}>
          <Brass name="guest" size={24} />
          <span>
            <b className="font-bold text-white">{guests.length === 1 ? "One-night guest." : "One-night guests."}</b> In these results, but not in leaderboards, lifetime stats or Payments. Settle up in person:{" "}
            {guests.map((g) => `${g.name} ${formatCurrency(g.net, true)} (${guestSettleLine(g)})`).join(", ")}.
          </span>
        </p>
      )}
      <h2 className={`mt-6 ${H2}`}>The night</h2>
      <dl className="mt-1 grid grid-cols-2 gap-x-5 max-[359px]:grid-cols-1">
        {facts.map(([name, value]) => (
          <div key={name} className="flex min-h-12 items-center justify-between gap-2 border-b border-white/[0.08]">
            <dt className={QUIET}>{name}</dt>
            <dd className="text-right text-[17px] font-bold leading-tight">{value}</dd>
          </div>
        ))}
      </dl>
      {totalFood > 0 && (
        <section>
          <h2 className={`mt-6 flex items-baseline justify-between ${H2}`}>
            Food <span className="text-[#C9C4B8]">{formatCurrency(totalFood)}</span>
          </h2>
          <ul className="mt-1">
            {ranked.filter((p) => p.food > 0).map((p) => (
              <li key={p.name} className="flex min-h-[54px] items-center gap-3 border-b border-white/[0.08] py-1.5">
                <PlayerAvatar name={p.name} avatarUrl={avatarMap[p.name]} size={36} festiveHat="none" className="rounded-full" />
                <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{p.name}</span>
                <b className="text-[16px] font-bold">{formatCurrency(p.food)}</b>
              </li>
            ))}
          </ul>
          <p className={`mt-2.5 ${QUIET}`}>{foodPayer} paid the bill, so everybody else&apos;s food is added in Payments{guests.length > 0 && ", and a guest's is in what they settle in person"}. It isn&apos;t counted in the results.</p>
        </section>
      )}
    </>
  );
}
