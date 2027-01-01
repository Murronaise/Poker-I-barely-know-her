"use client";

// The one hand of a finished game worth remembering, picked by the host from
// "Who wins?" on the live table (see src/lib/hand-of-the-night.ts). The five
// cards are dealt out when it scrolls into view.

import { motion, useReducedMotion, type Variants } from "framer-motion";
import PlayerAvatar from "@/components/PlayerAvatar";
import PlayingCard from "@/components/PlayingCard";
import { nightHandCards, nightHandValue, type NightHand } from "@/lib/hand-of-the-night";
import { cardKey, describeHand, rankWord } from "@/lib/poker-hand";

const SUITS = { s: "spades", h: "hearts", d: "diamonds", c: "clubs" };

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
      className="mt-7"
    >
      <h2
        id="hand-of-the-night"
        className="text-[19px] font-bold leading-tight"
      >
        Hand of the night
      </h2>

      <ul className="flex justify-center pb-8 pt-6">
        {nightHandCards(hand).map(({ card, own }, i) => (
          <motion.li key={cardKey(card)} custom={i} variants={DEAL} className="-mx-[3px]">
            <PlayingCard
              card={card}
              size="lg"
              still
              label={`${rankWord(card.rank)} of ${SUITS[card.suit]}${own ? `, ${hand.player}'s own` : ""}`}
              className={own ? "ring-[3px] ring-[#7DFF62]" : ""}
            />
          </motion.li>
        ))}
      </ul>

      <div className="flex items-center gap-3">
        <PlayerAvatar name={hand.player} avatarUrl={avatarUrl} size={48} festiveHat="none" className="shrink-0 rounded-full" />
        <div className="min-w-0">
          <p className="text-[17px] font-bold leading-tight">{hand.player}</p>
          <p className="text-[15px] font-medium leading-snug text-[#C9C4B8]">{describeHand(nightHandValue(hand))}</p>
        </div>
      </div>
      <p className="mt-2 text-[14.5px] font-medium leading-snug text-[#C9C4B8]">
        {hand.beat && <>Beat {hand.beat}. </>}
        {hand.own.length > 0 && (
          <>
            The {hand.own.length === 1 ? "card" : "cards"} with a green edge {hand.own.length === 1 ? "was" : "were"} {hand.player}&apos;s own: {hand.own.map((c) => `${rankWord(c.rank)} of ${SUITS[c.suit]}`).join(", ")}.
          </>
        )}
      </p>
    </motion.section>
  );
}
