// POST /api/account/delete
//
// Self-service "Delete my account" (backlog F8). Deletes the CALLER's own
// auth account — the id comes only from the caller's own cookie-based
// session (`createSupabaseServerClient().auth.getUser()`), never from the
// request body, so this route can never be used to delete anyone else's
// account even by a buggy or malicious client. There is deliberately no
// request body at all.
//
// Auth: requires a signed-in user. The decision logic (admin-self-delete
// block, the actual deleteUser call, and graceful handling of the known
// polls.created_by DB bug) lives in src/lib/delete-account.ts so it can be
// unit-tested with a mocked Supabase client.
//
// Game history is untouched by this — see src/lib/delete-account.ts for why.

import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { NEXT_GAME_TAG } from "@/lib/shared-data-tag";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { deleteOwnAccount } from "@/lib/delete-account";

export const dynamic = "force-dynamic";

export async function POST() {
  const userClient = await createSupabaseServerClient();
  const { data: authData } = await userClient.auth.getUser();
  const user = authData.user;

  if (!user) {
    return NextResponse.json({ ok: false, error: "unauthorised" }, { status: 401 });
  }

  const serviceClient = createSupabaseServiceClient();
  const result = await deleteOwnAccount(serviceClient, { id: user.id, email: user.email });

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }

  // Their votes went with the account.
  revalidateTag(NEXT_GAME_TAG, { expire: 0 });
  return NextResponse.json({ ok: true });
}
