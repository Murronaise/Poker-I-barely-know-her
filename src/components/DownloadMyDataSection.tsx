"use client";

// "Download my data" (roadmap Q3). A button on the Account page that asks the
// server for the signed-in player's own CSV (GET /api/account/export) and
// saves it. The server decides whose data it is — this component sends no
// id or name, it only triggers the download.

import { askSite } from "@/lib/groups/ask-site";
import { useState } from "react";
import { Brass } from "@/components/icons";
import { ROW, RowWords } from "@/components/vault/Row";
import { plainError } from "@/lib/plain-error";

export default function DownloadMyDataSection() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const download = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await askSite("/api/account/export", { cache: "no-store" });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(plainError(body?.error, "Couldn't download your data right now."));
        return;
      }
      const match = res.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = match?.[1] ?? "my-poker-data.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError("That didn't download. Check your signal and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={download} disabled={busy} className={`${ROW} disabled:opacity-60`}>
        <Brass name="download" size={27} />
        <RowWords title={busy ? "Preparing…" : "Download my data"} detail="A spreadsheet of every night you've played: what you bought in for and cashed out with, what was owed, and whether it's been paid" />
      </button>
      {error && <p role="alert" className="py-3 text-[15px] font-semibold text-[#FF6F61]">{error}</p>}
    </>
  );
}
