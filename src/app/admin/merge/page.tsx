import { redirect } from "next/navigation";
import { GitMerge } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import { fetchAliasRecords } from "@/lib/aliases-db";
import { fetchEffectiveGames } from "@/lib/game-store";
import AliasForm, { type NameChoice } from "@/components/AliasForm";
import EmptyNote from "@/components/EmptyNote";
import { GROUP_ONE } from "@/lib/groups/service";
import { getSharedData } from "@/lib/shared-data";
import AliasRow from "@/components/AliasRow";
import BackLink from "@/components/BackLink";

export const dynamic = "force-dynamic";

export default async function AdminMergePage() {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  const userIsAdmin = await isAdminDb(sb, user?.email);
  if (!userIsAdmin) redirect(user ? "/" : "/login?message=login-required&next=/admin/merge");

  const [aliases, games, shared] = await Promise.all([
    fetchAliasRecords(sb),
    fetchEffectiveGames(sb),
    getSharedData(GROUP_ONE),
  ]);

  // Detect candidate variants in the existing data — case-different
  // versions of the same lowercase name are common enough that surfacing
  // them as one-click suggestions saves typing.
  const namesByLower = new Map<string, Set<string>>();
  for (const g of games) {
    for (const p of g.players) {
      const lower = p.name.toLowerCase();
      if (!namesByLower.has(lower)) namesByLower.set(lower, new Set());
      namesByLower.get(lower)!.add(p.name);
    }
  }
  const variantSuggestions = [...namesByLower.entries()]
    .filter(([, set]) => set.size > 1)
    .map(([lower, set]) => ({ lower, variants: [...set] }));

  // Every name the app knows, once each, leaving out those already joined to somebody else.
  const nightsByLower = new Map<string, number>();
  for (const g of games) {
    for (const lower of new Set(g.players.map((p) => p.name.trim().toLowerCase()))) {
      nightsByLower.set(lower, (nightsByLower.get(lower) ?? 0) + 1);
    }
  }
  for (const n of shared.pointsNights) {
    for (const lower of new Set(n.players.filter((p) => !p.guest).map((p) => p.name.trim().toLowerCase()))) {
      nightsByLower.set(lower, (nightsByLower.get(lower) ?? 0) + 1);
    }
  }
  const joined = new Set(aliases.map((a) => a.aliasLower));
  const choices = new Map<string, NameChoice>();
  for (const name of shared.allPlayerNames) {
    const lower = name.trim().toLowerCase();
    if (!lower || joined.has(lower) || choices.has(lower)) continue;
    choices.set(lower, { name, photo: shared.avatarMap[name] ?? null, nights: nightsByLower.get(lower) ?? 0 });
  }

  return (
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(192,132,252,0.07)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      {/* Faint console grid behind the header, fading out downwards. Purple:
          this tool rewrites how history is counted, not a plain admin action. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[linear-gradient(rgba(192,132,252,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(192,132,252,0.05)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div className="relative max-w-4xl mx-auto">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />

        <header className="mb-8 animate-fade-up">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-purple-400/10 rounded-xl border border-purple-400/30 shrink-0">
              <GitMerge className="text-purple-400" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight leading-none">
              Merge names
            </h1>
          </div>
          <p className="text-white/60 text-base mt-3">
            If someone&apos;s been written down two ways, join them up so they count as one player everywhere. What they owe stays under the name used on the night.
          </p>
        </header>

        {variantSuggestions.length > 0 && (
          <section className="bg-yellow-400/5 border border-yellow-400/30 rounded-2xl overflow-hidden mb-4">
            <div className="flex items-center justify-between gap-3 border-b border-yellow-400/20 bg-black/30 px-4 py-2.5">
              <h2 className="text-xs font-bold text-yellow-400">
                Spelt more than one way
              </h2>
              <span className="text-xs font-bold tabular-nums text-yellow-400/60">
                {variantSuggestions.length}
              </span>
            </div>
            <div className="p-4">
            <p className="text-xs text-white/60 mb-3">
              Only the capital letters are different, so these already count as one
              player. You only need to join names that are spelt differently.
            </p>
            <ul className="flex flex-col gap-1.5">
              {variantSuggestions.map((s) => (
                <li
                  key={s.lower}
                  className="text-xs text-white/70 bg-black/30 rounded-md px-2 py-1.5 tabular-nums"
                >
                  <span className="text-yellow-400">{s.lower}</span>
                  {" → "}
                  {s.variants.join(", ")}
                </li>
              ))}
            </ul>
            </div>
          </section>
        )}

        <AliasForm names={[...choices.values()]} />

        {aliases.length === 0 ? (
          <EmptyNote picture="butterfly" title="Nothing joined up yet" className="mt-4">
            Names you join are listed here, and you can separate them again.
          </EmptyNote>
        ) : (
          <section className="bg-white/5 border border-white/10 rounded-2xl overflow-hidden mt-4">
            <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/30 px-4 py-2.5">
              <h2 className="text-sm font-bold text-white/80">Joined up</h2>
              <span className="text-sm font-bold tabular-nums text-purple-300/80">{aliases.length}</span>
            </header>
            <ul className="divide-y divide-white/5">
              {aliases.map((a) => (
                <AliasRow key={a.aliasLower} alias={a} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
