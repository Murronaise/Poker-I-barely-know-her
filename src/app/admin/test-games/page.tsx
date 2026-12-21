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
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(251,191,36,0.06)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[linear-gradient(rgba(34,211,238,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.05)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div className="relative max-w-4xl mx-auto">
        <Link
          href="/games"
          className="inline-flex items-center gap-2 text-base text-white/60 hover:text-cyan-300 font-semibold transition-colors mb-6 min-h-11 py-2"
        >
          <ChevronLeft size={18} aria-hidden="true" />
          <span>Back to Games</span>
        </Link>

        <header className="mb-6">
          <span className="inline-flex items-center gap-2 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">
            <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.9)]" aria-hidden="true" />
            Admin · Sandbox
          </span>
          <div className="mt-3 flex items-center gap-3">
            <div className="p-2.5 rounded-xl border shrink-0 bg-amber-400/10 border-amber-400/30">
              <FlaskConical className="text-amber-400" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">Test Games</h1>
          </div>
          <p className="text-white/60 text-base mt-3">
            Games started with &ldquo;Test game&rdquo; ticked. They never count towards stats,
            leaderboards, history, recaps or settlements.
          </p>
        </header>

        <PreGameCheck />

        <TestGamesManager />
      </div>
    </main>
  );
}
