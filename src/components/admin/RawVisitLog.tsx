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
    <section className="rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 min-h-11 px-4 py-3"
      >
        <span className="flex items-center gap-2 text-sm font-bold text-white/70">
          <ListTree size={16} className="text-white/40 shrink-0" aria-hidden="true" />
          Raw visit log
          <span className="text-white/50 font-normal">(last {visits.length})</span>
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`text-white/40 transition-transform shrink-0 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="border-t border-white/10">
          {visits.length === 0 ? (
            <p className="text-sm text-white/40 px-4 py-6 text-center">No visits recorded yet.</p>
          ) : (
            <div className="divide-y divide-white/5 max-h-96 overflow-auto">
              {visits.map((v) => (
                <div key={v.id} className="grid grid-cols-12 gap-3 px-4 py-2.5 items-center text-xs">
                  <div className="col-span-4 min-w-0 truncate text-white/70">{v.label}</div>
                  <div className="col-span-5 min-w-0 truncate font-mono text-white/50">{v.path}</div>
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
