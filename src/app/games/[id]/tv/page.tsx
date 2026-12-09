"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import TvScreen from "@/components/TvBoard";
import { useIsMounted } from "@/lib/use-hydration";

// Big-screen view of a running game. See components/TvBoard.tsx.
function TvPageInner() {
  const params = useParams<{ id?: string | string[] }>();
  const search = useSearchParams();
  const mounted = useIsMounted();
  const raw = params?.id;
  const gameId = typeof raw === "string" ? raw : Array.isArray(raw) ? (raw[0] ?? "") : "";
  const k = search.get("k");
  if (!mounted || !gameId) return null;
  return <TvScreen gameId={gameId} k={k && k.length > 0 ? k : null} />;
}

export default function TvPage() {
  return (
    <Suspense fallback={null}>
      <TvPageInner />
    </Suspense>
  );
}
