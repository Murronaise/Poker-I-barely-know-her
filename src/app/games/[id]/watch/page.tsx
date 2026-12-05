"use client";

import { useParams } from "next/navigation";
import LiveSpectatorBoard from "@/components/LiveSpectatorBoard";
import { useIsMounted } from "@/lib/use-hydration";

// Read-only "watch the game" view for players who aren't hosting. The host's
// screen stays at /games/<id>; this page only reads the cloud copy.
export default function WatchLiveGamePage() {
  const params = useParams<{ id?: string | string[] }>();
  const raw = params?.id;
  const gameId = typeof raw === "string" ? raw : Array.isArray(raw) ? (raw[0] ?? "") : "";
  const mounted = useIsMounted();
  if (!mounted || !gameId) return <div className="flex-1" />;
  return <LiveSpectatorBoard key={gameId} gameId={gameId} />;
}
