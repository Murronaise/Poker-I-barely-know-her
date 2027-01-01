import type { CSSProperties, ReactNode } from "react";
import { COLOURS, emblemPicture, type Colour, type Emblem, type Look } from "@/lib/groups/look";
import styles from "./groups.module.css";

/** Puts a group's colours on whatever's inside. */
export const inColour = (c: Colour) => ({ "--f1": COLOURS[c].f1, "--f2": COLOURS[c].f2, "--f3": COLOURS[c].f3 }) as CSSProperties;

export function EmblemPicture({ emblem, size }: { emblem: Emblem; size: number }) {
  // eslint-disable-next-line @next/next/no-img-element -- already the right size and tiny
  return <img src={emblemPicture(emblem)} alt="" width={size} height={size} style={{ width: size, height: size }} className={styles.emblem} />;
}

/** A group's own piece of felt: its colour, emblem and name. */
export default function GroupCard({ look, name, children, size = 58, art, className = "", heading: Name = "p" }: {
  look: Look;
  name: ReactNode;
  children?: ReactNode;
  size?: number;
  /** In place of the emblem. */
  art?: ReactNode;
  className?: string;
  heading?: "p" | "h2";
}) {
  return (
    <div style={inColour(look.colour)} className={`${styles.felt} text-left text-white ${className}`}>
      {art ?? <EmblemPicture emblem={look.emblem} size={size} />}
      <div className="min-w-0 flex-1 text-[15px] font-semibold leading-snug text-white/85">
        <Name className="text-[1.4rem] font-black leading-tight tracking-tight text-white [overflow-wrap:anywhere]">{name}</Name>
        {children}
      </div>
    </div>
  );
}

export const GO = "flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[17px] bg-[#7DFF62] px-4 text-[17px] font-extrabold text-[#04140a] shadow-[0_0_26px_rgba(57,255,20,0.32)] transition-[box-shadow,opacity] hover:shadow-[0_0_34px_rgba(57,255,20,0.55)] disabled:opacity-50 disabled:shadow-none";
export const PLAIN = "flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[17px] border border-white/20 bg-white/[0.07] px-4 text-[17px] font-extrabold text-white transition-colors hover:border-white/45 disabled:opacity-50";
export const QUIET = "flex min-h-11 w-full items-center justify-center gap-2 px-4 text-base font-bold text-white/75 transition-colors hover:text-white";
export const SMALL = "inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[13px] border border-white/20 bg-white/[0.07] px-3.5 text-[15px] font-extrabold text-white transition-colors hover:border-white/45 disabled:opacity-50";
export const RED = "flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[17px] border border-red-400/50 bg-red-400/10 px-4 text-[17px] font-extrabold text-red-300 transition-colors hover:bg-red-400/20 disabled:opacity-50";
export const PANEL = "rounded-[20px] border border-white/10 bg-white/5 p-[15px]";
export const WARN = "rounded-[20px] border border-yellow-400/40 bg-yellow-400/[0.08] p-[15px]";
export const BOX = "block min-h-[50px] w-full rounded-[14px] border border-white/20 bg-black/35 px-3.5 text-base font-bold text-white placeholder:font-semibold placeholder:text-white/40 transition-[border-color,box-shadow] focus:border-cyan-400 focus:shadow-[0_0_0_3px_rgba(232,201,143,0.17)] focus:!outline-none";
export const TITLE = "text-balance text-[1.75rem] font-black leading-[1.12] tracking-tight";
export const LEAD = "text-[15.5px] leading-snug text-white/70";
