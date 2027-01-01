"use client";

import { askSite } from "@/lib/groups/ask-site";
import { useState } from "react";
import { toast } from "sonner";
import { Brass } from "@/components/icons";
import { SMALL, SMALL_GO, SMALL_STOP } from "@/components/vault/kit";
import PlayerAvatar from "@/components/PlayerAvatar";
import { plainError } from "@/lib/plain-error";

export type RoleRow = {
  userId: string;
  playerName: string;
  isAdmin: boolean;
  joined: string | null;
};

type Pending = { userId: string; makeAdmin: boolean };

function joinedLabel(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

export default function AdminRolesList({
  initial,
  photos,
  currentUserId,
}: {
  initial: RoleRow[];
  photos: Record<string, string>;
  currentUserId: string;
}) {
  const [rows, setRows] = useState<RoleRow[]>(initial);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);

  // Admins first, then A-Z.
  const sorted = [...rows].sort(
    (a, b) => Number(b.isAdmin) - Number(a.isAdmin) || a.playerName.localeCompare(b.playerName),
  );
  const adminCount = rows.filter((r) => r.isAdmin).length;

  async function confirm() {
    if (!pending || busy) return;
    setBusy(true);
    try {
      const res = await askSite("/api/admin/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pending),
      });
      const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; playerName?: string };
      if (!res.ok || !json.ok) throw new Error(json.error ?? "Couldn't change that. Nothing was changed.");
      setRows((rs) => rs.map((r) => (r.userId === pending.userId ? { ...r, isAdmin: pending.makeAdmin } : r)));
      toast.success(
        pending.makeAdmin
          ? `${json.playerName ?? "They"} can now host.`
          : `${json.playerName ?? "They"} is no longer a host.`,
      );
      setPending(null);
    } catch (err) {
      toast.error(plainError(err, "Couldn't change that. Nothing was changed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex min-h-11 flex-wrap items-baseline justify-between gap-x-3">
        <h2 className="text-[19px] font-bold">Everyone with a login</h2>
        <p className="text-[15px] font-semibold text-[#C9C4B8]">{adminCount} {adminCount === 1 ? "host" : "hosts"}, {rows.length - adminCount} {rows.length - adminCount === 1 ? "player" : "players"}</p>
      </div>
        <ul>
          {sorted.map((r) => {
            const isMe = r.userId === currentUserId;
            const confirming = pending?.userId === r.userId ? pending : null;
            const joined = joinedLabel(r.joined);
            return (
              <li
                key={r.userId}
                className="border-b border-white/[0.08] py-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <PlayerAvatar name={r.playerName} avatarUrl={photos[r.playerName]} size={44} className="shrink-0 rounded-full border border-white/20" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[17px] font-bold">
                      {r.playerName}
                      {isMe && (
                        <span className="font-medium text-[#C9C4B8]">, you</span>
                      )}
                    </p>
                    <p className="text-[15px] text-[#C9C4B8]">{joined ? `Joined ${joined}` : "Player account"}</p>
                  </div>
                  {r.isAdmin ? (
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[15px] font-bold text-[#E8C98F]">
                      <Brass name="shield" size={20} /> Host
                    </span>
                  ) : (
                    !confirming && (
                      <button
                        type="button"
                        onClick={() => setPending({ userId: r.userId, makeAdmin: true })}
                        disabled={busy}
                        aria-label={`Make ${r.playerName} a host`}
                        className={SMALL_GO}
                      >
                        Make a host
                      </button>
                    )
                  )}
                </div>

                {isMe ? (
                  <p className="mt-2 text-[15px] leading-snug text-[#C9C4B8]">
                    <span>
                      You can&apos;t change this for yourself, so you can&apos;t lock yourself out. Another host can do it for
                      you.
                    </span>
                  </p>
                ) : confirming ? (
                  <div className="mt-2">
                    <p className="text-[17px] font-bold text-[#FF9F2E]">Are you sure?</p>
                    <p className="mt-1 text-[15px] leading-snug text-white">
                      {confirming.makeAdmin
                        ? `Make ${r.playerName} a host? They'll be able to start, edit and delete games, pay winners and use everything in Host tools, including choosing who else is a host.`
                        : `Stop ${r.playerName} being a host? They'll go back to being a player and won't see Host tools.`}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={confirm}
                        disabled={busy}
                        className={confirming.makeAdmin ? SMALL_GO : SMALL_STOP}
                      >
                        {busy ? "Saving…" : confirming.makeAdmin ? "Yes, make them a host" : "Yes, stop them"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPending(null)}
                        disabled={busy}
                        className={SMALL}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  r.isAdmin && (
                    <button
                      type="button"
                      onClick={() => setPending({ userId: r.userId, makeAdmin: false })}
                      disabled={busy}
                      className={`${SMALL_STOP} mt-2`}
                    >
                      Stop being a host
                    </button>
                  )
                )}
              </li>
            );
          })}
        </ul>
    </div>
  );
}
