// Viewer permission checks for the profile page: whether the signed-in viewer
// owns this profile and/or is an admin, used to gate the avatar upload, tagline
// editor and admin-only links on the player card.

import { useEffect } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSignedInUser } from "@/lib/supabase/current-user";
import { useIsAdmin } from "@/lib/use-is-admin";
import { useRemembered } from "@/lib/use-remembered";

export function useViewerPermissions(ownerUserId: string | null) {
  const [myId, setMyId] = useRemembered<string | null>("my id", null);
  const iAmAdmin = useIsAdmin();

  useEffect(() => {
    let cancelled = false;
    void getSignedInUser(createSupabaseBrowserClient()).then((me) => {
      if (!cancelled) setMyId(me?.id ?? null);
    });
    return () => { cancelled = true; };
  }, [setMyId]);

  // "(You)" = it's the logged-in viewer's own profile. `canEdit` gates the
  // avatar upload + frame controls so randoms can't overwrite someone else's
  // picture (only the owner of the linked account or an admin should be able
  // to change it). `iAmAdmin` separately gates admin-only entry points (e.g.
  // Site Activity).
  const isMine = Boolean(ownerUserId && myId === ownerUserId);
  return { isMine, canEdit: isMine || iAmAdmin, iAmAdmin };
}
