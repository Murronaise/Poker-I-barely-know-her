import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceClient } from "@/lib/supabase/service";
import { isAutomatedUserAgent, isLocalHost } from "@/lib/visit-filter";

const VISITOR_COOKIE = "pt_visitor_id";

// Skip noisy paths that aren't real navigation events. The admin dashboard
// reading itself shouldn't pollute the feed either.
const SKIP_PATH_PREFIXES = [
  "/api/",
  "/_next/",
  "/admin/visits",
];

export async function POST(request: Request) {
  let body: { path?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "bad json" }, { status: 400 });
  }

  const path = typeof body.path === "string" ? body.path : null;
  if (!path) {
    return NextResponse.json({ ok: false, error: "missing path" }, { status: 400 });
  }
  if (SKIP_PATH_PREFIXES.some((p) => path === p || path.startsWith(p))) {
    return NextResponse.json({ ok: true, skipped: true });
  }
  // Bots, link previews, headless and test browsers each look like a new
  // visitor, and local copies of the app share the live database. Neither is
  // a real person visiting the site (see lib/visit-filter.ts).
  if (
    isAutomatedUserAgent(request.headers.get("user-agent")) ||
    isLocalHost(request.headers.get("host"))
  ) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();

  // Pull player_name for signed-in users so the admin panel can render it
  // without an extra join.
  let playerName: string | null = null;
  if (user?.email) {
    const { data: profile } = await sb
      .from("users")
      .select("player_name")
      .eq("email", user.email)
      .maybeSingle();
    playerName = profile?.player_name ?? null;
  }

  // The middleware sets a uuid cookie on every request, so this should
  // always be populated. Fall back to a one-off uuid just in case.
  const cookieVal = request.headers.get("cookie") ?? "";
  const cookieMatch = cookieVal.match(new RegExp(`(?:^|; )${VISITOR_COOKIE}=([^;]+)`));
  const deviceId = cookieMatch?.[1] ?? null;
  const anonCookie = deviceId ?? crypto.randomUUID();

  // Signed-in visitors are keyed by user_id so the same person across two
  // browsers groups together; anon visitors are keyed by their cookie.
  const visitorKey = user ? `u:${user.id}` : `a:${anonCookie}`;

  const userAgent = request.headers.get("user-agent") ?? null;
  const referer = request.headers.get("referer") ?? null;

  // Inserts go through the service client: anon/authenticated clients can't
  // write to site_visits (visitor identity is derived server-side above).
  const { error } = await createSupabaseServiceClient().from("site_visits").insert({
    visitor_key: visitorKey,
    // Kept for signed-in visits too, so Site Activity can credit this
    // device's earlier anonymous visits to the person who signed in on it.
    device_id: deviceId,
    user_id: user?.id ?? null,
    email: user?.email ?? null,
    player_name: playerName,
    path,
    user_agent: userAgent?.slice(0, 500) ?? null,
    referer: referer?.slice(0, 500) ?? null,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
