// Collapsed-by-default raw visit log for Site Activity (backlog G4). The
// page's real use is "who hasn't opened the app lately" (see page.tsx's
// per-person list above this) — this is only here for the occasional "what
// was actually hit, and from what" debugging session, so it starts closed
// and never dominates the page.

import Fold from "@/components/vault/Fold";
import { clockTime, dayAndTime, gameDateKey } from "@/lib/format";

export type RawVisitRow = {
  id: string;
  label: string;
  path: string;
  visitedAtIso: string;
};

function formatAbsolute(iso: string): string {
  return gameDateKey(new Date(iso)) === gameDateKey(new Date()) ? clockTime(iso) : dayAndTime(iso);
}

export default function RawVisitLog({ visits }: { visits: RawVisitRow[] }) {
  return (
    <Fold icon="list" title="Every visit" detail={`The last ${visits.length}, and which page`}>
      {visits.length === 0 && <p className="text-[15px] text-[#C9C4B8]">No visits recorded yet</p>}
      <ul className="max-h-96 overflow-auto">
        {visits.map((v) => (
          <li key={v.id} className="grid grid-cols-[1fr_1.3fr_auto] gap-3 py-1.5 text-[14px]">
            <span className="truncate">{v.label}</span>
            <span className="truncate text-[#E8C98F]">{v.path}</span>
            <span className="tabular-nums text-[#C9C4B8]">{formatAbsolute(v.visitedAtIso)}</span>
          </li>
        ))}
      </ul>
    </Fold>
  );
}
