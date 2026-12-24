import View from "@/app/admin/auto-confirm/View";
import { groupPage } from "@/lib/groups/page";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const group = await groupPage((await params).code);
  return <View groupId={group.id} />;
}
