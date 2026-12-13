import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, RotateCw, WifiOff } from "lucide-react";
import OfflineAutoRetry from "./OfflineAutoRetry";
import OfflineResumeLiveGame from "./OfflineResumeLiveGame";

// Branded "no connection" screen. public/sw.js precaches this page (and the
// CSS / JS / fonts it references) at install time and serves it whenever a
// page load fails for lack of network, so a flaky game-night connection
// never lands on the browser's own error page.
//
// Static on purpose: no data fetching, and entrance animations are plain CSS
// (not Framer `initial` states) so the card is still visible if the page is
// shown before, or without, hydration.

export const metadata: Metadata = {
  title: "Offline",
  robots: { index: false, follow: false },
};

export default function OfflinePage() {
  return (
    <main className="flex-1 min-h-0 flex items-center justify-center px-4 sm:px-6 py-10 bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.08)_0%,_rgba(14,17,23,1)_60%)] overflow-auto">
      <OfflineAutoRetry />

      <div className="animate-fade-up relative max-w-lg w-full text-center overflow-hidden bg-white/5 backdrop-blur-xl border border-white/10 rounded-3xl p-8 sm:p-10 shadow-[0_0_50px_rgba(0,0,0,0.5)]">
        {/* Neon hairline across the top of the card */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#39FF14]/70 to-transparent"
        />

        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[#39FF14]/10 border border-[#39FF14]/25 mb-6 animate-pulse-glow">
          <WifiOff size={28} className="text-[#39FF14]" aria-hidden="true" />
        </div>

        <p className="text-[10px] md:text-xs font-black tracking-widest uppercase text-[#39FF14] mb-2">
          No signal at the table
        </p>
        <h1 className="text-4xl md:text-5xl font-black tracking-tighter text-shimmer mb-3">
          You’re offline
        </h1>
        <p className="text-base md:text-lg text-white/50 mb-8">
          The dealer can’t reach the server right now. Check your Wi‑Fi or
          mobile data. This page reloads by itself once you’re back online.
        </p>

        <OfflineResumeLiveGame />

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
          {/* A plain link to the current URL (not a JS button) so retrying
              works even if the app's scripts never loaded. */}
          <a
            href=""
            className="inline-flex min-h-11 items-center justify-center gap-2 px-6 py-3 bg-[#39FF14]/10 border border-[#39FF14]/40 text-[#39FF14] font-black tracking-widest uppercase rounded-2xl hover:bg-[#39FF14]/20 hover:shadow-[0_0_30px_rgba(57,255,20,0.3)] transition-all"
          >
            <RotateCw size={18} aria-hidden="true" />
            Try again
          </a>
          <Link
            href="/"
            className="inline-flex min-h-11 items-center justify-center gap-2 px-6 py-3 bg-white/5 border border-white/10 text-white/70 font-black tracking-widest uppercase rounded-2xl hover:text-white hover:bg-white/10 transition-all"
          >
            <ChevronLeft size={18} aria-hidden="true" />
            Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
