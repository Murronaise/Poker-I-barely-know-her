import AccountPage from "@/app/account/page";
import { groupPage } from "@/lib/groups/page";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  await groupPage((await params).code);
  return <AccountPage />;
}
