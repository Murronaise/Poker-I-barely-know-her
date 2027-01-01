import { drawForGroup } from "@/lib/groups/settings-db";
import BackLink from "@/components/BackLink";
import { FlaskConical } from "@/components/icons";
import TestGamesManager from "@/components/TestGamesManager";
import PreGameCheck from "@/components/admin/PreGameCheck";
import { hostPage } from "@/lib/groups/page";

export default async function View({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  await hostPage(groupId, "/admin/test-games");

  return (
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(251,191,36,0.06)_0%,_rgba(7,9,9,1)_60%)] text-[#FBF2E0] px-4 md:px-6 xl:px-12 py-5">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[linear-gradient(rgba(232,201,143,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(232,201,143,0.05)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div className="relative max-w-4xl mx-auto">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />

        <header className="mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl border shrink-0 bg-amber-400/10 border-amber-400/30">
              <FlaskConical className="text-amber-400" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight leading-none">Test games</h1>
          </div>
          <p className="text-white/60 text-base mt-3">
            Practice games, started with &ldquo;Test game&rdquo; ticked. They never count towards
            anything.
          </p>
        </header>

        <PreGameCheck />

        <TestGamesManager />
      </div>
    </main>
  );
}
