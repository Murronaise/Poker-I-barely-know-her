import View from "@/app/leaderboards/View";
import { groupPage } from "@/lib/groups/page";

export default async function Page({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Parameters<typeof View>[0]["searchParams"] }) {
  const group = await groupPage((await params).code);
  return <View groupId={group.id} searchParams={searchParams} />;
}
