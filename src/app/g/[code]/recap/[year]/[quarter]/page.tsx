import View from "@/app/recap/[year]/[quarter]/View";
import { groupPage } from "@/lib/groups/page";

// Not the usual picture for links: those are open to anyone, and only drawn from Toby's group.
export const metadata = { title: "Recap | Poker Tracker" };

export default async function Page({ params }: { params: Promise<{ code: string; year: string; quarter: string }> }) {
  const group = await groupPage((await params).code);
  return <View groupId={group.id} params={params} />;
}
