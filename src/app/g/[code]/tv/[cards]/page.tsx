// "Is this your TV?" for this group. People get here from /tv/<cards>, the address on the TV.

import AskTv from "@/app/tv/[code]/AskTv";
import TvMessage from "@/app/tv/[code]/TvMessage";
import { groupPage, hostPage } from "@/lib/groups/page";
import { drawForGroup } from "@/lib/groups/settings-db";
import { parseTvCode } from "@/lib/tv-code";

export { metadata } from "@/app/tv/[code]/page";
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ code: string; cards: string }> }) {
  const group = await groupPage((await params).code);
  await hostPage(group.id, "/");
  await drawForGroup(group.id);
  const cards = parseTvCode((await params).cards);
  return cards ? <AskTv key={cards} cards={cards} /> : <TvMessage title="Those aren't five cards. Scan the TV again." />;
}
