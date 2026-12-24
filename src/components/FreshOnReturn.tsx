"use client";

import { useRouter } from "@/lib/groups/nav";
import { clearGameStoreCache } from "@/lib/game-store";
import { useComeBack } from "@/lib/use-come-back";

// Pages that come ready-made from the server, so they can be brought up to date without losing your place.
// The live table, the watch page and Polls keep themselves up to date.
const PAGES = /^\/$|^\/(games|leaderboards|players|rivals|stats)\/?$|^\/(profile|recap)\//;

/** Brings the page up to date when somebody comes back to the app after a while. Draws nothing. */
export default function FreshOnReturn() {
  const router = useRouter();
  useComeBack(() => {
    clearGameStoreCache();
    if (PAGES.test(window.location.pathname)) router.refresh();
  });
  return null;
}
