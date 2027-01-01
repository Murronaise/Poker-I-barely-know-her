"use client";

import { askSite } from "@/lib/groups/ask-site";
import { useState } from "react";
import { toast } from "sonner";
import { Lock, ShieldAlert, ShieldCheck, ShieldOff } from "@/components/icons";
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
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-[#7DFF62]/20 bg-[#7DFF62]/5 px-4 py-3">
          <p className="text-xs font-bold text-white/65">Hosts</p>
          <p className="mt-1 text-2xl font-black tabular-nums text-[#7DFF62]">
            {adminCount}
          </p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-3">
          <p className="text-xs font-bold text-white/65">Players</p>
          <p className="mt-1 text-2xl font-black tabular-nums text-white/80">
            {rows.length - adminCount}
          </p>
        </div>
      </div>

      <div className="rounded-2xl bg-white/5 backdrop-blur-xl border border-white/10 overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/30 px-4 py-2.5">
          <span className="text-sm font-bold text-white/80">Everyone with a login</span>
          <span className="text-xs font-bold tabular-nums text-white/50">{rows.length}</span>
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
                      ? "bg-yellow-400 shadow-[0_0_8px_rgba(232,201,143,0.7)]"
                      : r.isAdmin
                        ? "bg-[#7DFF62]/70"
                        : "bg-transparent"
                  }`}
                />
                <div className="flex items-center justify-between gap-3">
                  <PlayerAvatar name={r.playerName} avatarUrl={photos[r.playerName]} size={44} className="shrink-0 rounded-full border border-white/20" />
                  <div className="min-w-0 flex-1">
                    <p className="font-black truncate">
                      {r.playerName}
                      {isMe && (
                        <span className="ml-2 rounded border border-cyan-400/30 bg-cyan-400/10 px-1.5 py-0.5 text-xs font-bold text-cyan-300 align-middle">
                          You
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-white/60">{joined ? `Joined ${joined}` : "Player account"}</p>
                  </div>
                  {r.isAdmin ? (
                    <span className="shrink-0 inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-black border text-[#7DFF62] bg-[#7DFF62]/10 border-[#7DFF62]/30">
                      <ShieldCheck size={13} aria-hidden="true" /> Host
                    </span>
                  ) : (
                    !confirming && (
                      <button
                        type="button"
                        onClick={() => setPending({ userId: r.userId, makeAdmin: true })}
                        disabled={busy}
                        aria-label={`Make ${r.playerName} a host`}
                        className="shrink-0 min-h-11 rounded-xl border border-[#7DFF62]/30 bg-[#7DFF62]/5 px-4 text-sm font-black text-[#7DFF62] transition-colors hover:bg-[#7DFF62]/15"
                      >
                        Make a host
                      </button>
                    )
                  )}
                </div>

                {isMe ? (
                  <p className="mt-3 flex items-start gap-2 text-sm text-white/60">
                    <Lock size={14} className="mt-0.5 shrink-0 text-cyan-300/70" aria-hidden="true" />
                    <span>
                      You can&apos;t change this for yourself, so you can&apos;t lock yourself out. Another host can do it for
                      you.
                    </span>
                  </p>
                ) : confirming ? (
                  <div className="mt-3 rounded-xl bg-yellow-400/5 border border-yellow-400/30 p-3">
                    <p className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold text-yellow-300">
                      <ShieldAlert size={12} aria-hidden="true" /> Are you sure?
                    </p>
                    <p className="text-sm text-white/80">
                      {confirming.makeAdmin
                        ? `Make ${r.playerName} a host? They'll be able to start, edit and delete games, pay winners and use everything in Admin tools, including choosing who else is a host.`
                        : `Stop ${r.playerName} being a host? They'll go back to being a player and won't see Admin tools.`}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={confirm}
                        disabled={busy}
                        className={`min-h-11 px-4 py-2.5 rounded-xl font-black text-sm disabled:opacity-50 ${
                          confirming.makeAdmin
                            ? "bg-[#7DFF62] text-black shadow-[0_0_16px_rgba(57,255,20,0.35)]"
                            : "bg-red-500 text-white shadow-[0_0_16px_rgba(255,111,97,0.35)]"
                        }`}
                      >
                        {busy ? "Saving…" : confirming.makeAdmin ? "Yes, make them a host" : "Yes, stop them"}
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
                  r.isAdmin && (
                    <button
                      type="button"
                      onClick={() => setPending({ userId: r.userId, makeAdmin: false })}
                      disabled={busy}
                      className="mt-3 min-h-11 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-black transition-colors border-red-400/30 text-red-300 bg-red-500/5 hover:bg-red-500/15"
                    >
                      <ShieldOff size={15} aria-hidden="true" />
                      Stop being a host
                    </button>
                  )
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
