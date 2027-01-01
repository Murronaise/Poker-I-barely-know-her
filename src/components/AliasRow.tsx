"use client";

import { useState } from "react";
import { useRouter } from "@/lib/groups/nav";
import { Loader2 } from "@/components/icons";
import { SMALL_STOP } from "@/components/vault/kit";
import { ROW, RowWords } from "@/components/vault/Row";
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
    <li className={ROW}>
      <RowWords
        title={`${alias.aliasLower} is ${alias.canonicalName}`}
        detail={`${new Date(alias.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" })}${alias.createdByName ? `, by ${alias.createdByName}` : ""}`}
      />
      <button
        onClick={remove}
        disabled={pending}
        aria-label={`Stop counting ${alias.aliasLower} as ${alias.canonicalName}`}
        className={SMALL_STOP}
      >
        {pending && <Loader2 size={16} className="animate-spin" />}
        Remove
      </button>
    </li>
  );
}
