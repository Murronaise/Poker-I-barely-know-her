import { drawForGroup } from "@/lib/groups/settings-db";
import { cache } from "react";
import { loadAutoConfirmSettings } from "@/lib/auto-confirm-settings";
import { createGroupClient } from "@/lib/groups/service";
import PollsCalendarClient from "./PollsCalendarClient";

// The link preview and the page both need the quorum: one read per request.
export const loadSettings = cache((groupId: string) => loadAutoConfirmSettings(createGroupClient(groupId)));

export default async function PollsPage({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  const { quorum } = await loadSettings(groupId);
  return <PollsCalendarClient quorum={quorum} />;
}
