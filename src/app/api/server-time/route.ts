import { NextResponse } from "next/server";

// Trivial time source for clients whose own device clock may not be
// reliably synced (cheap smart-TV / streaming-stick browsers in particular
// — see src/lib/use-server-synced-now.ts for why this matters and how the
// response is used). No auth, no DB: just the server's own wall clock.
export async function GET() {
  return NextResponse.json({ now: Date.now() }, { headers: { "Cache-Control": "no-store" } });
}
