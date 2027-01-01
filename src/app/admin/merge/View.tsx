import { drawForGroup } from "@/lib/groups/settings-db";
import { WARN } from "@/components/groups/GroupCard";
import { fetchAliasRecords } from "@/lib/aliases-db";
import { fetchEffectiveGames } from "@/lib/game-store";
import AliasForm, { type NameChoice } from "@/components/AliasForm";
import EmptyNote from "@/components/EmptyNote";
import { getSharedData } from "@/lib/shared-data";
import AliasRow from "@/components/AliasRow";
import PageFrame from "@/components/groups/PageFrame";
import { hostPage } from "@/lib/groups/page";

export default async function View({ groupId }: { groupId: string }) {
  await drawForGroup(groupId);
  const { sb } = await hostPage(groupId, "/admin/merge");

  const [aliases, games, shared] = await Promise.all([
    fetchAliasRecords(sb),
    fetchEffectiveGames(sb),
    getSharedData(groupId),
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
    <PageFrame
      back={["/admin", "Host tools"]}
      icon="shuffle"
      title="Merge names"
      lead="If someone's been written down two ways, join them up so they count as one player everywhere. What they owe stays under the name used on the night."
    >
        {variantSuggestions.length > 0 && (
          <section className={`${WARN} mb-6`}>
            <h2 className="text-[19px] font-bold leading-tight">Spelt more than one way</h2>
            <p className="mt-1 text-[15px] leading-snug text-[#C9C4B8]">
              Only the capital letters are different, so these already count as one player. You only need to join names that are spelt differently.
            </p>
            <ul className="mt-2 text-[15px] leading-relaxed">
              {variantSuggestions.map((s) => (
                <li key={s.lower}>{s.variants.join(", ")}</li>
              ))}
            </ul>
          </section>
        )}

        <AliasForm names={[...choices.values()]} />

        {aliases.length === 0 ? (
          <EmptyNote picture="butterfly" title="Nothing joined up yet" className="mt-4">
            Names you join are listed here, and you can separate them again.
          </EmptyNote>
        ) : (
          <section className="mt-8">
            <h2 className="text-[19px] font-bold leading-tight">Joined up</h2>
            <ul>
              {aliases.map((a) => (
                <AliasRow key={a.aliasLower} alias={a} />
              ))}
            </ul>
          </section>
        )}
    </PageFrame>
  );
}
