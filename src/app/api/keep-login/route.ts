// Saves this phone's login again, from the server this time, so an iPhone keeps
// it. With { own: true } it's swapped for a separate login first. The reasons
// are in src/lib/keep-login.ts.

import { DEFAULT_COOKIE_OPTIONS } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { lookupIsAdminOrUnknown } from "@/lib/auth";
import { signInCode } from "@/lib/invites";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

// Long logins are split over "…-auth-token.0", ".1" and so on.
const LOGIN_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;

const reply = (status: number, ok: boolean) => NextResponse.json({ ok }, { status, headers: { "Cache-Control": "no-store" } });

/** The same login in the same cookies. Being set by the server is what makes them last. */
async function saveAgain(): Promise<void> {
  const jar = await cookies();
  for (const { name, value } of jar.getAll()) {
    if (LOGIN_COOKIE.test(name)) jar.set(name, value, DEFAULT_COOKIE_OPTIONS);
  }
}

/** False if they were left as they are: only a password logs in someone who runs the game. */
async function giveItsOwn(): Promise<boolean> {
  const sb = await createSupabaseServerClient();
  const { data } = await sb.auth.getUser();
  if (!data.user?.email) return false;
  const service = createSupabaseServiceClient();
  if ((await lookupIsAdminOrUnknown(service, data.user.email)) !== false) return false;
  const { error } = await sb.auth.verifyOtp({ type: "magiclink", token_hash: await signInCode(service, data.user.email) });
  if (error) throw error;
  return true;
}

export async function POST(req: NextRequest) {
  // Other sites can't send JSON here without the browser asking us first.
  if (!req.headers.get("content-type")?.startsWith("application/json")) return reply(415, false);
  const body = await req.json().catch(() => null);
  try {
    if (body?.own !== true || !(await giveItsOwn())) await saveAgain();
    return reply(200, true);
  } catch (err) {
    console.error("[keep-login] failed", err);
    return reply(500, false);
  }
}
