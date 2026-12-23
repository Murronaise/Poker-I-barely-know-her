"use client";

// Shared chrome for the create-game "setup sheet": every card on the page is
// a numbered step with an accent edge, a dashed rule under its header and a
// ready tick that lights up once that step is good to go. Page-local — only
// src/app/games/create/page.tsx and BlindScheduleEditor use it.

import type { CSSProperties, ReactNode } from "react";
import { motion } from "framer-motion";
import { Check, type LucideIcon } from "lucide-react";
import { useIsMounted } from "@/lib/use-hydration";

export type StepAccent = "green" | "pink" | "cyan" | "yellow";

// Full class strings so Tailwind picks them up.
export const STEP_ACCENTS: Record<
  StepAccent,
  { text: string; badge: string; edge: string; tick: string; bar: string }
> = {
  green: {
    text: "text-[#39FF14]",
    badge: "bg-[#39FF14]/10 border-[#39FF14]/40 text-[#39FF14]",
    edge: "from-[#39FF14]/80 via-[#39FF14]/20",
    tick: "bg-[#39FF14] border-[#39FF14] text-black shadow-[0_0_12px_rgba(57,255,20,0.55)]",
    bar: "bg-[#39FF14] shadow-[0_0_8px_rgba(57,255,20,0.6)]",
  },
  pink: {
    text: "text-pink-400",
    badge: "bg-pink-400/10 border-pink-400/40 text-pink-300",
    edge: "from-pink-400/80 via-pink-400/20",
    tick: "bg-pink-400 border-pink-400 text-black shadow-[0_0_12px_rgba(244,114,182,0.55)]",
    bar: "bg-pink-400 shadow-[0_0_8px_rgba(244,114,182,0.6)]",
  },
  cyan: {
    text: "text-cyan-400",
    badge: "bg-cyan-400/10 border-cyan-400/40 text-cyan-300",
    edge: "from-cyan-400/80 via-cyan-400/20",
    tick: "bg-cyan-400 border-cyan-400 text-black shadow-[0_0_12px_rgba(34,211,238,0.55)]",
    bar: "bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.6)]",
  },
  yellow: {
    text: "text-yellow-400",
    badge: "bg-yellow-400/10 border-yellow-400/40 text-yellow-300",
    edge: "from-yellow-400/80 via-yellow-400/20",
    tick: "bg-yellow-400 border-yellow-400 text-black shadow-[0_0_12px_rgba(250,204,21,0.55)]",
    bar: "bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.6)]",
  },
};

export const stepNo = (n: number) => String(n).padStart(2, "0");

/** Round tick in a step header: lit when ready, a dashed empty ring when not. */
export function ReadyTick({ ready, accent }: { ready: boolean; accent: StepAccent }) {
  // Pops when it changes, not when the page opens: the server would send it hidden.
  const mounted = useIsMounted();
  return (
    <motion.span
      key={ready ? "ready" : "todo"}
      initial={mounted ? { scale: 0.6, opacity: 0 } : false}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 500, damping: 24 }}
      role="img"
      aria-label={ready ? "Ready" : "Still to do"}
      className={`inline-flex items-center justify-center w-5 h-5 rounded-full border shrink-0 ${
        ready ? STEP_ACCENTS[accent].tick : "border-dashed border-white/25 text-transparent"
      }`}
    >
      <Check size={12} strokeWidth={3.5} />
    </motion.span>
  );
}

export default function SetupStep({
  step,
  title,
  icon: Icon,
  accent,
  ready,
  meta,
  actions,
  children,
  className = "",
  bodyClassName = "p-4",
}: {
  step: number;
  title: string;
  icon: LucideIcon;
  accent: StepAccent;
  ready: boolean;
  /** Small chips shown right after the title. */
  meta?: ReactNode;
  /** Buttons pinned to the right of the header (wrap under it on a phone). */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  const a = STEP_ACCENTS[accent];
  return (
    <section
      style={{ "--rise-delay": `${50 + step * 50}ms` } as CSSProperties}
      aria-labelledby={`setup-step-${step}`}
      className={`rise-in relative bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden ${className}`}
    >
      {/* Accent edge down the left side — the step's colour thread. */}
      <div aria-hidden className={`pointer-events-none absolute left-0 top-0 bottom-0 w-[3px] bg-gradient-to-b ${a.edge} to-transparent`} />
      <header className="flex items-center gap-x-3 gap-y-2 flex-wrap pl-4 pr-3 py-2.5 border-b border-dashed border-white/10">
        {/* 13rem basis: actions wrap under the title on a phone rather than
            squeezing it out. */}
        <div className="flex items-center gap-2.5 min-w-0 flex-[1_1_13rem]">
          <span
            className={`font-mono text-xs font-black tabular-nums px-1.5 py-0.5 rounded-md border shrink-0 ${a.badge}`}
            aria-hidden
          >
            {stepNo(step)}
          </span>
          <Icon className={`${a.text} shrink-0`} size={16} aria-hidden />
          <h2
            id={`setup-step-${step}`}
            className="text-sm md:text-base font-black tracking-widest uppercase truncate"
          >
            {title}
          </h2>
          {meta}
          <span className="ml-auto pl-1 flex items-center">
            <ReadyTick ready={ready} accent={accent} />
          </span>
        </div>
        {actions && <div className="flex gap-2 shrink-0">{actions}</div>}
      </header>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
