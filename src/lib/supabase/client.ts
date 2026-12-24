import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchHere } from "@/lib/groups/here";
import { keepLoggedIn } from "@/lib/keep-login";

let browserClient: SupabaseClient | undefined;

export function createSupabaseBrowserClient(): SupabaseClient {
  if (browserClient) return browserClient;

  browserClient = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { fetch: fetchHere() } }, // Only the group whose page this is.
  );

  // Not while the server's drawing the page.
  if (typeof window !== "undefined") keepLoggedIn(browserClient);

  return browserClient;
}
