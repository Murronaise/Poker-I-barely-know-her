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
import { Brass, X } from "@/components/icons";
import { FIELD, PLAIN, STOP } from "@/components/vault/kit";
import { ROW, RowWords } from "@/components/vault/Row";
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
    <>
      <button type="button" onClick={() => setOpen(true)} className={ROW}>
        <Brass name="bin" size={27} />
        <RowWords title="Delete my account" detail="Your login and payment details go for good. Your game history stays, under your name" />
      </button>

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
            className="w-full max-w-sm rounded-[20px] bg-[linear-gradient(#15171A,#070909_120px)] p-6 shadow-[0_0_0_1px_#59636B,0_20px_60px_#000]"
          >
            <div className="flex items-start justify-between mb-2 gap-3">
              <h2 id="delete-account-title" className="text-[22px] font-bold leading-tight">
                Delete your account?
              </h2>
              <button
                onClick={close}
                disabled={deleting}
                aria-label="Cancel"
                className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center text-[#C9C4B8] hover:text-white disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            <p className="mb-4 text-[15px] leading-snug text-[#C9C4B8]">
              This is permanent. Your account, login and saved payment details are removed.
              Your game history stays, listed under your name.
            </p>

            <label
              htmlFor="delete-account-confirm"
              className="mb-1.5 block text-[15px] font-semibold"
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
              className={`${FIELD} mb-4`}
            />

            {error && (
              <p role="alert" className="mb-4 text-[15px] font-semibold text-[#FF6F61]">{error}</p>
            )}

            <div className="flex gap-3">
              <button
                onClick={close}
                disabled={deleting}
                className={`${PLAIN} flex-1`}
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting || confirmText.trim().toUpperCase() !== CONFIRM_WORD}
                className={`${STOP} flex-1`}
              >
                {deleting ? "Deleting…" : "Yes, delete it"}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </>
  );
}
