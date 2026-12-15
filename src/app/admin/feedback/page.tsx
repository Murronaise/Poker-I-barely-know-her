// Admin-only: the feedback inbox. Every message players sent from "Send
// feedback", newest first, with who sent it and a New / Seen / Done toggle.

import { redirect } from "next/navigation";
import { MessageSquareText } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import BackLink from "@/components/BackLink";
import AdminFeedbackList from "@/components/admin/AdminFeedbackList";
import {
  isFeedbackCategory,
  isFeedbackStatus,
  isMissingFeedbackTable,
  type FeedbackRow,
} from "@/lib/feedback";

export const dynamic = "force-dynamic";

const INBOX_LIMIT = 500;

type DbRow = {
  id: string;
  player_name: string;
  message: string;
  category: string | null;
  status: string;
  created_at: string;
};

export default async function AdminFeedbackPage() {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user || !(await isAdminDb(sb, user.email))) redirect("/");

  // Row-level security limits this read to admins as well.
  const { data, error } = await sb
    .from("feedback")
    .select("id, player_name, message, category, status, created_at")
    .order("created_at", { ascending: false })
    .limit(INBOX_LIMIT);

  const missing = isMissingFeedbackTable(error);
  const rows: FeedbackRow[] = ((data ?? []) as DbRow[]).map((r) => ({
    id: r.id,
    playerName: r.player_name,
    message: r.message,
    category: isFeedbackCategory(r.category) ? r.category : null,
    status: isFeedbackStatus(r.status) ? r.status : "new",
    createdAt: r.created_at,
  }));

  return (
    <main className="flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div className="max-w-2xl mx-auto">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 bg-cyan-400/10 rounded-xl border border-cyan-400/25">
            <MessageSquareText className="text-cyan-400" size={22} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight uppercase leading-none">Feedback</h1>
            <p className="text-white/50 text-base mt-2">
              What players have sent from &ldquo;Send feedback&rdquo;, newest first. Each one shows who sent it.
            </p>
          </div>
        </div>

        {missing ? (
          <p className="rounded-2xl bg-white/5 border border-white/10 p-4 text-sm text-white/60">
            The feedback inbox isn&apos;t switched on yet. It needs a one-off database update, which hasn&apos;t been
            applied. Until it is, players will see that feedback isn&apos;t available.
          </p>
        ) : error ? (
          <p className="text-sm text-red-400">Couldn&apos;t load the feedback. Try refreshing.</p>
        ) : (
          <AdminFeedbackList initial={rows} />
        )}
      </div>
    </main>
  );
}
