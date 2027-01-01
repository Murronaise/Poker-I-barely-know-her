import type { ReactNode } from "react";
import BackLink from "@/components/BackLink";
import { Brass } from "@/components/icons";
import { LEAD, TITLE } from "./GroupCard";

/** One of the host's pages. */
export default function PageFrame({ back, title, lead, icon, direct, children }: { back: [href: string, label: string]; title: string; lead?: ReactNode; /** A picture from public/icons/brass. */ icon?: string; /** See BackLink. */ direct?: boolean; children: ReactNode }) {
  return (
    <main className="flex-1 bg-[#070909] text-white md:min-h-0 md:overflow-auto">
      <div className="mx-auto w-full max-w-[520px] px-5 pb-12 pt-3">
        <BackLink fallbackHref={back[0]} fallbackLabel={back[1]} direct={direct} className="mb-3" />
        <div className={`flex items-center gap-3 ${lead ? "" : "mb-2"}`}>
          {icon && <Brass name={icon} size={30} />}
          <h1 className={`${TITLE} min-w-0 [overflow-wrap:anywhere]`}>{title}</h1>
        </div>
        {lead && <p className={`${LEAD} mb-3 mt-1.5`}>{lead}</p>}
        {children}
      </div>
    </main>
  );
}
