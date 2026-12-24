import { GROUP_ONE } from "@/lib/groups/service";
import View from "./View";

export { generateMetadata } from "./View";

export default function Page(props: Omit<Parameters<typeof View>[0], "groupId">) {
  return <View {...props} groupId={GROUP_ONE} />;
}
