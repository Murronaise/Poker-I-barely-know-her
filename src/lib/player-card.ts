"use client";

// Saving a player's card from the phone, wherever this group's cards are kept.

import type { SupabaseClient } from "@supabase/supabase-js";
import { askSite } from "./groups/ask-site";
import { codeHere } from "./groups/here";

/** The problem, or null if it saved. */
type Problem = { code?: string; message: string } | null;

async function ask(method: "POST" | "PUT", name: string, avatarUrl: string | null): Promise<Problem> {
  const res = await askSite("/api/players/card", { method, headers: { "content-type": "application/json" }, body: JSON.stringify({ name, avatarUrl }) });
  if (res.ok) return null;
  const said = (await res.json().catch(() => null)) as { error?: string } | null;
  return { code: res.status === 409 ? "23505" : undefined, message: said?.error ?? "That didn't save. Try again." };
}

export async function addPlayerCard(sb: SupabaseClient, name: string, avatarUrl: string | null): Promise<Problem> {
  if (codeHere() !== null) return ask("POST", name, avatarUrl);
  return (await sb.from("players").insert([{ name, avatar_url: avatarUrl }])).error;
}

export async function savePlayerPhoto(sb: SupabaseClient, name: string, avatarUrl: string): Promise<Problem> {
  if (codeHere() !== null) return ask("PUT", name, avatarUrl);
  return (await sb.from("players").upsert({ name, avatar_url: avatarUrl }, { onConflict: "name" })).error;
}
