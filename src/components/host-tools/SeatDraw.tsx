"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Armchair, Shuffle, X } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { dealerOrder, type SeatDraw } from "@/lib/seat-draw";
import { playSound } from "@/lib/sound-pack";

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

/**
 * Seat `i` of `n` round an oval table, clockwise from the top centre, as
 * percentages of the table box.
 */
function seatPosition(i: number, n: number): { left: string; top: string } {
  const angle = (i / n) * Math.PI * 2;
  return {
    left: `${50 + 43 * Math.sin(angle)}%`,
    top: `${50 - 40 * Math.cos(angle)}%`,
  };
}

function DealerButton({ size = 36 }: { size?: number }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded-full bg-white text-black font-black border-[3px] border-black/70 shadow-[0_0_24px_rgba(255,255,255,0.6)]"
      style={{ width: size, height: size, fontSize: size * 0.5 }}
      aria-label="Dealer"
    >
      D
    </span>
  );
}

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
      className="fixed inset-0 z-[110] bg-black/90 backdrop-blur-md flex flex-col items-center overflow-y-auto px-4 py-6 md:px-10 md:py-8 text-[#FAFAFA]"
      onClick={onClose}
    >
      <div className="w-full max-w-6xl flex flex-col items-center" onClick={(e) => e.stopPropagation()}>
        <div className="w-full flex items-start justify-between gap-4 mb-4 md:mb-6">
          <div>
            <h2
              id="seat-draw-title"
              className="text-3xl md:text-5xl xl:text-6xl font-black tracking-tight uppercase flex items-center gap-3"
            >
              <Armchair className="text-[#39FF14] shrink-0" size={40} /> Seat Draw
            </h2>
            <p className="text-white/50 text-base md:text-xl mt-1">
              {n} players · seat 1 at the top, going clockwise
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-white/50 hover:text-white inline-flex items-center justify-center w-11 h-11 rounded-xl hover:bg-white/10 transition-colors shrink-0"
            aria-label="Close"
          >
            <X size={28} />
          </button>
        </div>

        {/* Oval table (tablet and up) */}
        <div className="hidden md:block relative w-full aspect-[16/9] max-h-[62vh]">
          <motion.div
            initial={play ? { scale: 0.9, opacity: 0 } : false}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="absolute inset-[16%_14%] rounded-[50%] border-[6px] border-[#39FF14]/30 bg-[radial-gradient(ellipse_at_center,_rgba(57,255,20,0.18)_0%,_rgba(10,40,20,0.6)_60%,_rgba(14,17,23,0.9)_100%)] shadow-[0_0_80px_rgba(57,255,20,0.15),inset_0_0_60px_rgba(0,0,0,0.6)] flex items-center justify-center"
          >
            <motion.div
              initial={play ? { opacity: 0, y: 10 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: dealerDelay, duration: 0.5 }}
              className="text-center"
            >
              <p className="text-sm xl:text-base font-bold tracking-[0.3em] uppercase text-white/50">First deal</p>
              <p className="text-3xl xl:text-5xl font-black text-white drop-shadow-[0_0_20px_rgba(57,255,20,0.5)]">
                {dealer}
              </p>
            </motion.div>
          </motion.div>

          {draw.seats.map((name, i) => {
            const pos = seatPosition(i, n);
            const isDealer = i === draw.dealerSeat;
            return (
              <motion.div
                key={`${draw.drawnAt}-${name}`}
                className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1"
                style={pos}
                initial={play ? { opacity: 0, scale: 0.3, rotateY: 180 } : false}
                animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                transition={{ delay: play ? i * STEP : 0, type: "spring", stiffness: 220, damping: 18 }}
              >
                <div className="relative">
                  <PlayerAvatar
                    name={name}
                    avatarUrl={avatarOf(players, name)}
                    size={84}
                    className={`rounded-full border-4 ${
                      isDealer ? "border-white shadow-[0_0_30px_rgba(255,255,255,0.5)]" : "border-[#39FF14]/50"
                    }`}
                  />
                  <span className="absolute -top-2 -left-2 w-9 h-9 rounded-full bg-[#0E1117] border-2 border-[#39FF14] text-[#39FF14] font-black text-lg flex items-center justify-center tabular-nums">
                    {i + 1}
                  </span>
                  {isDealer && (
                    <motion.span
                      className="absolute -bottom-2 -right-3"
                      initial={play ? { opacity: 0, scale: 3, y: -80 } : false}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{ delay: dealerDelay, type: "spring", stiffness: 260, damping: 16 }}
                    >
                      <DealerButton size={40} />
                    </motion.span>
                  )}
                </div>
                <span className="px-3 py-1 rounded-lg bg-black/70 border border-white/10 text-xl xl:text-2xl font-black whitespace-nowrap max-w-[220px] truncate">
                  {name}
                </span>
              </motion.div>
            );
          })}
        </div>

        {/* Phone: plain list in seat order */}
        <ol className="md:hidden w-full flex flex-col gap-2">
          {draw.seats.map((name, i) => (
            <motion.li
              key={`${draw.drawnAt}-${name}`}
              initial={play ? { opacity: 0, x: -30 } : false}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: play ? i * STEP : 0, duration: 0.35 }}
              className="flex items-center gap-3 rounded-xl bg-white/5 border border-white/10 px-3 py-2"
            >
              <span className="w-8 h-8 rounded-full border-2 border-[#39FF14] text-[#39FF14] font-black flex items-center justify-center tabular-nums shrink-0">
                {i + 1}
              </span>
              <PlayerAvatar
                name={name}
                avatarUrl={avatarOf(players, name)}
                size={40}
                className="rounded-full border border-white/10 shrink-0"
              />
              <span className="flex-1 text-lg font-bold truncate">{name}</span>
              {i === draw.dealerSeat && (
                <motion.span
                  initial={play ? { opacity: 0, scale: 2.5 } : false}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: dealerDelay, type: "spring", stiffness: 260, damping: 16 }}
                >
                  <DealerButton size={30} />
                </motion.span>
              )}
            </motion.li>
          ))}
        </ol>

        {/* Dealing order */}
        <motion.div
          initial={play ? { opacity: 0, y: 16 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: orderDelay, duration: 0.4 }}
          className="w-full mt-5 md:mt-6 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl px-4 py-3 md:px-6 md:py-4"
        >
          <p className="text-xs md:text-sm font-bold tracking-widest uppercase text-white/40 mb-2">
            Dealer order
          </p>
          <ol className="flex flex-wrap gap-x-2 gap-y-2 items-center">
            {order.map((name, i) => (
              <li key={name} className="flex items-center gap-2 text-lg md:text-2xl font-black">
                <span className={i === 0 ? "text-white" : "text-white/70"}>
                  <span className="text-[#39FF14]/70 tabular-nums mr-1">{i + 1}.</span>
                  {name}
                </span>
                {i < order.length - 1 && <span className="text-white/20">→</span>}
              </li>
            ))}
          </ol>
        </motion.div>

        {onRedraw && (
          <motion.div
            initial={play ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={{ delay: orderDelay }}
            className="mt-5 flex gap-3"
          >
            <button
              onClick={onRedraw}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 font-bold tracking-widest uppercase text-base transition-colors"
            >
              <Shuffle size={18} /> Redraw
            </button>
            <button
              onClick={onClose}
              className="px-6 py-3 rounded-xl bg-[#39FF14]/15 border border-[#39FF14]/50 text-[#39FF14] font-black tracking-widest uppercase hover:bg-[#39FF14]/25 hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] transition-all text-base"
            >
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
    <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between">
        <h2 className="text-base md:text-lg font-black tracking-widest uppercase text-white/70 flex items-center gap-2">
          <Armchair size={16} className="text-[#39FF14]/80" /> Seats
        </h2>
        <span className="text-xs font-bold tracking-widest uppercase text-white/30">
          First deal: {draw.seats[draw.dealerSeat]}
        </span>
      </div>
      <ol className="grid grid-cols-2 gap-1 p-2">
        {draw.seats.map((name, i) => (
          <li key={name} className="flex items-center gap-2 px-2 py-1.5 rounded-lg min-w-0">
            <span className="w-6 h-6 rounded-full border border-[#39FF14]/60 text-[#39FF14] text-xs font-black flex items-center justify-center tabular-nums shrink-0">
              {i + 1}
            </span>
            <PlayerAvatar
              name={name}
              avatarUrl={avatarOf(players, name)}
              size={24}
              className="rounded-full shrink-0"
            />
            <span className="text-sm font-bold truncate">{name}</span>
            {i === draw.dealerSeat && <DealerButton size={20} />}
          </li>
        ))}
      </ol>
    </div>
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
