import View from "@/app/profile/[player]/View";
import { groupPage } from "@/lib/groups/page";

export default async function Page({ params }: { params: Promise<{ code: string; player: string }> }) {
  const group = await groupPage((await params).code);
  return <View groupId={group.id} params={params} />;
}
