// Log out, and how long they've been a member. `onLogout` is page.tsx's `handleLogout`.

import { LogOut } from "lucide-react";
import { FoilEdge } from "./cardChrome";

export default function SessionCard({ memberSince, onLogout }: { memberSince: string; onLogout: () => void }) {
  return (
    <div className="relative mt-6 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-4">
      <FoilEdge />
      <p className="text-sm text-white/70">
        Member since
        <span className="block text-base font-bold text-white">{memberSince}</span>
      </p>
      <button
        type="button"
        onClick={onLogout}
        className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-red-500/50 bg-red-500/15 px-5 text-sm font-black uppercase tracking-widest text-red-400 transition-[background-color,box-shadow] hover:bg-red-500/25 hover:shadow-[0_0_18px_rgba(239,68,68,0.3)]"
      >
        <LogOut size={16} aria-hidden="true" />
        Log out
      </button>
    </div>
  );
}
