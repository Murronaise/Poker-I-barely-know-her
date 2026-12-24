import { GroupIs } from "@/lib/groups/GroupHere";
import { GroupSettings } from "@/lib/groups/GroupSettings";
import { groupPage } from "@/lib/groups/page";
import { drawForGroup } from "@/lib/groups/settings-db";

export default async function GroupLayout({ children, params }: { children: React.ReactNode; params: Promise<{ code: string }> }) {
  const { code } = await params;
  // The same check as the page's own, only made once.
  const group = await groupPage(code);
  return (
    <GroupSettings code={code} settings={await drawForGroup(group.id)}>
      <GroupIs code={code} id={group.id} />
      {children}
    </GroupSettings>
  );
}
