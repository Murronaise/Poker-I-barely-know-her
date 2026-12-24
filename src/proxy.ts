import { type NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

import { codeIn, GROUP_HEADER, withoutGroup } from "@/lib/groups/address";

const VISITOR_COOKIE = "pt_visitor_id";
// 1 year — enough that we can recognise an anon visitor across separate
// browsing sessions (which is the whole point of the cookie).
const VISITOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export async function proxy(request: NextRequest) {
  // Which group an action is for comes from its address, never from what the
  // caller says: /g/<code>/api/… is the same action as /api/…, for that group.
  // Being allowed is still checked by the action itself (src/lib/groups/who.ts).
  const headers = new Headers(request.headers);
  headers.delete(GROUP_HEADER);
  const code = codeIn(request.nextUrl.pathname);
  const path = withoutGroup(request.nextUrl.pathname);
  let response: NextResponse;
  if (code && path.startsWith("/api/")) {
    headers.set(GROUP_HEADER, code);
    const to = request.nextUrl.clone();
    to.pathname = path;
    response = NextResponse.rewrite(to, { request: { headers } });
  } else {
    response = NextResponse.next({ request: { headers } });
  }

  // Stable per-browser identifier for anonymous visitor tracking. Signed-in
  // requests prefer the auth user_id, but every visitor (anon or not) gets a
  // cookie so we never lose track if they sign in/out mid-session.
  if (!request.cookies.get(VISITOR_COOKIE)?.value) {
    response.cookies.set(VISITOR_COOKIE, crypto.randomUUID(), {
      maxAge: VISITOR_COOKIE_MAX_AGE,
      sameSite: "lax",
      // The /api/track-visit route reads the cookie from the request header
      // server-side, so JS access is unnecessary. Keep it httpOnly so XSS
      // can't read or spoof the visitor identifier.
      httpOnly: true,
      path: "/",
    });
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Refreshes an expiring session and writes the new cookies. getClaims()
  // verifies the JWT locally against the project's (cached) signing keys, so
  // unlike getUser() it doesn't make a round trip to Supabase Auth on every
  // page, RSC prefetch and API request. It falls back to the network itself
  // when the token can't be verified locally.
  await supabase.auth.getClaims();

  return response;
}

export const config = {
  matcher: [
    // Skip static files too: sounds, the service worker and the web manifest
    // never need the session or a visitor cookie. Nor do the TV's page, what it
    // asks every couple of seconds, and its files: a TV never logs in. The page
    // behind its QR code (/tv/<code>) does.
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|sounds/|tv$|api/tv/screen$|tv-art/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp3)$).*)",
  ],
};
