"use client";

import { toast } from "sonner";
import { useEffect } from "react";
import { useParams, useSelectedLayoutSegment } from "next/navigation";
import { useRouter } from "@/lib/groups/nav";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { lookupIsAdminOrUnknown } from "@/lib/auth";

// Mounted by app/games/[id]/layout.tsx. A signed-in player who isn't the
// admin can't host (live_games writes are admin-only), so opening the host
// screen at /games/<id> sends them to the read-only watch page instead.
// Signed-out visitors are left alone: the host screen still works on a
// device-only basis, as before.
export default function SpectatorRedirect() {
  const segment = useSelectedLayoutSegment();
  const params = useParams<{ id?: string | string[] }>();
  const router = useRouter();
  const raw = params?.id;
  const gameId = typeof raw === "string" ? raw : Array.isArray(raw) ? (raw[0] ?? "") : "";

  useEffect(() => {
    // Only the host page itself (no child segment such as /watch).
    if (segment !== null || !gameId) return;
    let cancelled = false;
    const client = createSupabaseBrowserClient();
    void (async () => {
      try {
        const { data } = await client.auth.getSession();
        const user = data.session?.user;
        if (!user || cancelled) return;
        // Only on a clear "no". With no signal it can't tell, and a host mustn't lose their table.
        const admin = await lookupIsAdminOrUnknown(client, user.email);
        if (admin !== false || cancelled) return;
        // Anything the host's table said on the way past isn't meant for them.
        toast.dismiss();
        router.replace(`/games/${encodeURIComponent(gameId)}/watch`);
      } catch {
        // Can't tell: leave the page as it is.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [segment, gameId, router]);

  return null;
}
