"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { usePathname } from "@/lib/groups/nav";
import { useIsMounted } from "@/lib/use-hydration";
import LiveGameBootstrap from "./_live/LiveGameBootstrap";
import LoadingSession from "./_live/LoadingSession";

// The host's live game screen. The pieces live in ./_live:
//  - LiveGameBootstrap: picks the starting snapshot (local / cloud / URL)
//    and owns the cloud autosave and conflict prompts.
//  - LiveGameBoard: the timer, player table, actions and dialogs.

function ActiveGameContent() {
  const routeParams = useParams<{ id?: string }>();
  // The address first: with no signal, one kept copy of this page stands in for
  // every game, and its own idea of the id is the copy's (public/sw.js).
  const inAddress = usePathname()?.match(/^\/games\/([^/]+)\/?$/)?.[1];
  const gameId = inAddress ? decodeURIComponent(inAddress) : (routeParams?.id ?? "");
  // sessionStorage and the cloud only exist in the browser, so resolve the
  // starting snapshot after hydration. Rendering it during SSR would make
  // the server and client trees disagree on a refresh mid-game.
  const isMounted = useIsMounted();
  if (!isMounted || !gameId) return <LoadingSession />;
  return <LiveGameBootstrap key={gameId} gameId={gameId} />;
}

export default function ActiveGamePage() {
  return (
    <Suspense fallback={<LoadingSession />}>
      <ActiveGameContent />
    </Suspense>
  );
}
