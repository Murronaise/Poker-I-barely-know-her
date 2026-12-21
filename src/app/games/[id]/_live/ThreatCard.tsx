"use client";

// HH3: a small "jumbo index" playing card — used for the hand helper's new
// "best hand" and "could lose to" rows, as opposed to PlayingCard's bigger,
// centred-rank style used for hole/board card ENTRY. A jumbo rank top-left
// and jumbo suit bottom-right read fastest at a glance mid-hand, which is
// the point of this component; PlayingCard's centred layout suits picking a
// card from a grid instead, so the two aren't merged.
//
// `slot.rank`/`slot.suit` can be null — that's a wildcard ("any 9", "any two
// hearts") from poker-hand.ts's boardThreats, not a missing value to guard
// against. A null rank shows "?"; a null suit shows all four suits in a
// small grid instead of one.

import { Club, Diamond, Heart, Spade, type LucideIcon } from "lucide-react";
import { rankLabel, type ThreatCardSlot } from "@/lib/poker-hand";

const RED_SUITS = new Set(["h", "d"]);
const SUIT_ICON: Record<string, LucideIcon> = { s: Spade, h: Heart, d: Diamond, c: Club };

export default function ThreatCard({
  slot,
  glow,
  rotate = 0,
  marked = false,
}: {
  slot: ThreatCardSlot;
  /** CSS color for the glow behind the card — the threat's tier color. */
  glow: string;
  rotate?: number;
  /** Shows a small green dot — marks this as one of the player's own hole cards. */
  marked?: boolean;
}) {
  const red = slot.suit ? RED_SUITS.has(slot.suit) : false;
  const color = red ? "#c81e3e" : "#14171c";
  const Icon = slot.suit ? SUIT_ICON[slot.suit] : null;

  return (
    <div
      className="relative shrink-0 rounded-md overflow-hidden"
      style={{
        width: 40,
        height: 56,
        transform: `rotate(${rotate}deg)`,
        transformOrigin: "50% 120%",
        background: "linear-gradient(165deg, #fdfdf9 0%, #f3f3ec 40%, #e4e4dc 78%, #d8d8cf 100%)",
        boxShadow: `0 1.5px 0 #d8d8cf, 0 2.5px 0 rgba(0,0,0,0.45), 0 9px 14px -4px rgba(0,0,0,0.75), 0 0 14px ${glow}`,
      }}
    >
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 rounded-t-md pointer-events-none"
        style={{ height: "52%", background: "linear-gradient(180deg, rgba(255,255,255,0.85), rgba(255,255,255,0.1))" }}
      />
      <span
        aria-hidden
        className="absolute inset-0 rounded-md pointer-events-none"
        style={{ boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.22)" }}
      />
      {/* Faint printed inner frame, matching PlayingCard's face. */}
      <span
        aria-hidden
        className="absolute inset-[2px] rounded-[4px] pointer-events-none"
        style={{ boxShadow: "inset 0 0 0 1px rgba(20,23,28,0.07)" }}
      />
      <div className="absolute top-[3px] left-1 leading-none" style={{ color }}>
        <span className="font-black" style={{ fontSize: 22, letterSpacing: "-0.3px" }}>
          {slot.rank !== null ? rankLabel(slot.rank) : <span style={{ color: "rgba(20,23,28,0.4)" }}>?</span>}
        </span>
      </div>
      <div className="absolute bottom-1 right-1">
        {slot.suit !== null && Icon ? (
          <Icon size={18} color={color} fill={color} strokeWidth={0} />
        ) : (
          <div className="grid grid-cols-2 gap-[1px]" style={{ width: 16 }}>
            <Spade size={7} color="#14171c" fill="#14171c" strokeWidth={0} />
            <Heart size={7} color="#c81e3e" fill="#c81e3e" strokeWidth={0} />
            <Diamond size={7} color="#c81e3e" fill="#c81e3e" strokeWidth={0} />
            <Club size={7} color="#14171c" fill="#14171c" strokeWidth={0} />
          </div>
        )}
      </div>
      {marked && (
        <span
          aria-hidden
          className="absolute top-0.5 right-0.5 h-2 w-2 rounded-full bg-[#39FF14]"
          style={{ boxShadow: "0 0 0 1.5px #0a2a14, 0 0 5px rgba(57,255,20,0.85)" }}
        />
      )}
    </div>
  );
}
