import type { ReactNode } from "react";
import Link from "@/lib/groups/nav";
import { Brass } from "@/components/icons";

const TONES = { go: "text-[#7DFF62]", wait: "text-[#FF9F2E]", owe: "text-[#FF6F61]", plain: "text-[#C9C4B8]" } as const;
export type RowTone = keyof typeof TONES;

/** What every list in the app is made of: a brass picture, a name, a line about it, and what you can do. */
export const ROW = "flex w-full min-h-[66px] items-center gap-3.5 border-b border-white/[0.08] py-2.5 text-left transition-colors hover:bg-white/[0.03] disabled:opacity-45";

export function RowWords({ title, detail }: { title: ReactNode; detail?: ReactNode }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-[17px] font-bold leading-tight text-white">{title}</span>
      {detail && <span className="mt-0.5 block text-[15px] font-medium leading-snug text-[#C9C4B8]">{detail}</span>}
    </span>
  );
}

/** What's on the right: what a tap does, or where things stand. Always a word, never only a colour. */
export function RowEnd({ tone = "go", children }: { tone?: RowTone; children: ReactNode }) {
  return <span className={`shrink-0 text-[15px] font-semibold ${TONES[tone]}`}>{children}</span>;
}

export default function Row({
  icon,
  title,
  detail,
  end,
  tone,
  ...link
}: {
  /** A picture from public/icons/brass. */
  icon: string;
  title: ReactNode;
  detail?: ReactNode;
  end?: ReactNode;
  tone?: RowTone;
  href: string;
  id?: string;
  "aria-label"?: string;
  suppressHydrationWarning?: boolean;
}) {
  return (
    <Link {...link} className={ROW}>
      <Brass name={icon} size={27} />
      <RowWords title={title} detail={detail} />
      {end && <RowEnd tone={tone}>{end}</RowEnd>}
    </Link>
  );
}

/** A section's name, with the way to the rest of it on the right. */
export function Heading({ children, more }: { children: ReactNode; more?: { href: string; label: string } }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <h2 className="text-[19px] font-bold leading-tight text-white">{children}</h2>
      {more && (
        <Link href={more.href} className="inline-flex min-h-11 items-center text-[15px] font-semibold text-[#7DFF62]">
          {more.label}
        </Link>
      )}
    </div>
  );
}
