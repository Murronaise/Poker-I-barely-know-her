import { redirect } from "next/navigation";
import { GitMerge } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import { fetchAliasRecords } from "@/lib/aliases-db";
import { fetchEffectiveGames } from "@/lib/game-store";
import AliasForm from "@/components/AliasForm";
import AliasRow from "@/components/AliasRow";
import BackLink from "@/components/BackLink";

export const dynamic = "force-dynamic";

export default async function AdminMergePage() {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  const userIsAdmin = await isAdminDb(sb, user?.email);
  if (!userIsAdmin) redirect("/");

  const [aliases, games] = await Promise.all([
    fetchAliasRecords(sb),
    fetchEffectiveGames(sb),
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

  // Also surface registered users so the form can suggest canonical names.
  const { data: usersData } = await sb
    .from("users")
    .select("player_name")
    .order("player_name");
  const canonicalSuggestions = Array.from(
    new Set((usersData ?? []).map((u: { player_name: string }) => u.player_name)),
  );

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
          <span className="inline-flex items-center gap-2 rounded-md border border-purple-400/30 bg-purple-400/10 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-purple-300">
            <span className="size-1.5 rounded-full bg-purple-400 shadow-[0_0_6px_rgba(192,132,252,0.9)]" aria-hidden="true" />
            Admin · Record correction
          </span>
          <div className="mt-3 flex items-center gap-3">
            <div className="p-2.5 bg-purple-400/10 rounded-xl border border-purple-400/30 shrink-0">
              <GitMerge className="text-purple-400" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
              Player Merge
            </h1>
          </div>
          <p className="text-white/50 text-base mt-3">
            Merge duplicate names (case variants, typos) so they count as one player in leaderboards, seasons, awards, badges and profiles. Who owes what stays under the name written on the night.
          </p>
        </header>

        {variantSuggestions.length > 0 && (
          <section className="bg-yellow-400/5 border border-yellow-400/30 rounded-2xl overflow-hidden mb-4">
            <div className="flex items-center justify-between gap-3 border-b border-yellow-400/20 bg-black/30 px-4 py-2.5">
              <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-yellow-400">
                Detected variants
              </h2>
              <span className="font-mono text-[11px] font-bold tabular-nums text-yellow-400/60">
                {variantSuggestions.length}
              </span>
            </div>
            <div className="p-4">
            <p className="text-xs text-white/60 mb-3">
              These names show up with multiple capitalisations across the
              session log. Capitalisation differences already count as the same
              player in the stats; add a merge below for real spelling
              differences (typos, nicknames).
            </p>
            <ul className="flex flex-col gap-1.5">
              {variantSuggestions.map((s) => (
                <li
                  key={s.lower}
                  className="text-xs text-white/70 bg-black/30 rounded-md px-2 py-1.5 tabular-nums"
                >
                  <span className="font-mono text-yellow-400">{s.lower}</span>
                  {" → "}
                  {s.variants.join(", ")}
                </li>
              ))}
            </ul>
            </div>
          </section>
        )}

        <AliasForm canonicalSuggestions={canonicalSuggestions} />

        <section className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden mt-4">
          <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/30 px-4 py-2.5">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/40">
              Existing aliases
            </h2>
            <span className="font-mono text-[11px] font-bold tabular-nums text-purple-300/70">
              {aliases.length} active
            </span>
          </header>
          {aliases.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-white/50">
              No aliases yet. Add one above to merge duplicate names.
            </p>
          ) : (
            <ul className="divide-y divide-white/5">
              {aliases.map((a) => (
                <AliasRow key={a.aliasLower} alias={a} />
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
