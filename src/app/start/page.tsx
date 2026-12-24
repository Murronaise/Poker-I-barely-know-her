import type { Metadata } from "next";
import StartGroup from "@/components/groups/StartGroup";
import { tidyCode } from "@/lib/groups/joining";
import { whoIsAsking } from "@/lib/groups/joining-db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Start a group | Poker Tracker", robots: { index: false, follow: false } };

export default async function StartPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const [me, { code }] = await Promise.all([whoIsAsking(), searchParams]);
  return <StartGroup signedIn={!!me} owner={me?.owner ?? false} myName={me?.name ?? ""} startCode={tidyCode(typeof code === "string" ? code : null) ?? ""} />;
}
