// Payment-handle helpers used by the account-page form and the history-page
// settlement renderer. Two providers are supported today (Monzo, PayPal);
// adding another is a matter of dropping in another entry in PROVIDERS plus
// a column on `users`.
//
// We persist only the user's handle (no URL) — the renderer reconstructs the
// link with the right host + amount on demand. That keeps the data tidy and
// lets us add an amount parameter later without re-saving anyone's row.

import type { SupabaseClient } from "@supabase/supabase-js";
import { settingsHere } from "./groups/settings";

export type PaymentProvider = "monzo" | "paypal";

export type PaymentHandles = {
  monzo: string | null;
  paypal: string | null;
};

export const EMPTY_PAYMENT_HANDLES: PaymentHandles = {
  monzo: null,
  paypal: null,
};

/**
 * Visible display name for the provider — used in button labels, tooltips,
 * and the account-page form. Kept tiny so it works on mobile chips.
 */
export const PROVIDER_LABEL: Record<PaymentProvider, string> = {
  monzo: "Monzo",
  paypal: "PayPal",
};

/**
 * Theme colour per provider — matches each brand approximately while still
 * fitting the dark/neon aesthetic. Used by the settlement chips.
 */
export const PROVIDER_ACCENT: Record<PaymentProvider, string> = {
  monzo: "from-rose-500/30 to-orange-400/30 border-orange-400/40 text-orange-300 hover:bg-orange-400/15",
  paypal: "from-blue-500/30 to-blue-300/30 border-blue-400/40 text-blue-300 hover:bg-blue-400/15",
};

const HANDLE_REGEX = /^[A-Za-z0-9._-]{1,48}$/;

// The addresses each one's own Share button gives out, up to the person's name.
const LINK_START: Record<PaymentProvider, RegExp> = {
  monzo: /^(?:https?:\/\/)?(?:www\.)?monzo\.me\//i,
  paypal: /^(?:https?:\/\/)?(?:www\.)?(?:paypal\.me|paypal\.com(?:\/[a-z]{2})?\/paypalme)\//i,
};

/**
 * The bare name out of whatever got pasted in: "@sam", or a whole link with an
 * amount or a country on the end. Null when it's empty, isn't a name, or is a
 * link to somewhere else, such as the other provider.
 */
export function normaliseHandle(input: string | null | undefined, provider?: PaymentProvider): string | null {
  const pasted = input?.trim();
  if (!pasted) return null;
  const starts = provider ? [LINK_START[provider]] : Object.values(LINK_START);
  const link = starts.find((start) => start.test(pasted));
  const name = (link ? pasted.replace(link, "").replace(/[/?#].*$/, "") : pasted.replace(/\/+$/, "")).replace(/^@/, "");
  if (!HANDLE_REGEX.test(name)) return null;
  // Half a link, like "monzo.me" with nobody after it.
  if (/^(?:www\.)?(?:monzo|paypal)\.(?:me|com)$/i.test(name)) return null;
  return name;
}

/**
 * Build the deep-link URL for a given provider/handle/amount. Returns null
 * if the handle isn't set or fails validation — callers should hide the
 * button rather than show a broken link.
 *
 * `amountPence` is optional; when present the URL pre-fills the amount on
 * the provider's payment screen so the payer doesn't have to retype it.
 */
export function buildPaymentLink(
  provider: PaymentProvider,
  handle: string | null,
  amountPence?: number,
): string | null {
  const cleaned = normaliseHandle(handle, provider);
  if (!cleaned || !canUse(provider)) return null;
  const amount = amountPence && amountPence > 0 ? (amountPence / 100).toFixed(2) : null;
  switch (provider) {
    case "monzo":
      // Monzo.me uses the same `/handle/amount` form.
      return amount
        ? `https://monzo.me/${cleaned}/${amount}`
        : `https://monzo.me/${cleaned}`;
    case "paypal":
      // PayPal.me requires a currency suffix.
      return amount
        ? `https://paypal.me/${cleaned}/${amount}${settingsHere().currency}`
        : `https://paypal.me/${cleaned}`;
  }
}

/** "Check your Monzo.", when we know which one the host opened. Nothing otherwise: it could've been a bank transfer. */
export function whereToLook(via: unknown): string {
  return via === "monzo" || via === "paypal" ? ` Check your ${PROVIDER_LABEL[via]}.` : "";
}

/** Monzo links only take pounds. */
export const canUse = (provider: PaymentProvider) => provider !== "monzo" || settingsHere().currency === "GBP";

/** Provider keys present + valid in a handles object. */
export function activeProviders(handles: PaymentHandles): PaymentProvider[] {
  const out: PaymentProvider[] = [];
  if (canUse("monzo") && normaliseHandle(handles.monzo, "monzo")) out.push("monzo");
  if (normaliseHandle(handles.paypal, "paypal")) out.push("paypal");
  return out;
}

/**
 * Bulk-fetch the payment handles for the named players. Used by the
 * history page to decorate each settlement row with deep-link buttons
 * for the receiver. Players without a registered account simply don't
 * appear in the map — the caller treats their absence as "no links".
 *
 * Reads the public `user_directory` view, which only exposes payment handles
 * for admin accounts (everyone else's come back null). Admin viewers pass
 * `viewerIsAdmin` to read `users` directly and see every player's handles.
 */
export async function loadPaymentHandlesForPlayers(
  client: SupabaseClient,
  playerNames: string[],
  viewerIsAdmin = false,
): Promise<Map<string, PaymentHandles>> {
  const out = new Map<string, PaymentHandles>();
  if (playerNames.length === 0) return out;
  try {
    const { data } = await client
      .from(viewerIsAdmin ? "users" : "user_directory")
      .select("player_name, monzo_handle, paypal_handle")
      .in(
        "player_name",
        // Case-insensitive lookup is enforced by the lower(player_name) unique
        // index — but `in` is exact. We over-fetch in lowercase and match
        // back below, which is good enough for the small rosters this app
        // sees and avoids per-name round-trips.
        playerNames,
      );
    (data ?? []).forEach((row: {
      player_name: string;
      monzo_handle: string | null;
      paypal_handle: string | null;
    }) => {
      out.set(row.player_name.toLowerCase(), {
        monzo: row.monzo_handle,
        paypal: row.paypal_handle,
      });
    });
  } catch {
    // Migration may not be applied yet — fail safe to an empty map so the
    // settlement section just renders without deep-link buttons rather
    // than crashing.
  }
  return out;
}

export function getHandlesFor(
  map: Map<string, PaymentHandles>,
  playerName: string,
): PaymentHandles {
  return map.get(playerName.toLowerCase()) ?? EMPTY_PAYMENT_HANDLES;
}
