"use client";

// Self-service "Delete my account" (backlog F8). Deliberately kept visually
// separate from the Session card above it (its own "Leaving for good" heading,
// a top border + margin, and a muted de-emphasized trigger button) so a
// mis-tap near Logout can't land here — same spirit as how Reset sits apart
// from the everyday live-table controls, or how the old Reject link sat
// apart from Confirm. A single tap never deletes anything: it only opens a
// sheet that requires typing DELETE before the real (separately styled,
// disabled-until-confirmed) "Yes, delete it" button does anything.

import { askSite } from "@/lib/groups/ask-site";
import { useState } from "react";
import { useRouter } from "@/lib/groups/nav";
import { AlertTriangle, X } from "@/components/icons";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { unregisterThisBrowser } from "@/lib/web-push-client";
import { plainError } from "@/lib/plain-error";

const CONFIRM_WORD = "DELETE";

export default function DeleteAccountSection() {
  const [open, setOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  const close = () => {
    if (deleting) return;
    setOpen(false);
    setConfirmText("");
    setError("");
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError("");
    try {
      const res = await askSite("/api/account/delete", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };

      if (!res.ok || !data.ok) {
        setError(
          plainError(data.error, "That didn't work. Try again, and send us feedback if it keeps happening."),
        );
        setDeleting(false);
        return;
      }

      // The account is already gone server-side. Best-effort tidy-up of
      // this device's own push subscription, same as handleLogout above —
      // never block the redirect on it.
      await unregisterThisBrowser().catch(() => {});
      await createSupabaseBrowserClient().auth.signOut().catch(() => {});

      toast.success("Your account has been deleted. Your game history stays, listed under your name.");
      router.push("/");
      router.refresh();
    } catch {
      setError("That didn't work. Try again, and send us feedback if it keeps happening.");
      setDeleting(false);
    }
  };

  return (
    <div className="mt-10 pt-6 border-t border-white/5">
      <div className="flex items-center gap-2 mb-3">
        <AlertTriangle size={14} className="text-red-400/70" aria-hidden="true" />
        <h2 className="text-sm font-bold text-red-400/70">Leaving for good</h2>
      </div>

      <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-4 flex items-center justify-between gap-4 flex-wrap">
        <p className="text-sm text-white/60 max-w-md">
          Delete your login and saved payment details for good.
          Your game history stays, listed under your name.
        </p>
        <button
          onClick={() => setOpen(true)}
          className="shrink-0 min-h-11 px-4 rounded-xl bg-white/5 hover:bg-red-500/10 border border-white/10 hover:border-red-500/40 text-white/60 hover:text-red-400 font-bold text-sm transition-all"
        >
          Delete my account
        </button>
      </div>

      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          className="fixed inset-0 bg-black/80 backdrop-blur-md z-[100] flex items-center justify-center p-4"
          onClick={close}
        >
          <motion.div
            initial={{ scale: 0.95 }}
            animate={{ scale: 1 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#070909] border border-red-500/30 rounded-2xl max-w-sm w-full p-6"
          >
            <div className="flex items-start justify-between mb-2 gap-3">
              <h2 id="delete-account-title" className="text-xl font-black tracking-tight text-red-400">
                Delete your account?
              </h2>
              <button
                onClick={close}
                disabled={deleting}
                aria-label="Cancel"
                className="text-white/55 hover:text-white -mt-1 -mr-1 p-1 disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-white/60 text-sm mb-4">
              This is permanent. Your account, login and saved payment details are removed.
              Your game history stays, listed under your name.
            </p>

            <label
              htmlFor="delete-account-confirm"
              className="block text-sm font-bold text-white/75 mb-2"
            >
              Type DELETE to confirm
            </label>
            <input
              id="delete-account-confirm"
              type="text"
              value={confirmText}
              onChange={(e) => {
                setConfirmText(e.target.value);
                setError("");
              }}
              disabled={deleting}
              autoComplete="off"
              autoCapitalize="characters"
              placeholder="DELETE"
              className="w-full bg-black/40 border border-white/10 rounded-lg px-4 py-3 text-white placeholder-white/50 mb-4 focus:outline-none focus:border-red-400 focus:ring-1 focus:ring-red-400/50 transition-colors disabled:opacity-50"
            />

            {error && (
              <div role="alert" aria-live="polite" className="bg-red-400/10 border border-red-400/30 rounded-lg px-4 py-3 mb-4">
                <p className="text-sm font-semibold text-red-400">{error}</p>
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={close}
                disabled={deleting}
                className="flex-1 px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-white font-bold text-[15px] transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting || confirmText.trim().toUpperCase() !== CONFIRM_WORD}
                className="flex-1 px-4 py-2 bg-red-500/20 hover:bg-red-500/30 border border-red-500/50 rounded-lg text-red-400 font-bold text-[15px] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {deleting ? "Deleting…" : "Yes, delete it"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </div>
  );
}
