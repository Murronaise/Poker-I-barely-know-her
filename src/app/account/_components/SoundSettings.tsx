"use client";

// Sounds, on Me. The same settings as the speaker button at the table, kept on this phone.

import { useIsMounted } from "@/lib/use-hydration";
import { canSpeak, hush, say } from "@/lib/blind-voice";
import { playSound, setSoundSettings, useSoundSettings } from "@/lib/sound-pack";
import Fold from "@/components/vault/Fold";
import { WORDS } from "@/components/vault/kit";
import Switch from "@/components/vault/Switch";

export default function SoundSettings() {
  const { muted, volume, voice } = useSoundSettings();
  const mounted = useIsMounted();
  const pct = Math.round(volume * 100);
  return (
    <Fold icon="readout" title="Sounds" detail="Only on this phone" end={muted ? "Off" : "On"} tone={muted ? "plain" : "go"}>
      <Switch on={!muted} title="Sounds on" detail="Chips, rebuys and the blinds going up" onToggle={() => { setSoundSettings({ muted: !muted }); if (muted) playSound("resume"); else hush(); }} />
      <label className="flex min-h-14 items-center gap-4 border-b border-white/[0.08]">
        <span className="text-[17px] font-bold">Volume</span>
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
          className="h-11 min-w-0 flex-1 accent-[#7DFF62] disabled:opacity-30"
        />
        <span className="w-11 text-right text-[15px] text-[#C9C4B8]">{pct}%</span>
      </label>
      {mounted && canSpeak() && (
        <Switch on={voice} disabled={muted} title="Call the blinds out loud" detail="A voice says when they go up" onToggle={() => { setSoundSettings({ voice: !voice }); if (voice) hush(); else say("I'll call the blinds.", 0); }} />
      )}
      <button type="button" disabled={muted} onClick={() => playSound("level")} className={WORDS}>Play a test sound</button>
    </Fold>
  );
}
