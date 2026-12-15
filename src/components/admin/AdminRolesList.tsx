"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ShieldCheck, ShieldOff } from "lucide-react";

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
  currentUserId,
}: {
  initial: RoleRow[];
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
      const res = await fetch("/api/admin/roles", {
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
          : `${json.playerName ?? "They"} is no longer an admin.`,
      );
      setPending(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't change that. Nothing was changed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-white/50">
        {adminCount} {adminCount === 1 ? "admin" : "admins"} · {rows.length - adminCount}{" "}
        {rows.length - adminCount === 1 ? "player" : "players"}
      </p>

      <ul className="flex flex-col gap-3">
        {sorted.map((r) => {
          const isMe = r.userId === currentUserId;
          const confirming = pending?.userId === r.userId ? pending : null;
          const joined = joinedLabel(r.joined);
          return (
            <li
              key={r.userId}
              className={`rounded-2xl p-4 bg-white/5 backdrop-blur-xl border ${
                confirming ? "border-yellow-400/40" : "border-white/10"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-black truncate">
                    {r.playerName}
                    {isMe && <span className="ml-2 text-xs font-bold text-white/40">(you)</span>}
                  </p>
                  <p className="text-xs text-white/40">{joined ? `Joined ${joined}` : "Player account"}</p>
                </div>
                <span
                  className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-black uppercase tracking-wide border ${
                    r.isAdmin
                      ? "text-[#39FF14] bg-[#39FF14]/10 border-[#39FF14]/30"
                      : "text-white/60 bg-white/5 border-white/15"
                  }`}
                >
                  {r.isAdmin ? <ShieldCheck size={13} aria-hidden="true" /> : null}
                  {r.isAdmin ? "Admin" : "Player"}
                </span>
              </div>

              {isMe ? (
                <p className="mt-3 text-sm text-white/50">
                  You can&apos;t change your own access here. That stops you locking yourself out. Ask another admin if
                  you ever need to step down.
                </p>
              ) : confirming ? (
                <div className="mt-3 rounded-xl bg-yellow-400/5 border border-yellow-400/25 p-3">
                  <p className="text-sm text-white/80">
                    {confirming.makeAdmin
                      ? `Make ${r.playerName} an admin? They'll be able to start, edit and delete games, pay winners and use every tool on the Admin page, including changing who else is an admin.`
                      : `Remove admin from ${r.playerName}? They'll go back to being a normal player and lose access to the Admin page.`}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={confirm}
                      disabled={busy}
                      className={`px-4 py-2.5 rounded-xl font-black uppercase tracking-wide text-sm disabled:opacity-50 ${
                        confirming.makeAdmin ? "bg-[#39FF14] text-black" : "bg-red-500 text-white"
                      }`}
                    >
                      {busy ? "Saving…" : confirming.makeAdmin ? "Yes, make admin" : "Yes, remove admin"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPending(null)}
                      disabled={busy}
                      className="px-4 py-2.5 rounded-xl border border-white/15 text-white/70 font-bold text-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setPending({ userId: r.userId, makeAdmin: !r.isAdmin })}
                  disabled={busy}
                  className={`mt-3 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-black ${
                    r.isAdmin
                      ? "border-red-400/30 text-red-300 bg-red-500/5"
                      : "border-[#39FF14]/30 text-[#39FF14] bg-[#39FF14]/5"
                  }`}
                >
                  {r.isAdmin ? <ShieldOff size={15} aria-hidden="true" /> : <ShieldCheck size={15} aria-hidden="true" />}
                  {r.isAdmin ? "Remove admin" : "Make admin"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
