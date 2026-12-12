"use client";

// Admin hub status line: how many accounts have game alerts (push
// notifications) turned on, expandable to the per-player list (F1). Data
// comes from the server component in AdminHomeCards.tsx (AlertsSection).

import { useState } from "react";
import { Bell, ChevronDown } from "lucide-react";

export type AlertsPlayerView = { name: string; on: boolean };

export default function AlertsStatusCard({
  onCount,
  totalCount,
  players,
}: {
  onCount: number;
  totalCount: number;
  players: AlertsPlayerView[];
}) {
  const [open, setOpen] = useState(false);

  return (
    <section className="mb-8 animate-fade-up rounded-2xl p-4 bg-white/5 backdrop-blur-xl border border-white/10">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 min-h-11"
      >
        <span className="flex items-center gap-2 text-sm font-bold text-white/80">
          <Bell size={16} className="text-[#39FF14] shrink-0" aria-hidden="true" />
          Alerts on:{" "}
          <span className="text-[#39FF14] tabular-nums">
            {onCount} of {totalCount}
          </span>{" "}
          players
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          className={`text-white/40 transition-transform shrink-0 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="mt-3 pt-3 border-t border-white/10 space-y-2">
          {players.length === 0 ? (
            <p className="text-sm text-white/40">No accounts yet.</p>
          ) : (
            players.map((p) => (
              <div key={p.name} className="flex items-center justify-between text-sm">
                <span className="text-white/70">{p.name}</span>
                <span
                  className={`text-[10px] font-black uppercase tracking-widest ${
                    p.on ? "text-[#39FF14]" : "text-white/30"
                  }`}
                >
                  {p.on ? "On" : "Off"}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
