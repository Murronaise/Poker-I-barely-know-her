// Shared web push (VAPID) settings, safe for client and server.
//
// The public key is public by design (browsers need it to subscribe), so it's
// hardcoded as a fallback: the site keeps working even if the
// NEXT_PUBLIC_VAPID_PUBLIC_KEY env var isn't set in Vercel. The matching
// PRIVATE key lives only in the server env var VAPID_PRIVATE_KEY.
//
// If you ever rotate the keys, every existing subscription stops working and
// people need to tap "Turn on notifications" again.

export const VAPID_PUBLIC_KEY =
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ??
  "BFUgaNTFS4vL0_dhP2fbKamDxLdjPYjqUDj4HpWiXGsCopZocjPtVJDZNi_LAk9rMLBlsQQbN5RzIg-A9y0lli8";

/** Contact identifier push services see; a URL keeps personal emails out of it. */
export const VAPID_SUBJECT = "https://poker-i-barely-know-her.vercel.app";
