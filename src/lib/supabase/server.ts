import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { loginFetch } from "@/lib/groups/here";
import { GROUP_ONE } from "@/lib/groups/wall";

/** The database by the login of whoever's asking, kept to one group: Toby's unless told otherwise. */
export async function createSupabaseServerClient(groupId: string = GROUP_ONE) {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { fetch: loginFetch(async () => groupId) },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have middleware refreshing
            // user sessions.
          }
        },
      },
    }
  );
}
