"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Brass, X } from "@/components/icons";
import PlayerAvatar from "@/components/PlayerAvatar";
import { seatsRound } from "@/components/vault/seats";
import { DealerButton } from "@/components/vault/SeatTable";
import { dealerOrder, type SeatDraw } from "@/lib/seat-draw";
import { playSound } from "@/lib/sound-pack";
import { DO_IT } from "@/app/games/[id]/_live/ToolSheet";

// Seat draw UI shared by the host's live page and the spectator view:
//  - <SeatDrawReveal>: full-screen animated reveal, sized for the TV.
//  - <SeatingCard>: compact "who sits where" card.
// The draw itself is src/lib/seat-draw.ts; the result lives in the live-game
// snapshot (`seating`).

type AvatarLookup = { name: string; avatar_url?: string }[];

const avatarOf = (players: AvatarLookup, name: string) =>
  players.find((p) => p.name === name)?.avatar_url;

/** Seconds between seats landing in the reveal. */
const STEP = 0.45;

export function SeatDrawReveal({
  draw,
  players,
  onClose,
  onRedraw,
  animate = true,
}: {
  draw: SeatDraw;
  players: AvatarLookup;
  onClose: () => void;
  /** Host only: draw again. Omitted on the spectator view. */
  onRedraw?: () => void;
  /** Play the seat-by-seat reveal (false shows the result straight away). */
  animate?: boolean;
}) {
  const reduceMotion = useReducedMotion();
  const play = animate && !reduceMotion;
  const n = draw.seats.length;
  const places = seatsRound(n);
  const dealerDelay = play ? n * STEP + 0.3 : 0;
  const orderDelay = play ? dealerDelay + 0.6 : 0;
  const order = dealerOrder(draw);
  const dealer = draw.seats[draw.dealerSeat];

  // Sound track for the reveal (host TV and spectators alike): a dice
  // rattle under the shuffle, a card laid down as each seat lands, then the
  // dealer chip. Scheduled up front on the audio clock so it stays in step
  // with the animation delays above.
  useEffect(() => {
    if (!play) return;
    playSound("drumroll", { gain: 0.6 });
    for (let i = 0; i < n; i++) playSound("seat", { delay: i * STEP + 0.12 });
    playSound("dealer", { delay: dealerDelay + 0.05 });
    // One reveal per draw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draw.drawnAt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Portalled to <body> so an animated (transformed) ancestor, like the
  // spectator board's fade-in wrappers, can't trap the fixed overlay.
  return createPortal(
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="seat-draw-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[110] overflow-y-auto bg-[#070909] text-white"
      onClick={onClose}
    >
      <div
        className="mx-auto flex min-h-full w-full max-w-[min(56rem,92svh)] flex-col items-center px-4 pb-8 pt-3 max-md:max-w-[460px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex w-full items-start justify-between gap-4">
          <div>
            <h2 id="seat-draw-title" className="text-[28px] font-bold leading-tight md:text-[44px]">
              Take your seats
            </h2>
            <p className="text-[15.5px] text-[#C9C4B8] md:text-[22px]">Seat 1&apos;s at the front, then clockwise.</p>
          </div>
          <button
            onClick={onClose}
            className="-mr-2 inline-flex h-12 w-12 shrink-0 items-center justify-center text-[#C9C4B8] transition-colors hover:text-white"
            aria-label="Close"
          >
            <X size={26} />
          </button>
        </div>

        {/* Everything on the table is a share of it (cqw), so it's the same picture on a phone and a telly. */}
        <div className="w-full [container-type:inline-size]">
          <ol className="relative mt-3 h-[94cqw] w-full">
            {/* eslint-disable-next-line @next/next/no-img-element -- the table itself, at its own size */}
            <img
              src="/vault/seats.webp"
              alt=""
              className="absolute inset-x-0 top-[2cqw] w-full max-w-none [mask-image:linear-gradient(#0000,#000_11%,#000_86%,#0000_97%)]"
            />
            <motion.li
              initial={play ? { opacity: 0, y: 10 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: dealerDelay, duration: 0.5 }}
              className="absolute inset-x-[24%] top-[40cqw] list-none text-center [text-shadow:0_2px_8px_#000b]"
            >
              <p className="truncate text-[7cqw] font-bold leading-tight">{dealer}</p>
              <p className="text-[4.1cqw] leading-tight text-[#E8C98F]">deals first</p>
            </motion.li>
            {draw.seats.map((name, i) => {
              const isDealer = i === draw.dealerSeat;
              return (
                <motion.li
                  key={`${draw.drawnAt}-${name}`}
                  className="absolute -ml-[11cqw] -mt-[6.5cqw] flex w-[22cqw] flex-col items-center"
                  style={{ left: `${places[i].x / 3.9}cqw`, top: `${places[i].y / 3.9 + 2}cqw` }}
                  initial={play ? { opacity: 0, scale: 0.3, rotateY: 180 } : false}
                  animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                  transition={{ delay: play ? i * STEP : 0, type: "spring", stiffness: 220, damping: 18 }}
                >
                  <span className="relative block h-[13cqw] w-[13cqw] rounded-full shadow-[0_0_0_2px_#b98a45,0_4px_12px_#000] [&>*:first-child]:h-full! [&>*:first-child]:w-full!">
                    <PlayerAvatar name={name} avatarUrl={avatarOf(players, name)} size={104} festiveHat="none" />
                    <span className="absolute -bottom-[1cqw] -left-[2cqw] grid h-[5.8cqw] w-[5.8cqw] place-items-center rounded-full bg-[#070909] text-[3.7cqw] font-bold tabular-nums text-[#7DFF62] shadow-[0_0_0_1.5px_#7dff62]">
                      {i + 1}
                    </span>
                    {isDealer && (
                      <motion.span
                        className="absolute -bottom-[1cqw] -right-[2cqw]"
                        initial={play ? { opacity: 0, scale: 3, y: -80 } : false}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        transition={{ delay: dealerDelay, type: "spring", stiffness: 260, damping: 16 }}
                      >
                        <DealerButton size={24} />
                      </motion.span>
                    )}
                  </span>
                  <b className="mt-[0.8cqw] max-w-full truncate text-[max(14px,3.9cqw)] leading-tight [text-shadow:0_1px_4px_#000,0_0_3px_#000,0_0_8px_#000]">
                    {name}
                  </b>
                </motion.li>
              );
            })}
          </ol>
        </div>

        {/* Dealing order */}
        <motion.div
          initial={play ? { opacity: 0, y: 16 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: orderDelay, duration: 0.4 }}
          className="mt-2 w-full"
        >
          <h3 className="pb-1 text-[19px] font-bold md:text-[24px]">Who deals when</h3>
          <ol className="flex flex-wrap gap-x-4 gap-y-1.5 text-[16px] md:text-[21px]">
            {order.map((name, i) => (
              <li key={name} className={i === 0 ? "font-bold" : ""}>
                <span className="mr-1.5 tabular-nums text-[#E8C98F]">{i + 1}</span>
                {name}
              </li>
            ))}
          </ol>
        </motion.div>

        {onRedraw && (
          <motion.div
            initial={play ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={{ delay: orderDelay }}
            className="mt-auto flex w-full max-w-[460px] items-center gap-3 pt-6"
          >
            <button onClick={onRedraw} className="inline-flex min-h-[54px] items-center gap-2 px-2 text-[17px] font-semibold">
              <Brass name="shuffle" size={28} /> Draw again
            </button>
            <button onClick={onClose} className={`${DO_IT} flex-1`}>
              Done
            </button>
          </motion.div>
        )}
      </div>
    </motion.div>,
    document.body,
  );
}

/** Compact seating list, for the spectator board. */
export function SeatingCard({ draw, players }: { draw: SeatDraw; players: AvatarLookup }) {
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3 pb-1">
        <h2 className="text-[19px] font-bold">Seats</h2>
        <span className="text-[15px] text-[#C9C4B8]">First deal: {draw.seats[draw.dealerSeat]}</span>
      </div>
      <ol className="grid grid-cols-2 gap-x-4">
        {draw.seats.map((name, i) => (
          <li key={name} className="flex min-h-12 min-w-0 items-center gap-2.5 border-b border-white/[0.08]">
            <span className="w-5 shrink-0 text-[15px] tabular-nums text-[#E8C98F]">{i + 1}</span>
            <PlayerAvatar name={name} avatarUrl={avatarOf(players, name)} size={30} festiveHat="none" className="shrink-0" />
            <span className="min-w-0 truncate text-[15.5px] font-semibold">{name}</span>
            {i === draw.dealerSeat && <DealerButton size={20} />}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Replay a new draw on the spectator view if it happened this recently. */
const SPECTATOR_REPLAY_MS = 30_000;

/**
 * Spectator side: shows the seating card, and plays the reveal whenever the
 * host makes a new draw (or one happened just before the page opened).
 */
export function SpectatorSeating({
  draw,
  players,
}: {
  draw: SeatDraw | undefined;
  players: AvatarLookup;
}) {
  // drawnAt of the draw already shown (or deliberately skipped).
  const [seenAt, setSeenAt] = useState<number | null>(() =>
    draw && Date.now() - draw.drawnAt > SPECTATOR_REPLAY_MS ? draw.drawnAt : null,
  );
  const revealing = !!draw && draw.drawnAt !== seenAt;

  // Close on its own after the animation has had time to play.
  useEffect(() => {
    if (!revealing || !draw) return;
    const t = setTimeout(
      () => setSeenAt(draw.drawnAt),
      (draw.seats.length * STEP + 8) * 1000,
    );
    return () => clearTimeout(t);
  }, [revealing, draw]);

  if (!draw) return null;
  return (
    <>
      <SeatingCard draw={draw} players={players} />
      <AnimatePresence>
        {revealing && (
          <SeatDrawReveal
            key={draw.drawnAt}
            draw={draw}
            players={players}
            onClose={() => setSeenAt(draw.drawnAt)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
