"use client";

// Home page (D5): resolve "who is signed in" ONCE for the whole page and
// share it, instead of each personal-bits component (stats strip, balance
// chip, next-game hero, admin ledger) independently calling
// getSignedInUser() and separately subscribing to
// supabase.auth.onAuthStateChange. That redundancy was the real cost —
// getSignedInUser() itself is already cheap (verifies the session JWT
// locally, see src/lib/supabase/current-user.ts) — but four separate
// promise chains resolving at slightly different times made the personal
// bits of Home pop in staggered instead of together, and four auth-state
// subscriptions did the same job four times over.
//
// Shape is deliberately generic ({ user, loading }), not Home-specific, so
// it can be reused by other call sites later without this change guessing
// their needs.
//
// Mirrors the INITIAL_SESSION dedup NavBar.tsx already does (see its
// useEffect around `supabase.auth.onAuthStateChange`): the initial resolve
// handles whatever session we started with, so the listener skips the
// INITIAL_SESSION event to avoid resolving it twice.

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSignedInUser, type SignedInUser } from "@/lib/supabase/current-user";
import { useRemembered } from "@/lib/use-remembered";

export type SignedInUserState = {
  user: SignedInUser | null;
  loading: boolean;
};

const SignedInUserContext = createContext<SignedInUserState | undefined>(undefined);

export function SignedInUserProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useRemembered<SignedInUserState>("signed-in user", { user: null, loading: true });

  useEffect(() => {
    let cancelled = false;
    const sb = createSupabaseBrowserClient();

    const init = async () => {
      const me = await getSignedInUser(sb);
      if (!cancelled) setState({ user: me, loading: false });
    };
    void init();

    const { data: authListener } = sb.auth.onAuthStateChange((event, session) => {
      // init() above already handled the session we started with; reacting
      // to INITIAL_SESSION too would resolve it twice (same fix as NavBar.tsx).
      if (event === "INITIAL_SESSION") return;
      const next = session?.user
        ? { id: session.user.id, email: session.user.email ?? undefined }
        : null;
      setState({ user: next, loading: false });
    });

    return () => {
      cancelled = true;
      authListener?.subscription.unsubscribe();
    };
  }, [setState]);

  return <SignedInUserContext.Provider value={state}>{children}</SignedInUserContext.Provider>;
}

/** Reads the signed-in user resolved once by the nearest `SignedInUserProvider`. */
export function useSignedInUserCtx(): SignedInUserState {
  const ctx = useContext(SignedInUserContext);
  if (ctx === undefined) {
    throw new Error("useSignedInUserCtx() must be used within a <SignedInUserProvider>");
  }
  return ctx;
}
