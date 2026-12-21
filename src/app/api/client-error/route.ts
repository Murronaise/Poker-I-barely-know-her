// POST /api/client-error — backlog 4.3 ("Error alerts... instead of finding
// out by accident"). The app's error boundaries (src/app/error.tsx,
// src/app/global-error.tsx) call this best-effort when a page crashes for a
// player, so an admin gets the same push alert a failed cron job already
// sends (src/lib/admin-alert.ts) instead of only a console.error nobody
// reads.
//
// No auth — any visitor can hit an error boundary, signed in or not. Kept
// deliberately simple for a private, low-traffic app: payload is capped and
// truncated, and the two error-boundary callers de-dupe repeats themselves
// (sessionStorage) before ever sending a request, so a reload loop doesn't
// spam an admin's phone. Never throws back to the caller.

import { NextRequest, NextResponse } from "next/server";
import { alertAdmins } from "@/lib/admin-alert";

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
  const { message, path } =
    body && typeof body === "object" ? (body as { message?: unknown; path?: unknown }) : {};

  const safeMessage = typeof message === "string" && message ? truncate(message) : "(no message)";
  const safePath = typeof path === "string" && path.startsWith("/") ? truncate(path) : "(unknown page)";

  try {
    await alertAdmins("A page crashed", `${safePath}: ${safeMessage}`);
  } catch (err) {
    console.error("[client-error] admin alert failed", err);
  }

  // Always 204: this is a fire-and-forget beacon, not something the caller
  // should branch on or retry.
  return new NextResponse(null, { status: 204 });
}
