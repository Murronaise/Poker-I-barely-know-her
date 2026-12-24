import View from "@/app/admin/owed/View";
import { groupPage } from "@/lib/groups/page";

export const dynamic = "force-dynamic";
export const metadata = { title: "Who owes you | Poker Tracker" };

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const group = await groupPage((await params).code);
  return <View groupId={group.id} />;
}
