"use client";

// Sound button + popover: mute, a volume slider and a test chime. Settings
// are saved per device (see lib/sound-pack), so the TV can stay loud while
// phones following the game are quiet or muted.

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Volume1, Volume2, VolumeX } from "lucide-react";
import { playSound, setSoundSettings, useSoundSettings } from "@/lib/sound-pack";

export default function SoundControl({
  className = "",
  align = "right",
  side = "top",
}: {
  className?: string;
  /** Which edge the popover lines up with. */
  align?: "left" | "right";
  /** Open above the button (bottom-of-screen controls) or below it (headers). */
  side?: "top" | "bottom";
}) {
  const { muted, volume } = useSoundSettings();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  // Close on outside tap or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const Icon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const pct = Math.round(volume * 100);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={muted ? "Sound off. Sound settings" : `Sound ${pct}%. Sound settings`}
        title="Sound"
        className={className}
      >
        <Icon size={16} className={muted ? "text-white/30" : "text-white/70"} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={panelId}
            role="dialog"
            aria-label="Sound settings"
            initial={{ opacity: 0, y: side === "top" ? 6 : -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: side === "top" ? 6 : -6, scale: 0.97, transition: { duration: 0.12 } }}
            transition={{ type: "spring", damping: 24, stiffness: 320 }}
            className={`absolute ${side === "top" ? "bottom-full mb-2" : "top-full mt-2"} z-50 w-60 rounded-xl border border-white/10 bg-[#0E1117]/95 backdrop-blur-xl p-3.5 shadow-[0_12px_40px_rgba(0,0,0,0.6),0_0_24px_rgba(57,255,20,0.12)] ${
              align === "right" ? "right-0" : "left-0"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-[10px] font-black tracking-widest uppercase text-white/50">
                Sound on this device
              </p>
              <button
                type="button"
                role="switch"
                aria-checked={!muted}
                aria-label="Sound on"
                onClick={() => {
                  setSoundSettings({ muted: !muted });
                  if (muted) playSound("resume");
                }}
                className={`relative w-10 h-6 rounded-full border transition-colors shrink-0 ${
                  muted ? "bg-white/10 border-white/15" : "bg-[#39FF14]/30 border-[#39FF14]/60"
                }`}
              >
                <span
                  className={`absolute top-0.5 w-4.5 h-4.5 rounded-full transition-all ${
                    muted ? "left-0.5 bg-white/50" : "left-[18px] bg-[#39FF14]"
                  }`}
                />
              </button>
            </div>

            <label className="mt-3 flex items-center gap-2.5">
              <span className="sr-only">Volume</span>
              <VolumeX size={13} className="text-white/30 shrink-0" aria-hidden="true" />
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={pct}
                disabled={muted}
                onChange={(e) => setSoundSettings({ volume: Number(e.target.value) / 100 })}
                // Let them hear the new level once they let go.
                onPointerUp={() => playSound("buyin")}
                onKeyUp={() => playSound("buyin")}
                className="flex-1 accent-[#39FF14] disabled:opacity-30"
              />
              <Volume2 size={13} className="text-white/30 shrink-0" aria-hidden="true" />
              <span className="w-8 text-right font-mono text-[11px] text-white/60">{pct}%</span>
            </label>

            <div className="mt-3 flex items-center justify-between gap-2">
              <p className="text-[10px] text-white/35 leading-snug">
                Saved on this device only.
              </p>
              <button
                type="button"
                disabled={muted}
                onClick={() => playSound("level")}
                className="px-2.5 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-[10px] font-black tracking-widest uppercase text-white/70 disabled:opacity-30 transition-colors"
              >
                Test
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
