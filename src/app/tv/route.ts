// The page a TV opens in its own browser and then keeps. Nobody logs in here:
// it shows nothing about the group until a host connects it (api/tv/screen).

import { tvPage } from "@/lib/tv-page";
import { TV_VERSION } from "@/lib/tv-version";

export const dynamic = "force-dynamic";

export function GET() {
  return new Response(tvPage(TV_VERSION), {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
