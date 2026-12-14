"use client";

// Resolve "who is signed in, and what's their player name" for pages outside
// Home's <SignedInUserProvider> (src/components/home/SignedInUserContext.tsx)
// — e.g. /games/<id>/watch and the live host board, neither of which are
// wrapped in it. Built the same way that provider does under the hood
// (getSignedInUser's local JWT check, then a `users` lookup by user_id), just
// without the shared-context dedup those pages don't need.
//
// This is for UI only ("show the compose form" vs "sign in to send a
// request") — every actual write is still re-checked server-side by RLS
// against the account's own on-record player_name (see
// supabase/migrations/20261214_chip_count_requests.sql), never trusting
// whatever this hook resolves client-side.

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "./supabase/client";
import { getSignedInUser } from "./supabase/current-user";

export type MyIdentity = { userId: string; playerName: string | null } | null;

/** `undefined` while resolving, then the identity (or `null` if signed out). */
export function useMyIdentity(): MyIdentity | undefined {
  const [identity, setIdentity] = useState<MyIdentity | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();

    const load = async () => {
      const me = await getSignedInUser(sb);
      if (!me) {
        if (!cancelled) setIdentity(null);
        return;
      }
      try {
        const { data } = await sb.from("users").select("player_name").eq("user_id", me.id).maybeSingle();
        if (!cancelled) {
          setIdentity({ userId: me.id, playerName: (data?.player_name as string | null | undefined) ?? null });
        }
      } catch {
        if (!cancelled) setIdentity({ userId: me.id, playerName: null });
      }
    };
    void load();

    const { data: authListener } = sb.auth.onAuthStateChange((event) => {
      if (event === "INITIAL_SESSION") return;
      void load();
    });

    return () => {
      cancelled = true;
      authListener?.subscription.unsubscribe();
    };
  }, []);

  return identity;
}
