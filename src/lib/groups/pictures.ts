// The pictures people share (/api/share/…). Toby's group's are open to anyone
// with the link, the way they always were, so chat apps can show them. Another
// group's are drawn for its own members only, and never kept by the network.
//
// SERVER ONLY.

import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "../supabase";
import { GROUP_HEADER } from "./address";
import { withGroup } from "./now";
import { GROUP_ONE } from "./service";
import { requireMember } from "./who";

type Draw<C> = (sb: SupabaseClient, req: Request, ctx: C, groupId: string) => Promise<Response>;

/** Wrap a picture's GET in this. `sb` only ever sees the one group. */
export function groupPicture<C = unknown>(draw: Draw<C>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    if (!req.headers.has(GROUP_HEADER)) return withGroup(GROUP_ONE, () => draw(supabase, req, ctx, GROUP_ONE));
    const who = await requireMember();
    if (who.no) return who.no;
    const drawn = await draw(who.sb, req, ctx, who.group.id);
    const headers = new Headers(drawn.headers);
    headers.set("Cache-Control", "private, no-store");
    return new Response(drawn.body, { status: drawn.status, headers });
  };
}
