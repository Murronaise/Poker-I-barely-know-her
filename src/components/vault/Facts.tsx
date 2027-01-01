import type { ReactNode } from "react";
import Link from "@/lib/groups/nav";

export type Fact = {
  name: string;
  value: ReactNode;
  /** Green for up, red for down. The value always has a sign or a word as well. */
  tone?: "up" | "down";
  /** A short line under the name. */
  note?: ReactNode;
  /** What a tap opens. */
  href?: string;
};

const TONE = { up: "text-[#7DFF62]", down: "text-[#FF6F61]" };
const LINE = "flex min-h-[46px] items-center justify-between gap-2.5 border-b border-white/[0.08] py-1.5";

/** Names on the left, figures on the right, two to a row where there's room. */
export default function Facts({ facts }: { facts: Fact[] }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fit,minmax(158px,1fr))] gap-x-5">
      {facts.map((f) => {
        const inside = (
          <>
            <span className="min-w-0">
              <span className="block text-[14.5px] leading-tight text-[#C9C4B8]">{f.name}</span>
              {f.note && <span className={`block text-[13px] leading-tight ${f.href ? "font-semibold text-[#7DFF62]" : "text-[#C9C4B8]"}`}>{f.note}</span>}
            </span>
            <span className={`shrink-0 text-right text-[17px] font-bold leading-tight ${f.tone ? TONE[f.tone] : ""}`}>{f.value}</span>
          </>
        );
        return (
          <li key={f.name}>
            {f.href ? (
              <Link href={f.href} className={LINE}>
                {inside}
              </Link>
            ) : (
              <div className={LINE}>{inside}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
