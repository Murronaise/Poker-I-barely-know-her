import View from "@/app/games/history/[id]/View";
import { groupPage } from "@/lib/groups/page";

// Not the usual picture for links: those are open to anyone, and only drawn from Toby's group.
export const metadata = { title: "Game" };

export default async function Page({ params, searchParams }: { params: Promise<{ code: string; id: string }>; searchParams: Parameters<typeof View>[0]["searchParams"] }) {
  const group = await groupPage((await params).code);
  return <View groupId={group.id} params={params} searchParams={searchParams} />;
}
