// Admin-only: tune the auto-confirm rule (how many yes votes lock a night in,
// and how many days ahead the daily job looks) without a code change.

import { redirect } from "next/navigation";
import { CalendarCheck } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import { loadAutoConfirmSettingsStatus } from "@/lib/auto-confirm-settings";
import BackLink from "@/components/BackLink";
import AutoConfirmSettingsForm from "@/components/admin/AutoConfirmSettingsForm";

export const dynamic = "force-dynamic";

export default async function AutoConfirmSettingsPage() {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!(await isAdminDb(sb, user?.email))) redirect("/");

  const { settings, available } = await loadAutoConfirmSettingsStatus();

  return (
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.07)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[linear-gradient(rgba(34,211,238,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.05)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div className="relative max-w-xl mx-auto">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />
        <header className="mb-6">
          <span className="inline-flex items-center gap-2 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">
            <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.9)]" aria-hidden="true" />
            Admin · Rules
          </span>
          <div className="mt-3 flex items-center gap-3">
            <div className="p-2.5 rounded-xl border shrink-0 bg-[#39FF14]/10 border-[#39FF14]/25">
              <CalendarCheck className="text-[#39FF14]" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">Auto-confirm</h1>
          </div>
          <p className="text-white/60 text-base mt-3">
            Every morning the app locks in any upcoming night with enough yes votes. Change the rule here.
          </p>
        </header>
        <AutoConfirmSettingsForm initial={settings} canSave={available} />
      </div>
    </main>
  );
}
