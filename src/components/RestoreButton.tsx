"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Undo2 } from "lucide-react";
import { restoreGame } from "@/lib/soft-delete-db";
import { undeleteGame } from "@/lib/local-store";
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
      // Also clear the local fallback so it doesn't immediately
      // re-shadow the now-restored game on next render.
      undeleteGame(gameId);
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
      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-11 rounded-lg bg-cyan-400/10 hover:bg-cyan-400/20 border border-cyan-400/40 hover:border-cyan-400/70 hover:shadow-[0_0_14px_rgba(34,211,238,0.25)] text-cyan-300 font-black text-sm transition-[color,background-color,border-color,box-shadow] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:shadow-none shrink-0"
    >
      {pending ? <Loader2 size={12} className="animate-spin" /> : <Undo2 size={12} />}
      {pending ? "Restoring" : "Restore"}
    </button>
  );
}
