// Session info + logout ticket — split out of page.tsx (pure relocation, no
// behavior change). Purely presentational: `onLogout` is the exact same
// `handleLogout` from page.tsx (unregisterThisBrowser + supabase.auth.signOut
// + router push/refresh), just passed down instead of called inline.

import { LogOut } from "lucide-react";
import { FoilEdge } from "./cardChrome";

export default function SessionCard({
  memberSince,
  onLogout,
}: {
  memberSince: string;
  onLogout: () => void;
}) {
  return (
    <div className="relative mt-6 rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10">
      <FoilEdge />
      <div className="flex flex-col sm:flex-row sm:items-stretch">
        <div className="flex-1 p-5">
          <h2 className="text-base md:text-lg font-black uppercase tracking-tight mb-4">Session</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#39FF14]/[0.06] border border-[#39FF14]/20 px-3 py-2.5">
              <p className="text-[10px] font-black text-white/45 uppercase tracking-widest mb-1">Status</p>
              <p className="inline-flex items-center gap-1.5 text-sm text-[#39FF14] font-bold">
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-[#39FF14] shadow-[0_0_6px_rgba(57,255,20,0.9)]" />
                Active
              </p>
            </div>
            <div className="rounded-xl bg-black/30 border border-white/5 px-3 py-2.5">
              <p className="text-[10px] font-black text-white/45 uppercase tracking-widest mb-1">Member Since</p>
              <p className="text-sm text-white/80 font-semibold">{memberSince}</p>
            </div>
          </div>
        </div>
        {/* Stub. Perforation runs across on phones, down on wider screens. */}
        <div className="relative flex items-center justify-center p-5 pt-4 sm:pt-5 border-t sm:border-t-0 sm:border-l border-dashed border-white/15 sm:w-44">
          <span aria-hidden="true" className="absolute -top-2 -left-2 sm:-left-2 w-4 h-4 rounded-full bg-[#0E1117] border border-white/10" />
          <span aria-hidden="true" className="absolute -top-2 -right-2 sm:right-auto sm:top-auto sm:-bottom-2 sm:-left-2 w-4 h-4 rounded-full bg-[#0E1117] border border-white/10" />
          <button
            onClick={onLogout}
            className="w-full min-h-11 bg-red-500/15 hover:bg-red-500/25 border border-red-500/50 text-red-400 font-black uppercase tracking-widest text-sm py-3 rounded-xl hover:shadow-[0_0_18px_rgba(239,68,68,0.3)] transition-[background-color,box-shadow] flex items-center justify-center gap-2"
          >
            <LogOut size={16} aria-hidden="true" />
            Logout
          </button>
        </div>
      </div>
    </div>
  );
}
