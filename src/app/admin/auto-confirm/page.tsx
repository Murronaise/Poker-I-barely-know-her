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
    <main className="flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div className="max-w-xl mx-auto">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 bg-[#39FF14]/10 rounded-xl border border-[#39FF14]/25">
            <CalendarCheck className="text-[#39FF14]" size={22} aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight uppercase leading-none">Auto-confirm</h1>
            <p className="text-white/50 text-base mt-2">
              Every morning the app locks in any upcoming night with enough yes votes. Change the rule here.
            </p>
          </div>
        </div>
        <AutoConfirmSettingsForm initial={settings} canSave={available} />
      </div>
    </main>
  );
}
