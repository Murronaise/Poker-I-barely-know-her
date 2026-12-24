// A player's card (name, picture, tagline) in any group but Toby's, whose cards
// are still in `players`. Elsewhere it's on their place in the group, and only
// the server can write that.
//
// SERVER ONLY.

import { escapeIlike } from "../sql-escape";
import type { Who } from "./who";

type Card = { avatar_url?: string | null; tagline?: string | null };
type Saved = { ok: true } | { ok: false; status: number; error: string };
const FAILED: Saved = { ok: false, status: 500, error: "That didn't save. Try again." };

/** Hosts only: somebody new. */
export async function addCard(who: Who, name: string, card: Card): Promise<Saved> {
  if (!who.isHost) return { ok: false, status: 403, error: "Only a host can add a player." };
  const { error } = await who.sb.from("group_members").insert({ display_name: name, ...card });
  if (!error) return { ok: true };
  // Taken, but maybe by somebody who's gone. Their nights come back with the name.
  if (error.code === "23505") {
    const back = await who.sb.from("group_members").update({ left_at: null, ...card }).ilike("display_name", escapeIlike(name)).is("user_id", null).not("left_at", "is", null).select("id");
    if (!back.error && back.data.length > 0) return { ok: true };
  }
  return error.code === "23505" ? { ok: false, status: 409, error: `The name "${name}" is already taken.` } : FAILED;
}

/** Your own card, or anyone's if you're a host. */
export async function changeCard(who: Who, name: string, card: Card): Promise<Saved> {
  const { data, error } = await who.sb.from("group_members").select("id").ilike("display_name", escapeIlike(name)).maybeSingle();
  if (error) return FAILED;
  if (!who.isHost && data?.id !== who.memberId) return { ok: false, status: 403, error: "You can only change your own." };
  if (!data) return { ok: false, status: 404, error: "We couldn't find that player." };
  const saved = await who.sb.from("group_members").update(card).eq("id", data.id);
  return saved.error ? FAILED : { ok: true };
}
