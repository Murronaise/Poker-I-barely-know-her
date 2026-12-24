// A group's own addresses: /g/<code>/stats is /stats, for that group. Toby's
// group keeps the short ones. Pure, so the proxy, the server and the phone all
// agree on it.

/** How the proxy tells an action which group's address it was asked at. */
export const GROUP_HEADER = "x-poker-group";

const CODE = /^[A-Za-z0-9_-]{8,64}$/;
const IN_GROUP = /^\/g\/([^/?#]*)(?=[/?#]|$)/;
/**
 * Pages about one group. The rest (logging in, What's New, the app's own inbox) are the same
 * whichever you're in. So is a TV's link: nobody's logged in on a TV, and its key says which night.
 */
const GROUP_PAGE = /^\/(?!games\/[^/?#]+\/tv(?=[/?#]|$)|admin\/(?:feedback|visits|starters)(?=[/?#]|$))(games|stats|leaderboards|rivals|players|profile|recap|admin|account|api|tv(?=\/[^/?#]))(?=[/?#]|$)|^\/(?=[?#]|$)/;

/** Whether a short address is about a group, or the same for everybody. */
export const isGroupPage = (path: string): boolean => GROUP_PAGE.test(path);

export const isGroupCode = (code: string | null | undefined): code is string => !!code && CODE.test(code);

/** The group an address is for, or null for Toby's. */
export function codeIn(path: string): string | null {
  const code = IN_GROUP.exec(path)?.[1];
  return isGroupCode(code) ? code : null;
}

/** The address as it'd be without a group: what the page is, whoever's it is. */
export function withoutGroup(path: string): string {
  if (!codeIn(path)) return path;
  const rest = path.replace(IN_GROUP, "");
  return rest.startsWith("/") ? rest : `/${rest}`;
}

/** Where a link should go from inside a group. Other sites, other groups and personal pages are left alone. */
export function inGroup(code: string | null, href: string): string {
  if (!code || !GROUP_PAGE.test(href)) return href;
  return `/g/${code}${href.replace(/^\/(?=[?#]|$)/, "")}`;
}
