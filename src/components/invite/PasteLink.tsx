"use client";

import { useState } from "react";
import { useRouter } from "@/lib/groups/nav";
import { Link2 } from "@/components/icons";
import { doorInputClass } from "@/app/(auth)/_components/ClubDoor";
import { inviteCodeIn } from "@/lib/invite-words";

/**
 * For anyone without a password. It's also the only way into an iPhone's
 * home-screen app with a link, because tapping one always opens Safari.
 */
export default function PasteLink() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const change = (value: string) => {
    setText(value);
    const code = inviteCodeIn(value);
    if (code) router.push(`/in/${code}`);
  };
  const wrong = text.trim().length > 20 && !inviteCodeIn(text);

  return (
    <div className="mt-5 border-t border-white/10 pt-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center justify-center gap-2 text-sm font-bold text-cyan-300 hover:text-cyan-200"
      >
        <Link2 size={16} aria-hidden="true" /> No password? Use the link you were sent
      </button>
      {open && (
        <div className="rise-in pb-1">
          <p id="paste-link-hint" className="mb-3 text-sm leading-relaxed text-white/70">
            Copy the message from your host and paste it here. Each link works once, so if yours has been used, ask for another.
          </p>
          <input
            aria-label="Your host's message or link"
            aria-describedby="paste-link-hint"
            aria-invalid={wrong || undefined}
            autoFocus
            value={text}
            onChange={(e) => change(e.target.value)}
            placeholder="Paste it here"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className={doorInputClass}
          />
          {wrong && <p role="alert" className="mt-2 text-sm font-semibold text-red-300">There&apos;s no link in that. Copy the whole message and try again.</p>}
        </div>
      )}
    </div>
  );
}
