import { GROUP_ONE } from "@/lib/groups/service";
import View from "./View";

export const dynamic = "force-dynamic";
export const metadata = { title: "Who owes you | Poker Tracker" };

export default function Page() {
  return <View groupId={GROUP_ONE} />;
}
