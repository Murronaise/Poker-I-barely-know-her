"use client";

import { useState } from "react";
import { useRouter } from "@/lib/groups/nav";
import { Loader2 } from "@/components/icons";
import { SMALL_GO } from "@/components/vault/kit";
import { restoreGame } from "@/lib/soft-delete-db";
import { clearGameStoreCache } from "@/lib/game-store";
import { toast } from "sonner";
import { plainError } from "@/lib/plain-error";

export default function RestoreButton({ gameId }: { gameId: string }) {
  const [pending, setPending] = useState(false);
  const router = useRouter();

  const handleClick = async () => {
    if (pending) return;
    setPending(true);
    try {
      await restoreGame(gameId);
      clearGameStoreCache();
      toast.success("Game restored.");
      router.refresh();
    } catch (err) {
      console.error("[restore] failed", err);
      toast.error(plainError(err, "That didn't work. Check your signal and try again."));
      setPending(false);
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={pending}
      className={SMALL_GO}
    >
      {pending && <Loader2 size={16} className="animate-spin" />}
      {pending ? "Restoring" : "Restore"}
    </button>
  );
}
