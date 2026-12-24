import { GROUP_ONE } from "@/lib/groups/service";
import View from "./View";

export const dynamic = "force-dynamic";

export default function Page(props: { searchParams: Parameters<typeof View>[0]["searchParams"] }) {
  return <View {...props} groupId={GROUP_ONE} />;
}
