"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSignedInUser } from "@/lib/supabase/current-user";

/** The signed-in user's linked player name (users.player_name), or null. */
export function useMyPlayerName(): string | null {
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();
    const load = async () => {
      try {
        const me = await getSignedInUser(sb);
        if (!me?.email) {
          if (!cancelled) setName(null);
          return;
        }
        const { data } = await sb
          .from("users")
          .select("player_name")
          .eq("email", me.email)
          .maybeSingle();
        if (!cancelled) setName((data?.player_name as string | null | undefined) ?? null);
      } catch {
        if (!cancelled) setName(null);
      }
    };
    void load();
    const { data: auth } = sb.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") setTimeout(() => void load(), 0);
    });
    return () => {
      cancelled = true;
      auth.subscription.unsubscribe();
    };
  }, []);

  return name;
}
