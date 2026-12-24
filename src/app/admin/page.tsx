import { GROUP_ONE } from "@/lib/groups/service";
import View from "./View";

export const dynamic = "force-dynamic";

export default function Page() {
  return <View groupId={GROUP_ONE} />;
}
