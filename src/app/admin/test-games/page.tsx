import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft, FlaskConical } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import TestGamesManager from "@/components/TestGamesManager";
import PreGameCheck from "@/components/admin/PreGameCheck";

export const dynamic = "force-dynamic";

export default async function AdminTestGamesPage() {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!(await isAdminDb(sb, user?.email))) redirect("/");

  return (
    <main className="flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(251,191,36,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div className="max-w-4xl mx-auto">
        <Link
          href="/games"
          className="inline-flex items-center gap-2 text-base text-white/50 hover:text-[#39FF14] font-semibold transition-colors mb-6 min-h-11 py-2"
        >
          <ChevronLeft size={18} />
          <span>Back to Games</span>
        </Link>

        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 bg-amber-400/10 rounded-xl border border-amber-400/30 shrink-0">
            <FlaskConical className="text-amber-400" size={22} />
          </div>
          <div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
              Test Games
            </h1>
            <p className="text-white/50 text-base mt-2">
              Games started with &ldquo;Test game&rdquo; ticked. They never count towards stats,
              leaderboards, history, recaps or settlements.
            </p>
          </div>
        </div>

        <PreGameCheck />

        <TestGamesManager />
      </div>
    </main>
  );
}
