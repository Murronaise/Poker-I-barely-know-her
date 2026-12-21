"use client";

import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/Skeleton";
import CountUpNumber from "@/components/CountUpNumber";

/**
 * The one stat tile used on Home, Stats and Profile: a tinted glass tile with
 * a label in its colour, a big number, a small caption and a faded icon
 * bleeding off the bottom-right corner (small, and fading towards the number,
 * so the two never clash).
 *
 * Each colour has one job on every page, so it starts to mean something:
 *   green   up, winning          cyan    pots and money on the table
 *   blue    nights and time      violet  people
 *   orange  records              pink    food
 *   slate   everything else
 * There's no gold on purpose: gold is only for winners (crowns, medals, awards).
 */
export type StatHue = "green" | "cyan" | "blue" | "violet" | "orange" | "pink" | "slate";

const HUES: Record<StatHue, string> = {
  green: "#39FF14",
  cyan: "#22d3ee",
  blue: "#60a5fa",
  violet: "#a78bfa",
  orange: "#fb923c",
  pink: "#f472b6",
  slate: "#94a3b8",
};

type Props = {
  label: string;
  /** Final text, already formatted (formatCurrency, String(n), …). */
  value: string;
  /** Small line under the number ("per session", a date, …). */
  caption?: ReactNode;
  /** Small unit shown beside the number ("/ game"). */
  suffix?: string;
  icon: LucideIcon;
  hue: StatHue;
  /** Makes the tile a link with the hover lift and glow. */
  href?: string;
  ariaLabel?: string;
  /** False while the data is still loading: shows a skeleton, never a zero. */
  ready?: boolean;
  className?: string;
};

export default function StatTile({
  label,
  value,
  caption,
  suffix,
  icon: Icon,
  hue,
  href,
  ariaLabel,
  ready = true,
  className = "",
}: Props) {
  const style = { "--tile": HUES[hue] } as CSSProperties;
  const classes = `stat-tile group relative block h-full min-h-[88px] overflow-hidden rounded-2xl backdrop-blur-xl p-3 sm:p-4 ${
    href ? "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tile)]/60" : ""
  } ${className}`;

  const inner = (
    <>
      <Icon
        aria-hidden="true"
        strokeWidth={1.5}
        className="pointer-events-none absolute -right-1.5 -bottom-2 h-13 w-13 text-[var(--tile)] opacity-[0.38] [mask-image:linear-gradient(to_top_left,black_45%,rgba(0,0,0,0.25)_80%)] transition-transform duration-300 group-hover:scale-110 group-hover:opacity-50"
      />
      <div className="relative">
        <p className="text-xs font-bold tracking-wider uppercase text-[var(--tile)] truncate">{label}</p>
        {ready ? (
          <p className="mt-1 text-[clamp(1.25rem,6vw,1.75rem)] font-black leading-tight text-white tabular-nums whitespace-nowrap animate-count-pop">
            <CountUpNumber text={value} />
            {suffix ? (
              <span className="ml-1 text-xs font-bold tracking-wider text-white/55">{suffix}</span>
            ) : null}
          </p>
        ) : (
          <Skeleton className="mt-1.5 h-7 w-20" />
        )}
        {caption ? <p className="mt-0.5 text-xs text-white/60 truncate">{caption}</p> : null}
      </div>
    </>
  );

  if (href) {
    return (
      <motion.div
        className="h-full"
        whileHover={{ scale: 1.02, y: -2 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
      >
        <Link href={href} aria-label={ariaLabel} className={classes} style={style}>
          {inner}
        </Link>
      </motion.div>
    );
  }

  return (
    <div className={classes} style={style} aria-label={ariaLabel} role={ariaLabel ? "group" : undefined}>
      {inner}
    </div>
  );
}
