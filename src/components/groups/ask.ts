"use client";

// Asking the server to do something about a group, and saying plainly if it couldn't.

import { siteAddress } from "@/lib/groups/ask-site";
import { plainError } from "@/lib/plain-error";

export type Said<T> = ({ ok: true } & T) | { ok: false; error: string; no?: string };

async function send<T>(address: string, body?: object): Promise<Said<T>> {
  try {
    const res = await fetch(address, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" });
    const said = (await res.json().catch(() => null)) as Said<T> | null;
    if (res.ok && said?.ok) return said;
    return { ok: false, no: said && !said.ok ? said.no : undefined, error: plainError(said && !said.ok ? said.error : null, "That didn't work. Try again in a minute.") };
  } catch {
    return { ok: false, error: "That didn't work. Check your signal, then try again." };
  }
}

/** About no group in particular: starting, joining, which ones you're in. */
export const askApp = <T = object>(what: string, body?: object) => send<T>(`/api/groups/${what}`, body);
/** About the group whose page this is. */
export const askGroup = <T = object>(what: string, body?: object) => send<T>(siteAddress(`/api/groups/${what}`), body);
