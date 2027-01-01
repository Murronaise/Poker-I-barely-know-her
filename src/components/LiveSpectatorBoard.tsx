"use client";

// A player's own phone during a game: the table from their own chair, what they
// can ask for, and what's happened so far. It only reads. The data comes from
// useLiveGameFeed (Supabase `live_games` + Realtime); nothing here writes.

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "@/lib/groups/nav";
import { AnimatePresence } from "framer-motion";
import { Brass } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { SpectatorSeating } from "@/components/host-tools/SeatDraw";
import BlindAlertSwitch from "@/components/BlindAlertSwitch";
import SoundControl from "@/components/SoundControl";
import ChipRequestSheet from "@/components/ChipRequestSheet";
import { RowEnd, RowWords } from "@/components/vault/Row";
import SeatTable, { DealerButton, seatWords } from "@/components/vault/SeatTable";
import { clock, roundFrom, Section } from "@/components/vault/watch";
import ActionBar from "@/app/games/[id]/_live/ActionBar";
import { rebuyPresetsFor } from "@/app/games/[id]/_live/types";
import { rebuyAskFor } from "@/lib/chip-requests";
import { useMyIdentity } from "@/lib/my-identity";
import Picture from "@/components/Picture";
import SideBets from "@/components/SideBets";
import dynamic from "next/dynamic";
import HandHelperSheet, { RulesSheet } from "@/app/games/[id]/_live/HandHelperSheet";
import { createHandHelperDraft, type HandHelperState } from "@/app/games/[id]/_live/handHelper";
import { DEFAULT_CHIP_SET } from "@/lib/chip-count";
import { newestFirst } from "@/lib/live-game-store";
import { formatMoney } from "@/lib/money";
import { playSound, preloadSounds, type SoundCue } from "@/lib/sound-pack";
import { say, spokenLevel } from "@/lib/blind-voice";
import {
  spectatorTimeLeft,
  summarizeSnapshot,
  amountWords,
  useLiveGameFeed,
  type SpectatorPlayer,
} from "@/lib/live-spectator";
import { isOnBreak, nextLevelText } from "@/lib/blind-schedule";
import { wonWords } from "@/lib/winner-words";
import { useNightResult } from "@/lib/use-night-result";
import { useServerSyncedNow } from "@/lib/use-server-synced-now";
import { useWearLook } from "@/lib/use-festive";
import { clockTime } from "@/lib/format";

// Only fetched on a tournament night.
const TournamentWatch = dynamic(() => import("./TournamentWatch"));

function duration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 60_000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function ago(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  return `${Math.floor(m / 60)}h ${m % 60}m ago`;
}

const PILL =
  "inline-flex min-h-12 items-center justify-center rounded-full px-7 text-[17px] font-bold text-[#7DFF62] shadow-[inset_0_0_0_2px_#7dff62,0_0_14px_#39ff1455] transition-colors active:bg-[#7DFF62]/15";

/** One thing to say, in the middle of the page. */
function Notice({ icon, title, body, href, cta }: { icon: string; title: string; body: string; href?: string; cta?: string }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center px-6 pt-20 text-center text-white">
      <Brass name={icon} size={76} />
      <h1 className="mt-5 text-[25px] font-bold leading-tight">{title}</h1>
      <p className="mt-2 text-[16px] leading-snug text-[#C9C4B8]">{body}</p>
      {href && cta && (
        <Link href={href} className={`${PILL} mt-7`}>
          {cta}
        </Link>
      )}
    </div>
  );
}

/** How your own night's going, in a couple of lines. */
function standing(p: SpectatorPlayer, forPoints: boolean): { headline: string; detail: string } {
  if (forPoints) {
    const stacks = `${p.rebuys + 1} ${p.rebuys === 0 ? "stack" : "stacks"}`;
    return p.status === "in" ? { headline: "You're still in", detail: stacks } : { headline: "You're out", detail: stacks };
  }
  const paid = formatMoney(p.buyIn, { short: true });
  const rebuys = p.rebuys === 0 ? "No rebuys" : p.rebuys === 1 ? "1 rebuy" : `${p.rebuys} rebuys`;
  if (p.status === "in") return { headline: `In for ${paid}`, detail: rebuys };
  if (p.status === "busted") return { headline: "You're bust", detail: `In for ${paid}, ${rebuys.toLowerCase()}` };
  return {
    headline: `You finished ${formatMoney((p.cashOut ?? 0) - p.buyIn, { signed: true })}`,
    detail: `${paid} in, ${formatMoney(p.cashOut ?? 0)} out`,
  };
}

// Spectator sound cues for what the host just did. The seat draw plays its
// own soundtrack (SpectatorSeating), and "start" is history by the time
// anyone is watching.
const EVENT_CUES: Partial<Record<string, SoundCue>> = {
  bust: "bust",
  rebuy: "rebuy",
  buyin: "buyin",
  join: "join",
  level: "level",
  undo: "undo",
  exchange: "rebuy",
  hand: "balanced",
};

/**
 * Play a cue for each event that arrives while watching (never for the
 * backlog that's there when the page opens). Uses the same per-device sound
 * setting as everywhere else; phones stay silent until tapped once anyway.
 */
function useSpectatorSounds(events: { id: number; type: string; label: string }[] | undefined) {
  const lastSeen = useRef<number | null>(null);
  useEffect(() => {
    preloadSounds(["bust", "rebuy", "buyin", "join", "level", "undo", "drumroll", "seat", "dealer", "balanced"]);
  }, []);
  useEffect(() => {
    if (!events) return;
    const maxId = events.reduce((m, e) => Math.max(m, e.id), 0);
    if (lastSeen.current === null) {
      lastSeen.current = maxId;
      return;
    }
    const fresh = newestFirst(events.filter((e) => e.id > (lastSeen.current ?? 0))).slice(0, 3).reverse();
    fresh.forEach((e, i) => {
      const cue = EVENT_CUES[e.type];
      if (cue) playSound(cue, { delay: i * 0.25 });
    });
    const level = fresh.findLast((e) => e.type === "level");
    if (level) say(spokenLevel(level.label));
    lastSeen.current = Math.max(lastSeen.current, maxId);
  }, [events]);
}

export default function LiveSpectatorBoard({ gameId }: { gameId: string }) {
  const feed = useLiveGameFeed(gameId);
  const result = useNightResult(gameId, feed.status === "ended");
  const now = useServerSyncedNow();
  const [showChipRequest, setShowChipRequest] = useState(false);
  const [showRebuy, setShowRebuy] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const me = useMyIdentity();
  // Your own cards: held here only, so closing the helper mid-hand doesn't lose
  // them. They never leave this phone, so never save or send them.
  const [showHandHelper, setShowHandHelper] = useState(false);
  const [handHelperDraft, setHandHelperDraft] = useState<HandHelperState>(createHandHelperDraft);

  const snapshot = feed.status === "live" ? feed.row.state : null;
  const summary = useMemo(() => (snapshot ? summarizeSnapshot(snapshot) : null), [snapshot]);
  useSpectatorSounds(snapshot?.events);
  // The felt and card backs the host picked.
  useWearLook(snapshot ? snapshot.look : null);

  if (feed.status === "loading") {
    return <p className="flex-1 px-6 pt-32 text-center text-[17px] font-semibold text-[#C9C4B8] motion-safe:animate-pulse">Finding the table…</p>;
  }
  if (feed.status === "signed-out") {
    return (
      <Notice
        icon="lock"
        title="Log in to watch"
        body="Live games are only visible to players who are logged in."
        href={`/login?next=${encodeURIComponent(`/games/${gameId}/watch`)}`}
        cta="Log in"
      />
    );
  }
  if (feed.status === "ended") {
    return result ? (
      <div className="rise-in mx-auto flex w-full max-w-md flex-1 flex-col items-center px-5 pt-10 text-center text-white">
        <Picture name="cup" eager className="h-48 w-48 object-contain" />
        <h1 className="mt-5 text-balance text-[29px] font-bold leading-tight">{wonWords(result.winners)}</h1>
        <p className="mt-2 text-[42px] font-bold leading-none tabular-nums text-[#7DFF62]">{result.won}</p>
        <Link href={result.href} className={`${PILL} mt-7`}>
          See everyone&apos;s results
        </Link>
      </div>
    ) : (
      <Notice
        icon="end"
        title="Game over"
        body="The host has ended this game. The final results are in."
        href={`/games/history/${gameId}`}
        cta="See results"
      />
    );
  }
  if (feed.status === "missing") {
    return (
      <Notice
        icon="tonight"
        title="No live game"
        body="This game isn't running right now. It may not have started yet, or the host discarded it."
        href="/"
        cta="Home"
      />
    );
  }
  if (feed.status === "error" || !snapshot || !summary) {
    return (
      <Notice
        icon="tonight"
        title="Can't reach the table"
        body="Couldn't load the live game. It'll keep trying; check your connection."
      />
    );
  }

  if (snapshot.tournament) {
    return <TournamentWatch gameId={gameId} snapshot={snapshot} cup={snapshot.tournament} now={now} myName={me?.playerName ?? null} />;
  }

  const forPoints = !!snapshot.points;
  const money = amountWords(snapshot);
  const { seconds, running } = spectatorTimeLeft(snapshot, now);
  const { smallBlind, bigBlind, blindLevel } = snapshot.blinds;
  // Blind schedule, when the host set one (older snapshots have none).
  const onBreak = isOnBreak(snapshot.schedule);
  const tone = seconds === 0 ? "out" : onBreak ? "break" : seconds < 60 ? "low" : "ok";
  const events = newestFirst(snapshot.events).slice(0, 30);
  // Only for someone who's playing tonight and hasn't cashed out.
  const canRebuy =
    !forPoints && !!me?.playerName && ["playing", "bust"].includes(rebuyAskFor(snapshot.players, me.playerName).state);

  const myName = me?.playerName?.trim().toLowerCase();
  const mine = (myName && summary.players.find((p) => p.name.trim().toLowerCase() === myName)) || null;
  /** Still finding out who's looking. Holds the space so nothing jumps. */
  const finding = me === undefined;
  const words = mine && standing(mine, forPoints);
  const dealer = snapshot.seating?.seats[snapshot.seating.dealerSeat];
  const inOrder = snapshot.players.flatMap((p) => summary.players.find((q) => q.name === p.name) ?? []);
  const others = roundFrom(inOrder, snapshot.seating?.seats, mine?.name).map((p) => ({
    name: p.name,
    avatarUrl: p.avatarUrl,
    out: p.status !== "in",
    dealer: p.name === dealer,
    tag: p.status === "busted" ? "Bust" : p.status === "cashed-out" ? `Out ${money(p.cashOut ?? 0)}` : undefined,
  }));
  const rebuyCount = (n: number) =>
    forPoints ? (n === 0 ? "One stack" : `${n + 1} stacks`) : n === 0 ? "No rebuys" : n === 1 ? "1 rebuy" : `${n} rebuys`;

  return (
    <main className="mx-auto w-full max-w-[460px] flex-1 pb-10 text-white lg:grid lg:max-w-5xl lg:grid-cols-[460px_minmax(0,1fr)] lg:gap-10 lg:px-6">
      <div className={`lg:sticky lg:top-16 lg:self-start ${forPoints ? "[--seat-rest:264px]" : "[--seat-rest:326px]"}`}>
        <div className="relative z-10 flex items-center gap-2 pl-4 pr-2 pt-2">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[23px] font-bold leading-tight">{mine ? "Your seat" : "Tonight's table"}</h1>
            <p
              role="status"
              title={feed.realtime ? "Changes appear as the host makes them" : "This page checks every few seconds"}
              className="truncate text-[14px] text-[#C9C4B8]"
            >
              {snapshot.meta?.venue ? `${snapshot.meta.venue}, updated` : "Updated"} {ago(now - feed.row.updatedAtMs)}
            </p>
          </div>
          <SoundControl side="bottom" className="flex h-11 w-11 items-center justify-center" />
        </div>

        <SeatTable
          others={others}
          seated={!!mine || finding}
          tone={tone}
          leftPct={(seconds / (snapshot.timer.maxTime || 1)) * 100}
          mine={
            words ? (
              <>
                <b className={seatWords.big}>{words.headline}</b>
                <span className={seatWords.note}>{words.detail}</span>
                {mine?.name === dealer && (
                  <span className={seatWords.dealing}>
                    <DealerButton /> You deal first
                  </span>
                )}
              </>
            ) : (
              !finding && <b className={seatWords.big}>You&apos;re watching</b>
            )
          }
        >
          <span className={seatWords.note}>
            {onBreak ? "Break" : `Level ${blindLevel}`}
            {!running && ", paused"}
          </span>
          <span role="timer" className={seatWords.time}>
            {clock(seconds)}
          </span>
          <b className={seatWords.blinds}>
            {money(smallBlind)} / {money(bigBlind)}
          </b>
          <span className={seatWords.note}>Next: {nextLevelText(snapshot.schedule, smallBlind, bigBlind, money)}</span>
          <b className={seatWords.pot}>
            {forPoints ? "Chips" : "Pot"} {money(summary.pot)}
          </b>
          <span className={seatWords.note}>
            {summary.inCount} of {summary.players.length} still in
          </span>
        </SeatTable>

        {(canRebuy || (finding && !forPoints)) && (
          <div className="flex min-h-[60px] justify-center pb-1 pt-1">
            {canRebuy && (
              <button type="button" onClick={() => setShowRebuy(true)} className={PILL}>
                {mine?.status === "busted" ? "Buy back in" : "Ask for a rebuy"}
              </button>
            )}
          </div>
        )}
        <ActionBar
          actions={[
            ...((mine || finding) && !forPoints
              ? [{ id: "count", icon: "count", label: "Count my chips", onClick: () => setShowChipRequest(true), opens: true }]
              : []),
            { id: "helper", icon: "hand", label: "Hand helper", onClick: () => setShowHandHelper(true), opens: true },
            { id: "rules", icon: "rules", label: "Omaha rules", onClick: () => setShowRules(true), opens: true },
          ]}
        />
      </div>

      <div className="grid gap-7 px-4 pt-5 lg:px-0 lg:pt-4">
        <Section title="Who's playing" more={`${summary.inCount} of ${summary.players.length} still in`}>
          <ul>
            {summary.players.map((p) => (
              <li key={p.name} className="flex min-h-[62px] items-center gap-3 border-b border-white/[0.08] py-2">
                <PlayerAvatar name={p.name} avatarUrl={p.avatarUrl} size={42} festiveHat="none" className={p.status === "in" ? "" : "opacity-50"} />
                <RowWords title={p.name} detail={`${money(p.buyIn)} in, ${rebuyCount(p.rebuys).toLowerCase()}`} />
                <RowEnd tone={p.status === "in" ? "go" : p.status === "busted" ? "owe" : "plain"}>
                  {p.status === "in" ? "In" : p.status === "busted" ? "Bust" : `Out ${money(p.cashOut ?? 0)}`}
                </RowEnd>
              </li>
            ))}
          </ul>
          <p className="pt-2.5 text-[15px] leading-snug text-[#C9C4B8]">
            {forPoints
              ? `${summary.rebuys} extra stack${summary.rebuys === 1 ? "" : "s"}`
              : `${summary.rebuys} rebuy${summary.rebuys === 1 ? "" : "s"}`}{" "}
            and {summary.busts} bust{summary.busts === 1 ? "" : "s"} so far.{" "}
            {summary.startedAtMs
              ? `Started ${clockTime(summary.startedAtMs)}, ${duration(now - summary.startedAtMs)} in.`
              : "Just started."}
          </p>
        </Section>

        <div className="empty:hidden">
          <BlindAlertSwitch gameId={gameId} />
        </div>

        <Section title="What's happened" more={String(snapshot.events.length)}>
          <div role="log" aria-live="polite" aria-label="Game events" className="max-h-[330px] overflow-auto overscroll-contain">
            {events.map((ev, i) => (
              <p key={ev.id} className="flex min-h-11 items-center gap-3 border-b border-white/[0.08] py-2 text-[15.5px] leading-snug">
                <span className={`min-w-0 flex-1 ${i === 0 ? "font-bold" : "text-[#E4DECF]"}`}>{ev.label}</span>
                {i === 0 && <span className="shrink-0 text-[14px] font-semibold text-[#7DFF62]">Just in</span>}
                <span className="shrink-0 text-[14px] tabular-nums text-[#C9C4B8]">{clockTime(Date.parse(ev.ts))}</span>
              </p>
            ))}
          </div>
        </Section>

        {snapshot.seating && <SpectatorSeating draw={snapshot.seating} players={snapshot.players} />}

        <SideBets gameId={gameId} mode="live" />
      </div>

      {showChipRequest && (
        <ChipRequestSheet
          gameId={gameId}
          chipSet={snapshot.chips?.set ?? DEFAULT_CHIP_SET}
          onClose={() => setShowChipRequest(false)}
        />
      )}
      {showRebuy && (
        <ChipRequestSheet
          gameId={gameId}
          chipSet={snapshot.chips?.set ?? DEFAULT_CHIP_SET}
          rebuyAmounts={rebuyPresetsFor(snapshot.meta?.defaultBuyIn ?? 0)}
          onClose={() => setShowRebuy(false)}
        />
      )}

      <AnimatePresence>
        {showHandHelper && (
          <HandHelperSheet
            draft={handHelperDraft}
            onDraftChange={setHandHelperDraft}
            playersIn={summary.inCount}
            onClose={() => setShowHandHelper(false)}
          />
        )}
        {showRules && <RulesSheet key="rules" variant="omaha" onClose={() => setShowRules(false)} />}
      </AnimatePresence>
    </main>
  );
}
