"use client";

// A code for the middle of the table. Players point their camera at it and get
// the live game on their own phone, where they can ask for a rebuy or send a count.

import { siteAddress } from "@/lib/groups/ask-site";
import { useEffect, useState } from "react";
import { Copy, Share2 } from "@/components/icons";
import { toast } from "sonner";
import { PILL, PILL_OFF } from "./cardSheet";
import ToolSheet from "./ToolSheet";

export default function ScanCodeSheet({ gameId, onClose }: { gameId: string; onClose: () => void }) {
  const link = `${window.location.origin}${siteAddress(`/games/${gameId}/watch`)}`;
  const [code, setCode] = useState<{ size: number; path: string } | null>(null);
  const [failed, setFailed] = useState(false);

  // Only fetched when somebody opens this.
  useEffect(() => {
    let live = true;
    import("@/lib/qr-path").then(
      ({ qrPath }) => live && setCode(qrPath(link)),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [link]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copied.");
    } catch {
      toast.error("Couldn't copy it. The code still works.");
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: "Tonight's game", url: link });
    } catch {
      // Changed their mind.
    }
  };

  return (
    <ToolSheet title="Scan for the table" onClose={onClose}>
      <p className="text-sm text-white/75">
        Point your phone&apos;s camera at this to follow the game. If you&apos;re playing, you can ask for a rebuy and send your chip count too. It asks you to log in the first time.
      </p>
      {/* Black on white with a clear edge: what phone cameras read best. */}
      <div className="mx-auto mt-4 flex aspect-square w-[min(80vw,320px)] items-center justify-center rounded-[1.75rem] bg-white p-6 shadow-[0_0_0_3px_#7DFF62,0_0_40px_rgba(57,255,20,0.35)]">
        {code ? (
          <svg viewBox={`0 0 ${code.size} ${code.size}`} className="h-full w-full" role="img" aria-label="Code that opens the live game" shapeRendering="crispEdges">
            <path d={code.path} fill="#05070a" />
          </svg>
        ) : (
          <p className="text-center text-sm font-bold text-black/70">{failed ? "Couldn't draw the code. Share the link instead." : ""}</p>
        )}
      </div>
      <div className="mt-5 flex gap-2">
        {typeof navigator.share === "function" && (
          <button type="button" onClick={share} className={`${PILL} min-h-12 flex-1 justify-center ${PILL_OFF}`}>
            <Share2 size={16} /> Share the link
          </button>
        )}
        <button type="button" onClick={copy} className={`${PILL} min-h-12 flex-1 justify-center ${PILL_OFF}`}>
          <Copy size={16} /> Copy the link
        </button>
      </div>
    </ToolSheet>
  );
}
