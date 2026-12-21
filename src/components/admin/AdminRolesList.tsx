"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Lock, ShieldAlert, ShieldCheck, ShieldOff } from "lucide-react";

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
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-[#39FF14]/20 bg-[#39FF14]/5 px-4 py-3">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/55">Clearance</p>
          <p className="mt-1 font-mono text-2xl font-black tabular-nums text-[#39FF14]">
            {adminCount} <span className="text-sm text-white/60">{adminCount === 1 ? "admin" : "admins"}</span>
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/55">Standard</p>
          <p className="mt-1 font-mono text-2xl font-black tabular-nums text-white/80">
            {rows.length - adminCount}{" "}
            <span className="text-sm text-white/60">{rows.length - adminCount === 1 ? "player" : "players"}</span>
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10 overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/30 px-4 py-2.5">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-white/55">Access roster</span>
          <span className="font-mono text-[11px] font-bold tabular-nums text-white/50">{rows.length} accounts</span>
        </div>

        <ul className="divide-y divide-white/5">
          {sorted.map((r) => {
            const isMe = r.userId === currentUserId;
            const confirming = pending?.userId === r.userId ? pending : null;
            const joined = joinedLabel(r.joined);
            return (
              <li
                key={r.userId}
                className={`relative p-4 transition-colors ${confirming ? "bg-yellow-400/[0.04]" : ""}`}
              >
                {/* Left rail: green for admin clearance, yellow while a change is pending. */}
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-3 left-0 w-0.5 rounded-full ${
                    confirming
                      ? "bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.7)]"
                      : r.isAdmin
                        ? "bg-[#39FF14]/70"
                        : "bg-transparent"
                  }`}
                />
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-black truncate">
                      {r.playerName}
                      {isMe && (
                        <span className="ml-2 rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-cyan-300 align-middle">
                          you
                        </span>
                      )}
                    </p>
                    <p className="font-mono text-[11px] text-white/55">{joined ? `Joined ${joined}` : "Player account"}</p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-[11px] font-black uppercase tracking-[0.15em] border ${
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
                  <p className="mt-3 flex items-start gap-2 text-sm text-white/60">
                    <Lock size={14} className="mt-0.5 shrink-0 text-cyan-300/70" aria-hidden="true" />
                    <span>
                      You can&apos;t change your own access here. That stops you locking yourself out. Ask another admin if
                      you ever need to step down.
                    </span>
                  </p>
                ) : confirming ? (
                  <div className="mt-3 rounded-xl bg-yellow-400/5 border border-yellow-400/30 p-3">
                    <p className="mb-2 inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-yellow-300">
                      <ShieldAlert size={12} aria-hidden="true" /> Confirm access change
                    </p>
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
                        className={`min-h-11 px-4 py-2.5 rounded-xl font-black uppercase tracking-wide text-sm disabled:opacity-50 ${
                          confirming.makeAdmin
                            ? "bg-[#39FF14] text-black shadow-[0_0_16px_rgba(57,255,20,0.35)]"
                            : "bg-red-500 text-white shadow-[0_0_16px_rgba(239,68,68,0.35)]"
                        }`}
                      >
                        {busy ? "Saving…" : confirming.makeAdmin ? "Yes, make admin" : "Yes, remove admin"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPending(null)}
                        disabled={busy}
                        className="min-h-11 px-4 py-2.5 rounded-xl border border-white/15 text-white/70 hover:text-white font-bold text-sm transition-colors"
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
                    className={`mt-3 min-h-11 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-black uppercase tracking-wide transition-colors ${
                      r.isAdmin
                        ? "border-red-400/30 text-red-300 bg-red-500/5 hover:bg-red-500/15"
                        : "border-[#39FF14]/30 text-[#39FF14] bg-[#39FF14]/5 hover:bg-[#39FF14]/15"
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
    </div>
  );
}
