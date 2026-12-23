"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { lookupIsAdmin } from "@/lib/auth";

// The last answer. The next page starts from it, so its admin buttons are there
// from the start instead of popping in and pushing the page down.
let known = false;
const listeners = new Set<() => void>();
const listen = (onChange: () => void) => {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
};

/**
 * Whether the signed-in user is an admin, for hiding admin-only UI from
 * players. `false` until first resolved (and on the server), so admin controls
 * appear after hydration rather than flashing for everyone. UI only: every
 * admin route and mutation still checks on the server.
 */
export function useIsAdmin(): boolean {
  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();

    const resolve = (email?: string | null) => lookupIsAdmin(sb, email);

    const { data } = sb.auth.onAuthStateChange((_event, session) => {
      const email = session?.user?.email;
      // Deferred: supabase-js can deadlock if the auth callback itself
      // awaits another Supabase call.
      setTimeout(() => {
        void resolve(email).then((result) => {
          if (cancelled) return;
          known = result;
          listeners.forEach((tell) => tell());
        });
      }, 0);
    });

    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, []);

  return useSyncExternalStore(listen, () => known, () => false);
}
