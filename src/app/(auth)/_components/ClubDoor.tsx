"use client";

// Shared "clubhouse door" pieces for the auth pages (login, signup,
// forgot-password, reset-password). Purely presentational: no auth logic
// lives here, every page keeps its own state, handlers and render gates.
//
// The look: a members' entrance. A poker-chip medallion with a keyhole (or
// key / envelope / open lock) sits above a glass door panel that has a
// speakeasy peephole slot across the top, a raised inner panel line and a
// small glowing handle on its right edge.

import type { ReactNode } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, KeyRound, LockOpen, Mail, ShieldX, Loader2 } from "lucide-react";
import Picture from "@/components/Picture";

export type DoorTone = "green" | "amber" | "red";
export type DoorEmblem = "keyhole" | "key" | "mail" | "open" | "void" | "checking";

const TONE_HEX: Record<DoorTone, string> = {
  green: "#39FF14",
  amber: "#FBBF24",
  red: "#F87171",
};

const EASE = [0.22, 1, 0.36, 1] as const;

function KeyholeGlyph({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 24 24" width={26} height={26} aria-hidden="true">
      <circle cx="12" cy="9" r="3.6" fill={color} />
      <path d="M10.4 11.2 L9.2 18.6 H14.8 L13.6 11.2 Z" fill={color} />
    </svg>
  );
}

function EmblemGlyph({ emblem, color }: { emblem: DoorEmblem; color: string }) {
  switch (emblem) {
    case "keyhole":
      return <KeyholeGlyph color={color} />;
    case "key":
      return <KeyRound size={24} color={color} strokeWidth={2.25} />;
    case "mail":
      return <Mail size={24} color={color} strokeWidth={2.25} />;
    case "open":
      return <LockOpen size={24} color={color} strokeWidth={2.25} />;
    case "void":
      return <ShieldX size={24} color={color} strokeWidth={2.25} />;
    case "checking":
      return <Loader2 size={22} color={color} strokeWidth={2.25} className="animate-spin motion-reduce:animate-none" />;
  }
}

/** A poker chip with a keyhole (or other emblem) set into its centre. */
export function DoorMedallion({ emblem, tone = "green" }: { emblem: DoorEmblem; tone?: DoorTone }) {
  const reduce = useReducedMotion();
  const color = TONE_HEX[tone];
  return (
    <motion.div
      key={emblem}
      initial={reduce ? false : { rotate: -120, opacity: 0, scale: 0.8 }}
      animate={{ rotate: 0, opacity: 1, scale: 1 }}
      transition={{ duration: 0.7, ease: EASE }}
      className="relative mx-auto h-20 w-20"
      style={{ filter: `drop-shadow(0 0 18px ${color}40)` }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 80 80"
        className={`absolute inset-0 h-full w-full ${emblem === "checking" ? "animate-[spin_8s_linear_infinite] motion-reduce:animate-none" : ""}`}
      >
        <circle cx="40" cy="40" r="37" fill="#0E1117" stroke={color} strokeOpacity="0.55" strokeWidth="2" />
        {Array.from({ length: 8 }, (_, i) => (
          <rect
            key={i}
            x="36.5"
            y="4"
            width="7"
            height="10"
            rx="1.5"
            fill={color}
            fillOpacity="0.75"
            transform={`rotate(${i * 45} 40 40)`}
          />
        ))}
        <circle cx="40" cy="40" r="25" fill="none" stroke={color} strokeOpacity="0.4" strokeWidth="1.25" strokeDasharray="2 3" />
        <circle cx="40" cy="40" r="20" fill={color} fillOpacity="0.08" />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <EmblemGlyph emblem={emblem} color={color} />
      </div>
    </motion.div>
  );
}

type ClubDoorProps = {
  backHref: string;
  backLabel: string;
  /** Small engraved line above the title, e.g. "Members' entrance". */
  plaque: string;
  title: string;
  subtitle: string;
  emblem: DoorEmblem;
  tone?: DoorTone;
  /** Text shown inside the peephole slot across the top of the door. */
  slot: string;
  children: ReactNode;
  /** Optional content under the door (e.g. "No account? Sign up"). */
  footer?: ReactNode;
};

/** Page shell shared by all four auth pages. */
export function ClubDoor({
  backHref,
  backLabel,
  plaque,
  title,
  subtitle,
  emblem,
  tone = "green",
  slot,
  children,
  footer,
}: ClubDoorProps) {
  const reduce = useReducedMotion();
  const color = TONE_HEX[tone];

  return (
    <main className="relative flex-1 flex flex-col items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.07)_0%,_rgba(14,17,23,1)_62%)] text-[#FAFAFA] px-4 pt-16 pb-8">
      {/* Light spilling from under the door */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/2 h-40 w-[140%] -translate-x-1/2 bg-[radial-gradient(ellipse_at_bottom,_rgba(57,255,20,0.10)_0%,_transparent_65%)]"
      />

      <Link
        href={backHref}
        className="absolute top-5 left-4 z-10 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-sm text-white/60 hover:text-[#39FF14] hover:border-[#39FF14]/40 font-semibold backdrop-blur-xl transition-colors"
      >
        <ChevronLeft size={16} />
        <span>{backLabel}</span>
      </Link>

      <div className="relative w-full max-w-sm">
        {/* Door sign */}
        <motion.div
          initial={reduce ? false : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: EASE }}
          className="mb-6 text-center"
        >
          {emblem === "keyhole" ? (
            // The basement door itself, wide open and as wide as the screen. The words sit over its foot.
            <div className="relative -mt-14 h-[min(54vw,250px)]">
              <Picture name="door" eager className="pointer-events-none absolute -bottom-20 left-1/2 w-[min(108vw,520px)] max-w-none md:w-[390px] -translate-x-1/2" />
            </div>
          ) : (
            <DoorMedallion emblem={emblem} tone={tone} />
          )}
          <div className="over-picture relative mt-4 flex items-center justify-center gap-2 text-xs font-black uppercase tracking-[0.2em] text-white/55">
            <span className="h-px w-6 bg-gradient-to-r from-transparent to-white/25" />
            <span style={{ color: `${color}CC` }}>{plaque}</span>
            <span className="h-px w-6 bg-gradient-to-l from-transparent to-white/25" />
          </div>
          <h1 className="over-picture relative mt-2 text-3xl md:text-4xl font-black tracking-tight uppercase leading-none">
            {title}
          </h1>
          <p className="over-picture relative mt-2 text-white/70 text-base">{subtitle}</p>
        </motion.div>

        {/* The door */}
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55, delay: 0.08, ease: EASE }}
          className="relative rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl px-6 pt-5 pb-6 md:px-8 md:pb-8 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.8)]"
        >
          {/* Raised inner panel line */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-2 rounded-xl border border-white/[0.06]" />
          {/* Handle */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-[5px] top-1/2 h-12 w-1.5 -translate-y-1/2 rounded-full"
            style={{ background: `${color}55`, boxShadow: `0 0 12px ${color}66` }}
          />

          {/* Peephole slot */}
          <div
            aria-hidden="true"
            className="relative mb-5 flex items-center justify-center gap-2 overflow-hidden rounded-full border border-white/10 bg-black/60 py-1.5 shadow-[inset_0_2px_6px_rgba(0,0,0,0.8)]"
          >
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: color, boxShadow: `0 0 8px ${color}` }} />
            <span className="text-xs font-black uppercase tracking-[0.16em] text-white/60">{slot}</span>
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: color, boxShadow: `0 0 8px ${color}` }} />
          </div>

          <div className="relative">{children}</div>
        </motion.div>

        {footer && (
          <motion.div
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.25 }}
            className="mt-5"
          >
            {footer}
          </motion.div>
        )}
      </div>
    </main>
  );
}

/** Loading screen shown while a page checks whether the visitor is signed in. */
export function DoorLoading() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-4 bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.07)_0%,_rgba(14,17,23,1)_62%)] text-[#FAFAFA]">
      <DoorMedallion emblem="checking" />
      <div className="text-white/55 text-sm tracking-widest uppercase">Loading…</div>
    </main>
  );
}

export const doorLabelClass =
  "block text-xs font-black text-white/60 uppercase mb-2 tracking-[0.12em]";

export const doorInputClass =
  "w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-base text-white placeholder-white/25 shadow-[inset_0_2px_4px_rgba(0,0,0,0.5)] focus:outline-none focus:border-[#39FF14]/70 focus:ring-2 focus:ring-[#39FF14]/25 transition-colors";

export const doorPrimaryClass =
  "group w-full inline-flex items-center justify-center gap-2 bg-[#39FF14]/15 hover:bg-[#39FF14]/25 border border-[#39FF14]/60 text-[#39FF14] font-black uppercase tracking-wider text-sm py-3.5 rounded-xl transition-all hover:shadow-[0_0_20px_rgba(57,255,20,0.4)] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow-none";

export const doorRevealButtonClass =
  "absolute right-0 top-0 h-full w-12 flex items-center justify-center text-white/55 hover:text-white/70 transition-colors";

/** Footer row under the door, e.g. "New here? — Get your key cut". */
export function DoorFooterLink({ prompt, href, cta }: { prompt: string; href: string; cta: string }) {
  return (
    <p className="flex items-center justify-center gap-2 text-sm text-white/65">
      <span>{prompt}</span>
      <Link
        href={href}
        className="inline-flex items-center gap-1 rounded-full border border-[#39FF14]/30 bg-[#39FF14]/5 px-3 py-1 font-bold text-[#39FF14] hover:bg-[#39FF14]/15 hover:border-[#39FF14]/60 transition-colors"
      >
        {cta}
      </Link>
    </p>
  );
}
