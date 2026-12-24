import { GROUP_ONE } from "@/lib/groups/service";
import View from "./View";

export { generateMetadata } from "./View";
// Served from a copy, dropped whenever something changes. This is only the backstop: keep it equal to
// SAFETY_REVALIDATE_SECONDS (src/lib/shared-data.ts).
export const revalidate = 300;

export default function Page(props: Omit<Parameters<typeof View>[0], "groupId">) {
  return <View {...props} groupId={GROUP_ONE} />;
}
