// Keeping iPhones logged in. Two things there throw a login away, and someone
// who came in with an invite has no password to get back with:
//
// 1. Safari keeps a login saved by the page for a week at most, but one saved
//    by the server for over a year. The page gets a new one about once an hour
//    while it's open, so each time, the server is asked to save it again.
// 2. An app on the home screen starts with a copy of Safari's login. Once
//    they've both carried on from it, Supabase takes the older one for stolen
//    and logs both out. So the app swaps its copy for a login of its own, once.
//
// The other half is /api/keep-login.

import { askSite } from "@/lib/groups/ask-site";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isRunningStandalone } from "@/lib/standalone";

// Safari's storage isn't copied to the home screen, only its cookies, so a new
// app never has this.
const OWN_LOGIN = "pt_own_login";
const NEARLY_DUE_MS = 5 * 60_000;

/** Safari, and every browser on an iPhone. Nothing else does either of these. */
export function forgetsLogins(userAgent: string): boolean {
  return /AppleWebKit/.test(userAgent) && !/Chrome|Chromium|Android/.test(userAgent);
}

function needsItsOwn(): boolean {
  if (!isRunningStandalone()) return false;
  try {
    return localStorage.getItem(OWN_LOGIN) === null;
  } catch {
    return false; // with nowhere to note it's done, it would swap every time
  }
}

/** Set up once, when the browser's Supabase client is made. */
export function keepLoggedIn(sb: Pick<SupabaseClient, "auth">): void {
  if (!forgetsLogins(navigator.userAgent)) return;
  let last: string | undefined;
  let call: AbortController | undefined;
  sb.auth.onAuthStateChange((_event, session) => {
    // This also runs, with nothing new, whenever the app's brought back up.
    if (session?.access_token === last) return;
    last = session?.access_token;
    // A slow answer would bring back the login that's just been replaced, or ended.
    call?.abort();
    if (!session) return;
    // About to be replaced, so the next one will be saved instead.
    if ((session.expires_at ?? 0) * 1000 - Date.now() < NEARLY_DUE_MS) return;

    call = new AbortController();
    const own = needsItsOwn();
    askSite("/api/keep-login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ own }),
      signal: call.signal,
      keepalive: true,
    })
      .then((res) => {
        if (own && res.ok) localStorage.setItem(OWN_LOGIN, "1");
      })
      .catch(() => {}); // no signal: it's tried again next time the app's opened
  });
}
