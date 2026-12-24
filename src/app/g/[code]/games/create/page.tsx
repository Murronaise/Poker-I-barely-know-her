import View from "@/app/games/create/View";
import { groupPage, hostPage } from "@/lib/groups/page";

export const metadata = { title: "New game" };

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const group = await groupPage((await params).code);
  await hostPage(group.id, "/games/create");
  return <View />;
}
