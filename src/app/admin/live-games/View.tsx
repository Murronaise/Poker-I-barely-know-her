import { drawForGroup } from "@/lib/groups/settings-db";
import Link from "@/lib/groups/nav";
import { ChevronLeft, AlertTriangle } from "@/components/icons";
import LeftoverLiveGamesManager from "@/components/LeftoverLiveGamesManager";
import { hostPage } from "@/lib/groups/page";

export default async function View({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  await hostPage(groupId, "/admin/live-games");

  return (
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(255,111,97,0.06)_0%,_rgba(7,9,9,1)_60%)] text-[#FBF2E0] px-4 md:px-6 xl:px-12 py-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[linear-gradient(rgba(232,201,143,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(232,201,143,0.05)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div className="relative max-w-4xl mx-auto">
        <Link
          href="/admin"
          className="inline-flex items-center gap-2 text-base text-white/60 hover:text-cyan-300 font-semibold transition-colors mb-6 min-h-11 py-2"
        >
          <ChevronLeft size={18} aria-hidden="true" />
          <span>Back to Admin</span>
        </Link>

        <header className="mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl border shrink-0 bg-red-500/10 border-red-400/30">
              <AlertTriangle className="text-red-400" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight leading-none">Leftover games</h1>
          </div>
          <p className="text-white/60 text-base mt-3">
            Games that were started and never ended. Finish them, or throw away the ones that
            aren&apos;t coming back.
          </p>
        </header>

        <LeftoverLiveGamesManager />
      </div>
    </main>
  );
}
