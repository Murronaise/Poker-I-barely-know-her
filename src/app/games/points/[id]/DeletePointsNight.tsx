"use client";

import { useState } from "react";
import { useRouter } from "@/lib/groups/nav";
import { Brass } from "@/components/icons";
import { ROW, RowWords } from "@/components/vault/Row";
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
      className={`${ROW} disabled:opacity-60`}
    >
      <Brass name="bin" size={27} />
      <RowWords title={busy ? "Deleting…" : "Delete this night"} detail="Takes its points off the league for good" />
    </button>
  );
}
