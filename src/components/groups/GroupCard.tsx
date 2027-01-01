import type { CSSProperties, ReactNode } from "react";
import { COLOURS, emblemPicture, type Colour, type Emblem, type Look } from "@/lib/groups/look";
import * as kit from "@/components/vault/kit";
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
        <Name className="text-[1.4rem] font-bold leading-tight  text-white [overflow-wrap:anywhere]">{name}</Name>
        {children}
      </div>
    </div>
  );
}

export const GO = `${kit.GO} w-full`;
export const PLAIN = `${kit.PLAIN} w-full`;
export const RED = `${kit.STOP} w-full`;
export const QUIET = "flex min-h-11 w-full items-center justify-center gap-2 px-4 text-[17px] font-semibold text-[#C9C4B8] transition-colors hover:text-white";
export const { SMALL, SMALL_GO } = kit;
/** Not a box: a stretch of the page with a thin line under it. */
export const PANEL = "border-b border-white/[0.08] py-4";
/** Something that needs the host, between two lines of brass. */
export const WARN = "border-y border-[#93692F] py-4";
export const BOX = `block ${kit.FIELD}`;
export const TITLE = "text-balance text-[26px] font-bold leading-[1.12]";
export const LEAD = "text-[17px] leading-snug text-[#C9C4B8]";
