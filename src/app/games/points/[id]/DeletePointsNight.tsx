"use client";

import { useState } from "react";
import { useRouter } from "@/lib/groups/nav";
import { Trash2 } from "@/components/icons";
import { toast } from "sonner";
import { askToConfirm } from "@/components/ConfirmDialog";
import { deletePointsNight } from "@/lib/points-nights-db";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useIsAdmin } from "@/lib/use-is-admin";

/** The host's way to take a points night back out. The database checks it's the host too. */
export default function DeletePointsNight({ id }: { id: string }) {
  const host = useIsAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  if (!host) return null;
  const remove = async () => {
    const sure = await askToConfirm({
      title: "Delete this night?",
      body: "Its points come off the league. This can't be undone.",
      confirmLabel: "Delete",
      tone: "danger",
    });
    if (!sure) return;
    setBusy(true);
    try {
      await deletePointsNight(createSupabaseBrowserClient(), id);
      toast.success("Night deleted.");
      router.push("/games");
      router.refresh();
    } catch {
      toast.error("That didn't delete. Try again.");
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={remove}
      disabled={busy}
      className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/10 px-4 text-sm font-bold text-white/70 transition-colors hover:border-red-500/50 hover:text-red-300 disabled:opacity-50"
    >
      <Trash2 size={16} aria-hidden /> {busy ? "Deleting…" : "Delete this night"}
    </button>
  );
}
