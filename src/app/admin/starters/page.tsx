// The app's owner only: codes that let somebody start a group of their own,
// for as long as that's by invitation. Each works once.

import PageFrame from "@/components/groups/PageFrame";
import StartCodes from "@/components/groups/StartCodes";
import { startCodes } from "@/lib/groups/joining-db";
import { ownerPage } from "@/lib/groups/page";
import { SITE_URL } from "@/lib/og";

export const dynamic = "force-dynamic";

export default async function StartersPage() {
  await ownerPage("/admin/starters");
  return (
    <PageFrame back={["/admin", "Host tools"]} icon="codes" title="Starting codes" lead="Give one to somebody who wants to run their own group. Each code works once, and you can't see inside their group.">
      <StartCodes codes={await startCodes()} site={SITE_URL} />
    </PageFrame>
  );
}
