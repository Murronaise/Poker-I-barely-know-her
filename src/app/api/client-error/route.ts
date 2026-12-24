// POST /api/client-error — backlog 4.3 ("Error alerts... instead of finding
// out by accident"). The app's error boundaries (src/app/error.tsx,
// src/app/global-error.tsx) call this best-effort when a page crashes for a
// player, so an admin gets the same push alert a failed cron job already
// sends (src/lib/admin-alert.ts) instead of only a console.error nobody
// reads.
//
// No auth: any visitor can hit an error boundary, signed in or not. So the
// payload is capped, and src/lib/client-error-limit.ts limits how many reports
// reach a phone. Every report is logged. Never throws back to the caller.

import { NextRequest, NextResponse } from "next/server";
import { alertAdmins } from "@/lib/admin-alert";
import { mayAlertCrash } from "@/lib/client-error-limit";
import { codeIn, withoutGroup } from "@/lib/groups/address";
import { hideInviteCodes } from "@/lib/invite-words";
import { createSupabaseServiceClient } from "@/lib/supabase/service";

export const dynamic = "force-dynamic";

const MAX_LEN = 300;
const truncate = (s: string) => (s.length > MAX_LEN ? `${s.slice(0, MAX_LEN)}…` : s);

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const { message, path, digest } =
    body && typeof body === "object"
      ? (body as { message?: unknown; path?: unknown; digest?: unknown })
      : {};

  const safeMessage = typeof message === "string" && message ? truncate(message) : "(no message)";
  const safePath = typeof path === "string" && path.startsWith("/") ? truncate(path) : "(unknown page)";
  // Next.js hides a server error's real message in production; the digest is
  // what finds it in the server logs.
  const safeDigest = typeof digest === "string" && /^[\w@;:.-]{1,64}$/.test(digest) ? digest : null;
  // In another group, which page is enough to go on. Whose it was, or which night, isn't ours to know.
  const where = codeIn(safePath) ? `${withoutGroup(safePath).split("/", 2).join("/")} in another group` : safePath;
  const report = hideInviteCodes(`${where}: ${safeMessage}${safeDigest ? ` (ref ${safeDigest})` : ""}`);
  console.error("[client-error]", JSON.stringify(report));

  try {
    const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
    if (await mayAlertCrash(createSupabaseServiceClient(), day, safeDigest ?? safeMessage)) {
      await alertAdmins("A page crashed", report);
    }
  } catch (err) {
    console.error("[client-error] admin alert failed", err);
  }

  // Always 204: this is a fire-and-forget beacon, not something the caller
  // should branch on or retry.
  return new NextResponse(null, { status: 204 });
}
