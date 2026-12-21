"use client";

// Collapsed-by-default raw visit log for Site Activity (backlog G4). The
// page's real use is "who hasn't opened the app lately" (see page.tsx's
// per-person list above this) — this is only here for the occasional "what
// was actually hit, and from what" debugging session, so it starts closed
// and never dominates the page.

import { useState } from "react";
import { ChevronDown, ListTree } from "lucide-react";

export type RawVisitRow = {
  id: string;
  label: string;
  path: string;
  visitedAtIso: string;
};

function formatAbsolute(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) {
    return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function RawVisitLog({ visits }: { visits: RawVisitRow[] }) {
  const [open, setOpen] = useState(false);

  return (
    <section className="rounded-2xl bg-white/[0.03] border border-white/10 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="group w-full flex items-center justify-between gap-3 min-h-11 px-4 py-3 bg-black/20 hover:bg-black/30 transition-colors"
      >
        <span className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/40 group-hover:text-white/60 transition-colors">
          <ListTree size={14} className="shrink-0" aria-hidden="true" />
          Raw visit log · debug
          <span className="tabular-nums text-white/30 normal-case tracking-normal">(last {visits.length})</span>
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`text-white/30 group-hover:text-white/60 transition-[transform,color] shrink-0 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="border-t border-white/10">
          {visits.length === 0 ? (
            <p className="px-4 py-6 text-center font-mono text-xs font-bold uppercase tracking-[0.2em] text-white/40">
              No visits recorded yet
            </p>
          ) : (
            <div className="divide-y divide-white/5 max-h-96 overflow-auto font-mono">
              {visits.map((v) => (
                <div key={v.id} className="grid grid-cols-12 gap-3 px-4 py-2 items-center text-[11px]">
                  <div className="col-span-4 min-w-0 truncate font-sans text-xs text-white/70">{v.label}</div>
                  <div className="col-span-5 min-w-0 truncate text-cyan-300/60">{v.path}</div>
                  <div className="col-span-3 text-right tabular-nums text-white/40">
                    {formatAbsolute(v.visitedAtIso)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
