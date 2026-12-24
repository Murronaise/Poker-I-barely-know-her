// Behind the QR code on the TV: "Is this your TV?". Only a host gets the
// question, and only saying yes connects anything, because phones open links by
// themselves to draw previews. A TV isn't anybody's until then, so a host of more
// than one group says which first.

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { inGroup } from "@/lib/groups/address";
import { groupsOf } from "@/lib/groups/joining-db";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseTvCode } from "@/lib/tv-code";
import AskTv from "./AskTv";
import TvMessage from "./TvMessage";
import WhichGroup from "./WhichGroup";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Put it on the TV",
  robots: { index: false, follow: false },
  referrer: "same-origin",
};

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ group?: string }> };

export default async function TvCodePage({ params, searchParams }: Props) {
  const [{ code }, { group }] = await Promise.all([params, searchParams]);
  const { data } = await (await createSupabaseServerClient()).auth.getUser();
  if (!data.user) redirect(`/login?next=${encodeURIComponent(`/tv/${code}`)}`);
  // The route that connects checks again.
  const hosted = (await groupsOf(data.user.id)).filter((g) => g.role !== "player");
  if (hosted.length === 0) return <TvMessage title="Only a host can put the game on the TV." />;

  const cards = parseTvCode(code);
  if (!cards) return <TvMessage title="Those aren't five cards. Scan the TV again." />;
  // Toby's group has the short address. It's asked for by name when there's a choice.
  const short = hosted.some((g) => g.code === null);
  if (short && (hosted.length === 1 || group === "first")) return <AskTv key={cards} cards={cards} />;
  if (hosted.length === 1) redirect(inGroup(hosted[0].code, `/tv/${cards}`));
  return <WhichGroup groups={hosted.map((g) => ({ name: g.name, href: g.code === null ? `/tv/${cards}?group=first` : inGroup(g.code, `/tv/${cards}`) }))} />;
}
