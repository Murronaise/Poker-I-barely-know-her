// Which group the phone is in, and its database client's own wall.
//
// The page's address says which (address.ts); its id comes with the page, once
// the server's let you in (src/app/g/[code]/layout.tsx). The database still has
// the final say on what a login can reach. This is so that somebody in two
// groups never sees one mixed into the other.

import { codeIn } from "./address";
import { groupFetch, GROUP_ONE, PEOPLE_VIEWS } from "./wall";

const ids = new Map<string, string>();
const waiting = new Map<string, ((id: string) => void)[]>();

/** The bar at the top can ask before the page has arrived. */
const PATIENCE_MS = 8_000;

export const codeHere = (): string | null => codeIn(typeof window === "undefined" ? "/" : (window.location?.pathname ?? "/"));

export function groupIs(code: string, id: string): void {
  ids.set(code, id);
  waiting.get(code)?.forEach((tell) => tell(id));
  waiting.delete(code);
}

/** The id of the group this page is for, or null if the page never came: it isn't there, or isn't yours. */
export function idHere(patience = PATIENCE_MS): Promise<string | null> {
  const code = codeHere();
  if (!code) return Promise.resolve(GROUP_ONE);
  const known = ids.get(code);
  if (known) return Promise.resolve(known);
  return new Promise((done) => {
    waiting.set(code, [...(waiting.get(code) ?? []), done]);
    setTimeout(() => done(null), patience);
  });
}

/**
 * Your own phone's alerts, and the plans on What's New: the same whichever group
 * you're in. And "did I play that night?", which goes by the night's own group.
 */
const PERSONAL_FUNCTIONS = new Set(["register_web_push", "unregister_web_push", "coming_up", "is_player_in_game"]);

/** The app's own, not any group's. The database lets only the app's owner read them. */
const THE_APPS_OWN = new Set(["feedback", "site_visits", "cron_runs"]);

/**
 * For reading your own login (`.setHeader(...OWN_LOGIN)`), which is there even if
 * you're not in this group. Otherwise `users` means the group's people. It must
 * say whose: a host's login can read more than their own.
 */
export const OWN_LOGIN = ["x-own-login", "yes"] as const;

/**
 * A `fetch` for a Supabase client that goes by somebody's own login (or none),
 * kept to one group. The server's all-seeing client has the stricter groupFetch.
 */
export function loginFetch(group: () => Promise<string | null>, send: typeof fetch = (...args) => fetch(...args)): typeof fetch {
  return async (input, init) => {
    const name = /\/rest\/v1\/(rpc\/)?([a-z_]+)/.exec(typeof input === "string" ? input : input instanceof URL ? input.pathname : input.url);
    // Logging in and photos aren't a group's.
    if (!name || (name[1] && PERSONAL_FUNCTIONS.has(name[2]))) return send(input, init);
    if (!name[1] && THE_APPS_OWN.has(name[2])) return send(input, init);
    const reading = /^(GET|HEAD)$/i.test(init?.method ?? "GET");
    // Your name, photo and alert choices are yours to change.
    if (name[2] in PEOPLE_VIEWS && !reading) return send(input, init);
    const headers = new Headers(init?.headers);
    if (reading && name[2] === "users" && headers.has(OWN_LOGIN[0])) {
      headers.delete(OWN_LOGIN[0]); // For here only: the database would turn it away.
      if (/[?&](user_id|email)=eq\./.test(String(input))) return send(input, { ...init, headers });
    }
    // Asked now, not once it's sent: you may have moved on by then.
    const id = await group();
    if (!id) return new Response(JSON.stringify({ code: "GROUP_WALL", message: "This group's page isn't here." }), { status: 403, headers: { "content-type": "application/json" } });
    return groupFetch(id, send)(input, init);
  };
}

/** The phone's: the group whose page this is. On the server it's Toby's, for the pictures links show. */
export const fetchHere = (send?: typeof fetch, patience?: number) => loginFetch(() => idHere(patience), send);
