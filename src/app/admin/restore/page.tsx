import { redirect } from "next/navigation";
import { Undo2, Calendar, AlertTriangle } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isAdminDb } from "@/lib/auth";
import { fetchDeletedGameRecords } from "@/lib/soft-delete-db";
import { fetchSavedGames } from "@/lib/games-db";
import { historicalGames } from "@/lib/historical-games";
import { normalizeGame } from "@/lib/game-store";
import RestoreButton from "@/components/RestoreButton";
import { formatCurrency } from "@/lib/format";
import BackLink from "@/components/BackLink";

export const dynamic = "force-dynamic";

export default async function AdminRestorePage() {
  const sb = await createSupabaseServerClient();
  const { data: { user } } = await sb.auth.getUser();
  const userIsAdmin = await isAdminDb(sb, user?.email);
  if (!userIsAdmin) redirect("/");

  const [records, savedGames] = await Promise.all([
    fetchDeletedGameRecords(sb),
    fetchSavedGames(sb),
  ]);
  
  // Resolve actor names for the "deleted by" column.
  const actorIds = Array.from(
    new Set(records.map((r) => r.deletedBy).filter((id): id is string => Boolean(id))),
  );
  const actorNames = new Map<string, string>();
  if (actorIds.length > 0) {
    const { data: users } = await sb
      .from("users")
      .select("user_id, player_name")
      .in("user_id", actorIds);
    (users ?? []).forEach((u: { user_id: string; player_name: string }) => {
      actorNames.set(u.user_id, u.player_name);
    });
  }

  const allGames = [...savedGames, ...historicalGames].map(normalizeGame);

  // For each record, look up the underlying game metadata so the row has
  // a readable label rather than just a hash.
  const decorated = records.map((r) => {
    const game = allGames.find((g) => g.id === r.gameId);
    return { ...r, game };
  });

  return (
    <main className="relative flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.07)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5">
      {/* Faint console grid behind the header, fading out downwards. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[linear-gradient(rgba(34,211,238,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(34,211,238,0.05)_1px,transparent_1px)] bg-[size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent)]"
      />
      <div className="relative max-w-4xl mx-auto">
        <BackLink fallbackHref="/admin" fallbackLabel="Admin" className="mb-6" />

        <header className="mb-8 animate-fade-up">
          <span className="inline-flex items-center gap-2 rounded-md border border-cyan-400/30 bg-cyan-400/10 px-2 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">
            <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.9)]" aria-hidden="true" />
            Admin · Deleted games
          </span>
          <div className="mt-3 flex items-center gap-3">
            <div className="p-2.5 bg-cyan-400/10 rounded-xl border border-cyan-400/30 shrink-0">
              <Undo2 className="text-cyan-400" size={22} aria-hidden="true" />
            </div>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none">
              Restore Games
            </h1>
          </div>
          <p className="text-white/60 text-base mt-3">
            Games soft-deleted across all devices. Restoring puts them back on the games index.
          </p>
        </header>

        <div className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/30 px-4 py-2.5">
            <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/55">Bin</span>
            <span className="font-mono text-[11px] font-bold tabular-nums text-cyan-300/70">
              {decorated.length} deleted
            </span>
          </div>
        {decorated.length === 0 ? (
          <div className="p-8 text-center">
            <p className="font-mono text-xs font-bold tracking-[0.2em] uppercase text-white/55">
              Nothing in the bin
            </p>
            <p className="text-xs text-white/60 mt-2">
              Deleted games show up here so you can put them back.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-white/5">
            {decorated.map((r) => {
              const actor = r.deletedBy ? actorNames.get(r.deletedBy) : null;
              return (
                <li
                  key={r.gameId}
                  className="group relative px-4 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-white/[0.04] transition-colors"
                >
                  {/* Left edge rail: amber for a record whose game data can't be found, cyan on hover otherwise. */}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-y-3 left-0 w-0.5 rounded-full transition-colors ${
                      r.game
                        ? "bg-cyan-400/0 group-hover:bg-cyan-400 group-hover:shadow-[0_0_8px_rgba(34,211,238,0.8)]"
                        : "bg-yellow-400/70"
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Calendar size={14} className="text-white/55 shrink-0" />
                      <p className="text-base font-bold text-white truncate">
                        {r.game ? r.game.date : <span className="text-yellow-400">Unknown game · {r.gameId}</span>}
                      </p>
                      {!r.game && (
                        <span title="Game not found in current historical-games.ts" className="shrink-0 inline-flex">
                          <AlertTriangle size={12} className="text-yellow-400" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-white/55 tabular-nums">
                      {r.game ? `${r.game.location} · ${r.game.duration} · ${formatCurrency(r.game.totalPot)}` : "—"}
                    </p>
                    <p className="font-mono text-[10px] font-bold text-white/55 mt-1.5 tracking-[0.2em] uppercase tabular-nums">
                      Deleted {new Date(r.deletedAt).toLocaleString()}
                      {actor ? ` · by ${actor}` : ""}
                      {r.reason ? ` · ${r.reason}` : ""}
                    </p>
                  </div>
                  <RestoreButton gameId={r.gameId} />
                </li>
              );
            })}
          </ul>
        )}
        </div>
      </div>
    </main>
  );
}
