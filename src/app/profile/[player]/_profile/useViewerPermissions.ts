// Viewer permission checks for the profile page — split out of
// ProfileClient.tsx. Pure relocation: whether the signed-in viewer owns this
// profile and/or is an admin, used to gate the avatar upload, tagline editor
// and admin-only links on the player card.

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getSignedInUser } from "@/lib/supabase/current-user";
import { lookupIsAdmin } from "@/lib/auth";

export function useViewerPermissions(ownerUserId: string | null) {
  // "(You)" = it's the logged-in viewer's own profile. `canEdit` gates the
  // avatar upload + frame controls so randoms can't overwrite someone else's
  // picture (only the owner of the linked account or an admin should be able
  // to change it). `iAmAdmin` separately gates admin-only entry points (e.g.
  // Site Activity).
  const [isMine, setIsMine] = useState(false);
  const [canEdit, setCanEdit] = useState(false);
  const [iAmAdmin, setIAmAdmin] = useState(false);

  // Personal checks: whether the viewer owns this profile and whether they
  // are admin (admins keep edit rights for moderation). Uses the SSR-aware
  // browser client so the cookie-stored session is visible.
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const sb = createSupabaseBrowserClient();
      const me = await getSignedInUser(sb);
      if (cancelled) return;
      const myId = me?.id ?? null;
      const myEmail = me?.email ?? null;
      const mine = Boolean(ownerUserId && myId && ownerUserId === myId);
      setIsMine(mine);

      // Admin check: the users.is_admin flag on the viewer's own row, read
      // with the signed-in (cookie) client (the plain `supabase` client is
      // anonymous and can't see the users table).
      const admin = await lookupIsAdmin(sb, myEmail);
      if (cancelled) return;
      setCanEdit(mine || admin);
      setIAmAdmin(admin);
    };
    check();
    return () => { cancelled = true; };
  }, [ownerUserId]);

  return { isMine, canEdit, iAmAdmin };
}
