// Behind the QR code on the TV: "Is this your TV?". Only a host gets the
// question, and only saying yes connects anything, because phones open links by
// themselves to draw previews.

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAdminDb } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseTvCode } from "@/lib/tv-code";
import AskTv from "./AskTv";
import TvMessage from "./TvMessage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Put it on the TV",
  robots: { index: false, follow: false },
  referrer: "same-origin",
};

export default async function TvCodePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const sb = await createSupabaseServerClient();
  const { data } = await sb.auth.getUser();
  if (!data.user) redirect(`/login?next=${encodeURIComponent(`/tv/${code}`)}`);
  // The route that connects checks again.
  if (!(await isAdminDb(sb, data.user.email))) return <TvMessage title="Only a host can put the game on the TV." />;

  const cards = parseTvCode(code);
  if (!cards) return <TvMessage title="Those aren't five cards. Scan the TV again." />;
  return <AskTv key={cards} cards={cards} />;
}
