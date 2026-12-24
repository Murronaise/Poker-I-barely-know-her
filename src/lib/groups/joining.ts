// Starting, joining, handing over, leaving and closing a group: the rules both
// the phone and the server need, and what the database's refusals mean.
// The database makes the decisions (supabase/migrations/20270104_groups_screens.sql).

import { validatePlayerName } from "../validation";
import { isColour, isEmblem, type Look } from "./look";
import { checkChange, type SavedSettings } from "./settings";

const LETTERS = /^[2-9A-HJKMNP-TV-Z]{8}$/;

/** A code however it was typed or pasted, link and all. Null if it can't be one. */
export function tidyCode(typed: string | null | undefined): string | null {
  const raw = (typed ?? "").trim();
  const inLink = /\/join\/([^/?#\s]+)/i.exec(raw)?.[1];
  const code = (inLink ?? raw).toUpperCase().replace(/[^A-Z0-9]/g, "");
  return LETTERS.test(code) ? code : null;
}

/** K7QM4XRT as people read it out: K7QM 4XRT. */
export const showCode = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

/** Nobody's told more than this, and nothing's said about why the database minded. */
const SAYS: Record<string, [status: number, words: string]> = {
  code: [404, "That code doesn't open a group. Check it with whoever sent it."],
  "start-code": [403, "That code doesn't work, or it's been used. Ask for another."],
  name: [400, "Use 2 to 24 letters or numbers for your name."],
  taken: [409, "Somebody's already sitting there. Pick another name."],
  refused: [403, "The host said that isn't you. Pick another name."],
  gone: [409, "That's changed since you opened it. Refresh and try again."],
  full: [409, "That's as many people as a group can have."],
  closing: [409, "This group is closing, so nobody new can join."],
  host: [409, "You're the host. Ask somebody else to take over first."],
  money: [409, "You hold the group's money. A host needs to give it to somebody else first."],
  "their-money": [409, "They hold the group's money. Give it to somebody else in Group settings first."],
  "their-food": [409, "They pay for the food. Pick somebody else in Group settings first."],
  removed: [403, "A host took you out of this group. Type the name you had, and a host can let you back in."],
  "first-host": [400, "That doesn't work in this group."],
  "cohosts-first": [403, "This group has a co-host, so it's for them to ask."],
  claimed: [409, "Somebody's already asked to take over."],
  "still-here": [409, "The host said they're still here. You can ask again in two weeks."],
  "host-only": [403, "Only the host can do that."],
  "group-name": [400, "Type the group's name exactly as it's shown."],
  "first-group": [400, "This group can't be closed."],
};
export const whyNot = (no: string): [status: number, words: string] => SAYS[no] ?? [500, "That didn't work. Try again in a minute."];

export const MOST_PLAYERS = 40;

export type Start = { name: string; look: Look; settings: SavedSettings; host: string; players: string[]; code: string | null };

/** What somebody's asked to start, or what's wrong with it. */
export function checkStart(raw: unknown): { start: Start; wrong?: undefined } | { wrong: string } {
  const asked = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const checked = checkChange({ name: asked.name ?? "", venue: asked.venue, currency: asked.currency, days: asked.days, buyIn: asked.buyIn });
  if (checked.wrong !== undefined) return { wrong: checked.wrong };
  const { name, venue, currency, days, buyIn } = checked.change;
  // What the card says as they set it up. Group settings has the other way.
  const settings: SavedSettings = { venue, currency, days, buyIn, weeks: "every" };
  if (!isColour(asked.colour) || !isEmblem(asked.emblem)) return { wrong: "Pick a colour and an emblem." };
  const host = typeof asked.host === "string" ? asked.host.trim() : "";
  if (validatePlayerName(host)) return { wrong: "Type your own name: 2 to 24 letters or numbers." };
  const seen = new Set([host.toLowerCase()]);
  const players: string[] = [];
  for (const p of Array.isArray(asked.players) ? asked.players : []) {
    const player = typeof p === "string" ? p.trim() : "";
    if (validatePlayerName(player)) return { wrong: player ? `"${player.slice(0, 30)}" won't work as a name. Use 2 to 24 letters or numbers.` : "One of the names is empty." };
    if (seen.has(player.toLowerCase())) continue;
    seen.add(player.toLowerCase());
    players.push(player);
  }
  if (players.length > MOST_PLAYERS) return { wrong: `That's a lot of names. Start with ${MOST_PLAYERS} and add the rest after.` };
  return { start: { name: name!, look: { colour: asked.colour, emblem: asked.emblem }, settings, host, players, code: tidyCode(typeof asked.code === "string" ? asked.code : null) } };
}
