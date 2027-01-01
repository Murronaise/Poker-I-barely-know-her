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
import { CircleCheck } from "@/components/icons";
import { GO } from "@/components/vault/kit";
import { siteAddress } from "@/lib/groups/ask-site";
import { isTableOnPhone } from "@/lib/no-signal";
import { getOfflineResumePath } from "@/lib/offline-resume";

const noopSubscribe = () => () => {};
const serverSnapshot = () => null;

export default function OfflineResumeLiveGame() {
  // useSyncExternalStore (not useState-in-an-effect) so the pre-hydration
  // render and the SSR snapshot both stay `null` — this page is
  // static/server-rendered on purpose, so this component must render
  // nothing until the client has actually checked localStorage.
  const table = useSyncExternalStore(
    noopSubscribe,
    getOfflineResumePath,
    serverSnapshot,
  );

  const canStart = useSyncExternalStore(noopSubscribe, isTableOnPhone, () => false);

  // No table to go back to, but a host's phone can start one without signal.
  if (!table) {
    return canStart ? (
      <div className="mt-5 flex flex-col gap-2">
        {/* A full load, so the phone's kept copy answers. */}
        <a
          href={siteAddress("/games/create")}
          className={`${GO} w-full [text-shadow:none]`}
        >
          Start a game anyway
        </a>
        <p className="text-[15px] leading-snug text-[#C9C4B8]">It runs on your phone, and saves when you&apos;re back online.</p>
      </div>
    ) : null;
  }

  return (
    <div className="flex flex-col gap-3 mt-5">
      <div className="flex items-center gap-3 border-y border-[#59636B]/60 py-3 text-left">
        <CircleCheck size={28} className="shrink-0 text-[#7DFF62]" aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <p className="text-[17px] font-bold leading-tight text-white">Your live game is still running</p>
          <p className="text-[15px] leading-snug text-[#C9C4B8]">It&apos;s saved, right where you left it.</p>
        </div>
      </div>

      <a
        href={table}
        className={`${GO} w-full [text-shadow:none]`}
      >
        Resume live game
      </a>
    </div>
  );
}
