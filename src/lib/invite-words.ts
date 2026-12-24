// What invites say, in WhatsApp and in the app. Pure, so both the server and
// the browser can use it.

import { gameDateKey } from "./format";

export type InviteState = "ready" | "used" | "expired" | "cancelled";

/** An invite's own page. Its address lets someone in, so it's never written down anywhere. */
export const isInvitePath = (pathname: string) => pathname.startsWith("/in/");
/** The same text with any invite's or group's code taken out, for logs and alerts. */
export const hideInviteCodes = (text: string) => text.replace(/\/(in|join|g)\/[\w-]+/g, "/$1/(hidden)");

/** The code in a pasted link, or in the whole message it came in. */
export const inviteCodeIn = (text: string): string | null => /\/in\/([\w-]{22})(?![\w-])/.exec(text)?.[1] ?? null;

/** The WhatsApp message, ready to send. */
export function inviteMessage(name: string, nights: number, hasAccount: boolean, url: string, group: string | null = null): string {
  const already = hasAccount ? "" : nights === 1 ? " Your first night's already on it." : nights > 1 ? ` Your ${nights} nights are already on it.` : "";
  const where = group ?? "Poker Tracker";
  const intro = hasAccount ? `here's a new way into ${where}.` : `this is your way into ${where}.`;
  return `${name}, ${intro}${already} It's just for you, so don't pass it on.\n\n${url}`;
}

/** The line under the headline, on the card and in WhatsApp's preview. */
export function inviteTeaser(nights: number, hasAccount: boolean): string {
  if (hasAccount) return "Here's your way back in.";
  if (nights === 0) return "There's a seat with your name on it.";
  return nights === 1 ? "Your first night's already on here." : `Your ${nights} nights are already on here.`;
}

const dayNumber = (d: Date) => Date.parse(gameDateKey(d)) / 86_400_000;

/** "Sent yesterday · 6 days left", counting UK calendar days. */
export function inviteNote(sentAt: string, expiresAt: string, now: Date): string {
  const today = dayNumber(now);
  const ago = today - dayNumber(new Date(sentAt));
  const left = dayNumber(new Date(expiresAt)) - today;
  const sent = ago <= 0 ? "Sent today" : ago === 1 ? "Sent yesterday" : `Sent ${ago} days ago`;
  return `${sent} · ${left <= 0 ? "runs out today" : left === 1 ? "1 day left" : `${left} days left`}`;
}

/** What a link that won't work says. `null` = we've never heard of it. */
export function deadInvite(state: Exclude<InviteState, "ready"> | null): { title: string; text: string } {
  switch (state) {
    case "used":
      return { title: "This card's been played", text: "Each link only works once. If you need back in, ask whoever sent it for a new one." };
    case "expired":
      return { title: "This card's run out", text: "Links last a week. Ask whoever sent it for a new one." };
    case "cancelled":
      return { title: "There's a newer card", text: "You've been sent another link since this one. Look for the latest message." };
    default:
      return { title: "We don't know this card", text: "Check you've got the whole link, or ask whoever sent it for a new one." };
  }
}
