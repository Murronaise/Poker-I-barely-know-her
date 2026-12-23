"use client";

import { useEffect } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useRemembered } from "@/lib/use-remembered";
import { useSignedInUserCtx } from "./SignedInUserContext";

/** The signed-in user's linked player name (users.player_name), or null. */
export function useMyPlayerName(): string | null {
  const { user, loading } = useSignedInUserCtx();
  const [name, setName] = useRemembered<string | null>("my player name", null);

  useEffect(() => {
    // Wait for the shared identity resolve (SignedInUserProvider) instead of
    // calling getSignedInUser() ourselves — this hook now only owns the
    // users.player_name lookup.
    if (loading) return;
    let cancelled = false;
    const sb = createSupabaseBrowserClient();
    const load = async () => {
      try {
        const email = user?.email;
        if (!email) {
          if (!cancelled) setName(null);
          return;
        }
        const { data } = await sb.from("users").select("player_name").eq("email", email).maybeSingle();
        if (!cancelled) setName((data?.player_name as string | null | undefined) ?? null);
      } catch {
        if (!cancelled) setName(null);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [user?.email, loading, setName]);

  return name;
}
