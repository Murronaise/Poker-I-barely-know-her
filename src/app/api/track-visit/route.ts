import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { GROUP_HEADER } from "@/lib/groups/address";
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

// Every top-level route this app actually serves a page at (one entry per
// `src/app/<name>/` folder with a page.tsx), plus the root. A submitted path
// whose first segment isn't in this list isn't a real destination in the
// app — fabricated, not just mistyped. Add a new entry here whenever a new
// top-level route ships (src/app/<name>/page.tsx). All but /in/<code>, a
// player's invite: its address lets someone in, so it must never be stored.
const KNOWN_TOP_LEVEL_ROUTES = [
  "account",
  "admin",
  "changelog",
  "forgot-password",
  "games",
  "how-it-works",
  "install",
  "leaderboards",
  "login",
  "offline",
  "players",
  "privacy",
  "profile",
  "recap",
  "reset-password",
  "rivals",
  "rsvp",
  "signup",
  "stats",
];

// Characters that never appear in a real link inside this app: HTML/
// attribute-injection characters, raw control characters, and path
// traversal sequences. A path containing any of these is obviously
// fabricated, not a real navigation.
const SUSPICIOUS_PATH_PATTERN = /[<>"'`\x00-\x1f\x7f]|\.\./;

/** True when `path` starts with "/" plus one of our real top-level routes. */
function isKnownAppPath(path: string): boolean {
  if (path === "/") return true;
  const firstSegment = path.slice(1).split("/")[0];
  return KNOWN_TOP_LEVEL_ROUTES.includes(firstSegment);
}

// Best-effort per-instance throttle: 60 requests/minute per IP.
const THROTTLE_MAX = 60;
const THROTTLE_WINDOW_MS = 60_000;
const hits = new Map<string, { count: number; reset: number }>();

function overLimit(ip: string): boolean {
  const now = Date.now();
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  }
  const e = hits.get(ip);
  if (!e || e.reset <= now) {
    hits.set(ip, { count: 1, reset: now + THROTTLE_WINDOW_MS });
    return false;
  }
  e.count += 1;
  return e.count > THROTTLE_MAX;
}

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  if (overLimit(ip)) return new Response(null, { status: 204 });

  let body: { path?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "bad json" }, { status: 400 });
  }

  const path = typeof body.path === "string" ? body.path : null;
  if (
    !path ||
    !path.startsWith("/") ||
    path.length > 300 ||
    SUSPICIOUS_PATH_PATTERN.test(path)
  ) {
    return NextResponse.json({ ok: false, error: "invalid path" }, { status: 400 });
  }
  if (SKIP_PATH_PREFIXES.some((p) => path === p || path.startsWith(p))) {
    return NextResponse.json({ ok: true, skipped: true });
  }
  // Not a real page in this app — someone (or something) POSTing a made-up
  // path. Reject rather than silently skip, same as the other format checks
  // above, so this never counts as a "visit".
  if (!isKnownAppPath(path)) {
    return NextResponse.json({ ok: false, error: "unknown route" }, { status: 400 });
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

  // The visits page is Toby's, and what people do in another group isn't theirs to see.
  if (request.headers.get(GROUP_HEADER)) return NextResponse.json({ ok: true, skipped: true });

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
  const deviceId = cookieMatch?.[1]?.slice(0, 100) ?? null;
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
    user_agent: userAgent?.slice(0, 300) ?? null,
    referer: referer?.slice(0, 300) ?? null,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
