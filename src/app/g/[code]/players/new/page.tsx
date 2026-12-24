import View from "@/app/players/new/View";
import { groupPage, hostPage } from "@/lib/groups/page";

export const metadata = { title: "Add a player" };

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const group = await groupPage((await params).code);
  await hostPage(group.id, "/players/new");
  return <View />;
}
