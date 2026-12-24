import View from "@/app/games/[id]/page";
import { groupPage } from "@/lib/groups/page";

export default async function Page({ params }: { params: Promise<{ code: string; id: string }> }) {
  await groupPage((await params).code);
  return <View />;
}
