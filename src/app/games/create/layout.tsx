import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";

export const metadata: Metadata = {
  title: "New Game",
};

// Server-side gate: even if a non-admin somehow opens /games/create, this
// layout runs first and redirects them. Hiding the button in the UI is not
// enough — direct URL access has to be blocked too.
export default async function GamesCreateLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();

  if (!user) {
    redirect("/login?message=login-required");
  }

  if (!(await isAdminDb(sb, user.email))) {
    redirect("/games?message=Admin+access+required.");
  }

  return <>{children}</>;
}
