// Admin-only: the feedback inbox. Every message players sent from "Send
// feedback", newest first, with who sent it, a five-step status toggle and, for
// planned / in-progress items, the public note shown on What's New.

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
  public_note?: string | null;
  created_at: string;
};

export default async function AdminFeedbackPage() {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user || !(await isAdminDb(sb, user.email))) redirect("/");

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
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.07)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[linear-gradient(rgba(34,211,238,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.05)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div className="relative max-w-2xl mx-auto">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />
        <header className="mb-6">
          <span className="inline-flex items-center gap-2 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">
            <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.9)]" aria-hidden="true" />
            Admin · Feedback inbox
          </span>
          <div className="mt-3 flex items-center gap-3">
            <div className="p-2.5 rounded-xl border shrink-0 bg-cyan-400/10 border-cyan-400/25">
              <MessageSquareText className="text-cyan-400" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">Feedback</h1>
          </div>
          <p className="text-white/60 text-base mt-3">
            What players have sent from &ldquo;Send feedback&rdquo;, newest first. Each one shows who sent it.
          </p>
        </header>

        {missing ? (
          <div className="rounded-2xl bg-amber-400/5 border border-amber-400/30 p-4">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">Offline · Setup needed</p>
            <p className="mt-2 text-sm text-white/60">
              The feedback inbox isn&apos;t switched on yet. It needs a one-off database update, which hasn&apos;t been
              applied. Until it is, players will see that feedback isn&apos;t available.
            </p>
          </div>
        ) : error ? (
          <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-4 text-center">
            <p className="font-mono text-xs font-bold tracking-[0.2em] uppercase text-red-400">
              Couldn&apos;t load the feedback. Try refreshing.
            </p>
          </div>
        ) : (
          <AdminFeedbackList initial={rows} comingUpReady={!noteColumnMissing} />
        )}
      </div>
    </main>
  );
}
