import type { ReactNode } from "react";
import { Brass, ChevronDown } from "@/components/icons";
import { ROW, RowEnd, RowWords, type RowTone } from "./Row";

/** A row that opens to show what's in it. */
export default function Fold({ icon, title, detail, end, tone, open, id, children }: { icon: string; title: ReactNode; detail?: ReactNode; end?: ReactNode; tone?: RowTone; /** Starts open. */ open?: boolean; id?: string; children: ReactNode }) {
  return (
    <details id={id} open={open} className="group scroll-mt-24">
      <summary className={`${ROW} cursor-pointer list-none group-open:border-transparent [&::-webkit-details-marker]:hidden`}>
        <Brass name={icon} size={27} />
        <RowWords title={title} detail={detail} />
        {end && <RowEnd tone={tone}>{end}</RowEnd>}
        <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-white/60 transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-b border-white/[0.08] pb-6 pt-1">{children}</div>
    </details>
  );
}
