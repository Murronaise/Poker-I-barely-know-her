"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isAdmin } from "@/lib/auth";

/**
 * Whether the signed-in user is an admin, for hiding admin-only UI from
 * players. `false` until resolved (and on the server), so admin controls
 * appear after hydration rather than flashing for everyone. UI only: every
 * admin route and mutation still checks on the server.
 */
export function useIsAdmin(): boolean {
  const [admin, setAdmin] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();

    const resolve = async (email?: string | null) => {
      if (!email) return false;
      if (isAdmin(email)) return true;
      const { data } = await sb
        .from("users")
        .select("is_admin")
        .eq("email", email)
        .maybeSingle();
      return data?.is_admin === true;
    };

    const { data } = sb.auth.onAuthStateChange((_event, session) => {
      const email = session?.user?.email;
      // Deferred: supabase-js can deadlock if the auth callback itself
      // awaits another Supabase call.
      setTimeout(() => {
        void resolve(email).then((result) => {
          if (!cancelled) setAdmin(result);
        });
      }, 0);
    });

    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, []);

  return admin;
}
