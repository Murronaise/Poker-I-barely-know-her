"use client";

// "Download my data" (roadmap Q3). A button on the Account page that asks the
// server for the signed-in player's own CSV (GET /api/account/export) and
// saves it. The server decides whose data it is — this component sends no
// id or name, it only triggers the download.

import { askSite } from "@/lib/groups/ask-site";
import { useState } from "react";
import { Download } from "@/components/icons";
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
    <section
      aria-labelledby="my-data-heading"
      className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-6"
    >
      <h2 id="my-data-heading" className="text-lg font-black tracking-tight mb-2">Your data</h2>
      <p className="text-sm text-white/60 mb-5 max-w-xl">
        Download a spreadsheet of every game you&apos;ve played: what you bought in for,
        cashed out with, what it left you owing or owed, and whether it&apos;s been paid.
        It only includes your own games.
      </p>
      <button
        type="button"
        onClick={download}
        disabled={busy}
        className="bg-[#7DFF62]/10 hover:bg-[#7DFF62]/20 border border-[#7DFF62]/50 text-[#7DFF62] font-black text-[15px] min-h-12 px-5 rounded-xl transition-colors flex items-center gap-2 disabled:opacity-50"
      >
        <Download size={16} aria-hidden="true" />
        {busy ? "Preparing…" : "Download my data"}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-400 mt-3">{error}</p>
      )}
    </section>
  );
}
