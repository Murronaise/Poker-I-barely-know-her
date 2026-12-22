// Players who came in with an invite have no email of their own, but Supabase
// needs one, so they get a made-up one. Nothing is ever sent to it, and nobody
// can own an address on this domain.

export const NO_EMAIL_DOMAIN = "players.poker-i-barely-know-her.vercel.app";

/** True for one of the made-up addresses. Never show these to anyone. */
export function hasNoRealEmail(email: string | null | undefined): boolean {
  return !!email && email.toLowerCase().endsWith(`@${NO_EMAIL_DOMAIN}`);
}
