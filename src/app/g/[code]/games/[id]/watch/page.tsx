import View from "@/app/games/[id]/watch/page";
import { groupPage } from "@/lib/groups/page";

// Not the usual picture for links: only members can watch.
export const metadata = { title: "Watch live" };

export default async function Page({ params }: { params: Promise<{ code: string; id: string }> }) {
  await groupPage((await params).code);
  return <View />;
}
