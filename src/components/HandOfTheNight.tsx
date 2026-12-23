"use client";

// The one hand of a finished game worth remembering, picked by the host from
// "Who wins?" on the live table (see src/lib/hand-of-the-night.ts). The five
// cards are dealt out when it scrolls into view.

import { motion, useReducedMotion, type Variants } from "framer-motion";
import { Star } from "lucide-react";
import PlayerAvatar from "@/components/PlayerAvatar";
import PlayingCard from "@/components/PlayingCard";
import { nightHandCards, nightHandValue, type NightHand } from "@/lib/hand-of-the-night";
import { cardKey, describeHand, rankWord } from "@/lib/poker-hand";

/** Fanned out like a hand you're holding: the middle card highest and straight. */
const DEAL: Variants = {
  hidden: { opacity: 0, y: -70, rotate: -50 },
  dealt: (i: number) => ({
    opacity: 1,
    y: (i - 2) ** 2 * 3,
    rotate: (i - 2) * 6,
    transition: { delay: 0.1 + i * 0.11, type: "spring", damping: 15, stiffness: 190 },
  }),
};

export default function HandOfTheNight({ hand, avatarUrl }: { hand: NightHand; avatarUrl?: string }) {
  const reduceMotion = !!useReducedMotion();
  return (
    <motion.section
      aria-labelledby="hand-of-the-night"
      initial={reduceMotion ? "dealt" : "hidden"}
      animate={reduceMotion ? "dealt" : "hidden"}
      whileInView="dealt"
      viewport={{ once: true, amount: 0.5 }}
      className="relative isolate my-5 overflow-hidden rounded-2xl border border-amber-300/35 bg-[#0a0d0f] bg-[radial-gradient(ellipse_at_50%_0%,rgba(252,211,77,0.16),rgb(var(--cloth)/0.4)_45%,rgba(0,0,0,0.6))] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_0_30px_rgba(252,211,77,0.1)] md:p-5"
    >
      <div aria-hidden className="pointer-events-none absolute inset-1.5 -z-10 rounded-xl border border-dashed border-white/[0.08]" />
      <h2
        id="hand-of-the-night"
        className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-amber-200 md:text-base"
      >
        <Star size={16} fill="currentColor" aria-hidden /> Hand of the Night
      </h2>

      <ul className="flex justify-center pb-8 pt-6">
        {nightHandCards(hand).map(({ card, own }, i) => (
          <motion.li key={cardKey(card)} custom={i} variants={DEAL} className="-mx-[3px]">
            <PlayingCard
              card={card}
              size="lg"
              still
              label={`${rankWord(card.rank)} of ${{ s: "spades", h: "hearts", d: "diamonds", c: "clubs" }[card.suit]}${own ? `, ${hand.player}'s own` : ""}`}
              className={own ? "ring-[3px] ring-[#39FF14]" : ""}
            />
          </motion.li>
        ))}
      </ul>

      <div className="flex items-center gap-3">
        <PlayerAvatar name={hand.player} avatarUrl={avatarUrl} size={48} className="shrink-0 ring-2 ring-amber-300/70" />
        <div className="min-w-0">
          <p className="text-lg font-black leading-tight">{hand.player}</p>
          <p className="text-base font-bold leading-snug text-white/90">{describeHand(nightHandValue(hand))}</p>
        </div>
      </div>
      <p className="mt-2 text-sm leading-snug text-white/70">
        {hand.beat && <>Beat {hand.beat}. </>}
        {hand.own.length > 0 && (
          <>
            <b className="font-black text-[#39FF14]">Green</b> {hand.own.length === 1 ? "was" : "were"} {hand.player}&apos;s own.
          </>
        )}
      </p>
    </motion.section>
  );
}
