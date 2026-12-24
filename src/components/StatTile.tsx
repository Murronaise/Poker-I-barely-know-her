"use client";

import type { CSSProperties, ReactElement, ReactNode } from "react";
import Link from "@/lib/groups/nav";
import { motion } from "framer-motion";
import { Skeleton } from "@/components/Skeleton";
import CountUpNumber from "@/components/CountUpNumber";
import Picture from "@/components/Picture";
import type { PictureName } from "@/lib/pictures";

/**
 * The one stat tile used on Home, Stats and Profile: a tinted glass tile with
 * a label in its colour, a big number, a small caption and a 3D picture in
 * the bottom-right corner. The picture sits behind the words and fades out
 * under them (`.tile-picture` in globals.css), so they're always easy to read.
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

/** Most pictures share one box in the corner. These need their own. */
const FIT: Partial<Record<PictureName, Record<`--${string}`, string>>> = {
  // Taller than the tile, so the lamp hangs from its top edge.
  lamp: { "--ratio": "120 / 110" },
  hourglass: { "--low": "0px", "--wide": "min(53%, 116px)" },
};

type Props = {
  label: string;
  /** Final text, already formatted (formatCurrency, String(n), …). */
  value: string;
  /** Small line under the number ("per session", a date, …). */
  caption?: ReactNode;
  /** Small unit shown beside the number ("/ game"). */
  suffix?: string;
  /** The picture in the corner: one of the made ones, or one drawn from real numbers. */
  picture: PictureName | ReactElement;
  hue: StatHue;
  /** Makes the tile a link with the hover lift and glow. */
  href?: string;
  ariaLabel?: string;
  /** False while the data is still loading: shows a skeleton, never a zero. */
  ready?: boolean;
  /** Well down the page, so its picture can wait behind the ones on screen. */
  below?: boolean;
  className?: string;
};

export default function StatTile({
  label,
  value,
  caption,
  suffix,
  picture,
  hue,
  href,
  ariaLabel,
  ready = true,
  below = false,
  className = "",
}: Props) {
  const style = { "--tile": HUES[hue] } as CSSProperties;
  const classes = `stat-tile group relative block h-full min-h-[88px] overflow-hidden rounded-2xl backdrop-blur-xl p-3 sm:p-4 ${
    href ? "focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tile)]/60" : ""
  } ${className}`;

  const inner = (
    <>
      <span
        aria-hidden="true"
        className="tile-picture"
        style={
          {
            "--label-length": label.length,
            "--value-length": value.length + (suffix?.length ?? 0) * 0.5,
            "--caption-length": typeof caption === "string" ? caption.length : caption ? 14 : 0,
            ...(typeof picture === "string" ? FIT[picture] : undefined),
          } as CSSProperties
        }
      >
        <span>{typeof picture === "string" ? <Picture name={picture} small eager={!below} /> : picture}</span>
      </span>
      <div className="over-picture relative">
        <p className="text-sm font-bold text-[var(--tile)] truncate">{label}</p>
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
        {caption ? <p className="mt-0.5 text-xs text-white/78 max-[359px]:whitespace-normal truncate">{caption}</p> : null}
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
