"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2, ArrowRight } from "lucide-react";
import { deleteAlias, type AliasRecord } from "@/lib/aliases-db";
import { toast } from "sonner";
import { askToConfirm } from "@/components/ConfirmDialog";
import { plainError } from "@/lib/plain-error";

export default function AliasRow({ alias }: { alias: AliasRecord }) {
  const [pending, setPending] = useState(false);
  const router = useRouter();

  const remove = async () => {
    if (pending) return;
    const sure = await askToConfirm({
      title: "Stop merging these names?",
      body: `“${alias.aliasLower}” will count as a separate player from ${alias.canonicalName} again. You can merge them back later.`,
      confirmLabel: "Stop merging",
      tone: "danger",
    });
    if (!sure) return;
    setPending(true);
    try {
      await deleteAlias(alias.aliasLower);
      toast.success("They're separate again.");
      router.refresh();
    } catch (err) {
      toast.error(plainError(err, "Couldn't separate them."));
      setPending(false);
    }
  };

  return (
    <li className="group relative flex items-center justify-between gap-3 px-4 py-3 hover:bg-white/[0.04] transition-colors">
      {/* Left edge rail lights purple on hover, like the other console lists. */}
      <span
        aria-hidden="true"
        className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-purple-400/0 group-hover:bg-purple-400 group-hover:shadow-[0_0_8px_rgba(192,132,252,0.8)] transition-colors"
      />
      <div className="min-w-0 flex flex-col gap-1">
        <div className="min-w-0 flex items-center gap-2 flex-wrap">
          <code className="text-xs text-white/60 bg-black/30 border border-white/5 rounded px-1.5 py-0.5">
            {alias.aliasLower}
          </code>
          <ArrowRight size={12} className="text-purple-400/50 shrink-0" aria-hidden="true" />
          <span className="text-sm font-bold text-purple-400 truncate">
            {alias.canonicalName}
          </span>
        </div>
        <span className="text-xs text-white/55 tabular-nums">
          {new Date(alias.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
          {alias.createdByName ? `, by ${alias.createdByName}` : ""}
        </span>
      </div>
      <button
        onClick={remove}
        disabled={pending}
        aria-label={`Stop counting ${alias.aliasLower} as ${alias.canonicalName}`}
        className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-9 rounded-md bg-white/5 hover:bg-red-500/10 border border-white/10 hover:border-red-500/40 text-white/70 hover:text-red-400 text-sm font-bold transition-colors disabled:opacity-50 shrink-0"
      >
        {pending ? <Loader2 size={10} className="animate-spin" /> : <Trash2 size={10} />}
        Remove
      </button>
    </li>
  );
}
