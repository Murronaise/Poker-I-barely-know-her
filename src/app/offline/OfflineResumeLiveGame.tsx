"use client";

// If a live game was saved before the connection dropped, offer a direct
// way back into it instead of leaving the player stuck on this page with
// only "Try again" / "Dashboard". Reads the localStorage-backed mirror from
// src/lib/offline-resume.ts (not live-game-store's sessionStorage copy,
// which a full app relaunch on a standalone iPhone PWA can lose).
//
// Renders nothing until the effect has run, matching OfflineAutoRetry's own
// pattern — this page is explicitly static/server-rendered (see page.tsx's
// top comment), so this component must stay invisible until it actually has
// something to show, rather than ever flashing a wrong/empty state before
// hydration.

import { useSyncExternalStore } from "react";
import { CircleCheck } from "lucide-react";
import { isTableOnPhone } from "@/lib/no-signal";
import { getOfflineResumeGameIdIfFresh } from "@/lib/offline-resume";

const noopSubscribe = () => () => {};
const serverSnapshot = () => null;

export default function OfflineResumeLiveGame() {
  // useSyncExternalStore (not useState-in-an-effect) so the pre-hydration
  // render and the SSR snapshot both stay `null` — this page is
  // static/server-rendered on purpose, so this component must render
  // nothing until the client has actually checked localStorage.
  const gameId = useSyncExternalStore(
    noopSubscribe,
    getOfflineResumeGameIdIfFresh,
    serverSnapshot,
  );

  const canStart = useSyncExternalStore(noopSubscribe, isTableOnPhone, () => false);

  // No table to go back to, but a host's phone can start one without signal.
  if (!gameId) {
    return canStart ? (
      <div className="mt-5 flex flex-col gap-2">
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full load, so the phone's kept copy answers */}
        <a
          href="/games/create"
          className="w-full inline-flex min-h-12 items-center justify-center gap-2 px-6 py-3 bg-[#39FF14] text-black font-black [text-shadow:none] rounded-2xl hover:shadow-[0_0_30px_rgba(57,255,20,0.4)] transition-all"
        >
          Start a game anyway
        </a>
        <p className="text-sm text-white/65">It runs on your phone, and saves when you&apos;re back online.</p>
      </div>
    ) : null;
  }

  return (
    <div className="flex flex-col gap-3 mt-5">
      <div className="rounded-2xl bg-[#39FF14]/10 border border-[#39FF14]/30 p-4 text-left flex items-center gap-3">
        <div className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-[#39FF14]/15 shrink-0">
          <CircleCheck size={16} className="text-[#39FF14]" aria-hidden="true" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-white">Your live game is still running</p>
          <p className="text-xs text-white/60">It&apos;s saved, right where you left it.</p>
        </div>
      </div>

      <a
        href={`/games/${gameId}`}
        className="w-full inline-flex min-h-12 items-center justify-center gap-2 px-6 py-3 bg-[#39FF14] text-black font-black [text-shadow:none] rounded-2xl hover:shadow-[0_0_30px_rgba(57,255,20,0.4)] transition-all"
      >
        Resume live game
      </a>
    </div>
  );
}
