"use client";

import { useState } from "react";
import { useRouter } from "@/lib/groups/nav";
import { FIELD, WORDS } from "@/components/vault/kit";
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
    <div className="pt-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`${WORDS} w-full justify-center`}
      >
        No password? Use the link you were sent
      </button>
      {open && (
        <div className="rise-in pb-1">
          <p id="paste-link-hint" className="mb-3 mt-1 text-[15px] leading-snug text-[#C9C4B8]">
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
            className={FIELD}
          />
          {wrong && <p role="alert" className="mt-2 text-[15px] font-semibold text-red-400">There&apos;s no link in that. Copy the whole message and try again.</p>}
        </div>
      )}
    </div>
  );
}
