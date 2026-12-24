import { GroupIs } from "@/lib/groups/GroupHere";
import { groupPage } from "@/lib/groups/page";

export default async function GroupLayout({ children, params }: { children: React.ReactNode; params: Promise<{ code: string }> }) {
  const { code } = await params;
  // The same check as the page's own, only made once.
  const group = await groupPage(code);
  return (
    <>
      <GroupIs code={code} id={group.id} />
      {children}
    </>
  );
}
