import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Add Player",
};

// Server-side gate: only admins can add players to the shared roster (the
// players-table RLS policy enforces the same rule on writes). Hiding the
// button isn't enough, so a direct visit to /players/new is redirected too.
export default async function NewPlayerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const sb = await createSupabaseServerClient();
  const {
    data: { user },
  } = await sb.auth.getUser();

  if (!user) {
    redirect("/login?message=Please+log+in+to+add+players.");
  }
  if (!(await isAdminDb(sb, user.email))) {
    redirect("/players?message=Admin+access+required.");
  }

  return <>{children}</>;
}
