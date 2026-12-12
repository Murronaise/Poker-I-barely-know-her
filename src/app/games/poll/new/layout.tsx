import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";

export const metadata: Metadata = {
  title: "New Poll",
};

// Same pattern as /games/create — server-side admin gate so direct URL
// access doesn't work for non-admins.
export default async function NewPollLayout({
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
