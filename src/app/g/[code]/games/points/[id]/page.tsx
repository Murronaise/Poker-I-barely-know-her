import View from "@/app/games/points/[id]/View";
import { groupPage } from "@/lib/groups/page";

// Not the usual picture for links: those are open to anyone, and only drawn from Toby's group.
export const metadata = { title: "Points night" };

export default async function Page({ params }: { params: Promise<{ code: string; id: string }> }) {
  const group = await groupPage((await params).code);
  return <View groupId={group.id} params={params} />;
}
