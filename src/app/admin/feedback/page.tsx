// Admin-only: the feedback inbox. Every message players sent from "Send
// feedback", newest first, with who sent it, a five-step status toggle and, for
// planned / in-progress items, the public note shown on What's New.

import PageFrame from "@/components/groups/PageFrame";
import AdminFeedbackList from "@/components/admin/AdminFeedbackList";
import {
  isFeedbackCategory,
  isFeedbackStatus,
  isMissingFeedbackTable,
  type FeedbackRow,
} from "@/lib/feedback";
import { ownerPage } from "@/lib/groups/page";

export const dynamic = "force-dynamic";

const INBOX_LIMIT = 500;

type DbRow = {
  id: string;
  player_name: string;
  message: string;
  category: string | null;
  status: string;
  public_note?: string | null;
  created_at: string;
};

export default async function AdminFeedbackPage() {
  const { sb } = await ownerPage("/admin/feedback");

  // Row-level security limits this read to admins as well.
  const read = (columns: string) =>
    sb.from("feedback").select(columns).order("created_at", { ascending: false }).limit(INBOX_LIMIT);
  let { data, error } = await read("id, player_name, message, category, status, public_note, created_at");
  // The "Coming up" database update (public_note) may not be applied yet:
  // fall back to the original columns so the inbox keeps working.
  const noteColumnMissing = error?.code === "42703" || error?.code === "PGRST204";
  if (noteColumnMissing) ({ data, error } = await read("id, player_name, message, category, status, created_at"));

  const missing = isMissingFeedbackTable(error);
  const rows: FeedbackRow[] = ((data ?? []) as unknown as DbRow[]).map((r) => ({
    id: r.id,
    playerName: r.player_name,
    message: r.message,
    category: isFeedbackCategory(r.category) ? r.category : null,
    status: isFeedbackStatus(r.status) ? r.status : "new",
    publicNote: r.public_note ?? null,
    createdAt: r.created_at,
  }));

  return (
    <PageFrame
      back={["/admin", "Host tools"]}
      icon="message"
      title="Feedback"
      lead="What players have sent from Send feedback, newest first. Each one shows who sent it."
    >
        {missing ? (
          <div className="rounded-2xl bg-amber-400/5 border border-amber-400/30 p-4">
            <p className="text-sm font-bold text-amber-300">Not set up yet</p>
            <p className="mt-2 text-sm text-white/60">
              The feedback inbox isn&apos;t switched on yet. It needs a one-off database update, which hasn&apos;t been
              applied. Until it is, players will see that feedback isn&apos;t available.
            </p>
          </div>
        ) : error ? (
          <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-4 text-center">
            <p className="text-sm font-bold text-red-400">
              Couldn&apos;t load the feedback. Try refreshing.
            </p>
          </div>
        ) : (
          <AdminFeedbackList initial={rows} comingUpReady={!noteColumnMissing} />
        )}
    </PageFrame>
  );
}
