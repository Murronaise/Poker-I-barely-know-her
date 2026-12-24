import type { ReactNode } from "react";
import BackLink from "@/components/BackLink";
import { LEAD, TITLE } from "./GroupCard";

/** The host's pages about the group. */
export default function PageFrame({ back, title, lead, children }: { back: [href: string, label: string]; title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <main className="relative flex-1 bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.09)_0%,_rgba(14,17,23,1)_60%)] px-4 py-5 text-[#FAFAFA] md:min-h-0 md:overflow-auto md:px-6 xl:px-12">
      <div className="mx-auto max-w-xl">
        <BackLink fallbackHref={back[0]} fallbackLabel={back[1]} className="mb-5" />
        <h1 className={`${TITLE} [overflow-wrap:anywhere]`}>{title}</h1>
        {lead && <p className={`${LEAD} mt-1.5`}>{lead}</p>}
        {children}
      </div>
    </main>
  );
}
