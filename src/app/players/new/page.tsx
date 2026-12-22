"use client";

import { DEFAULT_CROP, renderCrop, type CropView } from "@/lib/avatar-crop";
import { clearPlayerAvatarsCache } from "@/lib/player-avatars";
import { refreshSharedDataSafely } from "@/lib/refresh-shared-data";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Camera, User, Save, UserPlus, Spade, Sparkles, Crop, ImagePlus } from "lucide-react";
import { motion } from "framer-motion";
import PlayerAvatar from "@/components/PlayerAvatar";
import AvatarCropper from "@/components/AvatarCropper";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { addStoredPlayer } from "@/lib/local-store";
import { toast } from "sonner";
import BackLink from "@/components/BackLink";

export default function NewPlayerPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [cropView, setCropView] = useState<CropView>(DEFAULT_CROP);
  // Live, already-cropped preview for the round avatar on the left.
  const [croppedPreview, setCroppedPreview] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarClick = () => fileInputRef.current?.click();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setAvatarUrl(objectUrl);
    setCropView(DEFAULT_CROP);
    setSelectedFile(file);
  };

  // Re-render the small preview a moment after the player stops dragging.
  useEffect(() => {
    if (!avatarUrl) return;
    let cancelled = false;
    let made: string | null = null;
    const t = setTimeout(async () => {
      try {
        const f = await renderCrop(avatarUrl, cropView);
        if (cancelled) return;
        made = URL.createObjectURL(f);
        setCroppedPreview((old) => {
          if (old) URL.revokeObjectURL(old);
          return made;
        });
      } catch {
        /* the cropper itself shows load problems */
      }
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [avatarUrl, cropView]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;

    try {
      setIsUploading(true);
      let finalAvatarUrl: string | null = avatarUrl;
      // Only a real storage link goes to the database (it refuses anything
      // else); a failed upload leaves the shared row without a photo
      // rather than saving this browser's temporary blob: preview link.
      let uploadedUrl: string | null = null;
      let dbSucceeded = false;
      let dbDenied = false;

      // Use the SSR-aware client so the upload + insert carry the signed-in
      // user's auth cookie. The players-table RLS policy only lets admins
      // add roster rows; the plain module client has no session (it reads
      // localStorage, not cookies) and would always be rejected.
      const sb = isSupabaseConfigured ? createSupabaseBrowserClient() : supabase;

      // 1. Try Supabase storage upload (best effort)
      if (selectedFile) {
        // Bake the player's chosen crop into a small square picture, so the
        // framing shows up the same for everyone.
        const toUpload = await renderCrop(
          avatarUrl ?? URL.createObjectURL(selectedFile),
          cropView,
          trimmed.replace(/ /g, "-").toLowerCase() || "avatar",
        );
        const fileExt = toUpload.name.split(".").pop();
        const fileName = `${trimmed.replace(/ /g, "-").toLowerCase()}-${Math.random()}.${fileExt}`;
        const { error: uploadError } = await sb.storage
          .from("avatars")
          .upload(fileName, toUpload);
        if (!uploadError) {
          const { data } = sb.storage.from("avatars").getPublicUrl(fileName);
          finalAvatarUrl = data.publicUrl;
          uploadedUrl = data.publicUrl;
        }
      }

      // 2. Try Supabase DB insert. Only "not an admin" (or no Supabase at
      //    all) falls back to this browser; anything else stays on the form.
      if (isSupabaseConfigured) {
        const { error: dbError } = await sb
          .from("players")
          .insert([{ name: trimmed, avatar_url: uploadedUrl }]);
        if (!dbError) {
          dbSucceeded = true;
          clearPlayerAvatarsCache();
          void refreshSharedDataSafely();
        }
        // 42501 = RLS rejection: the viewer isn't an admin.
        else if (dbError.code === "42501") dbDenied = true;
        else {
          console.error("Error creating player:", dbError);
          toast.error(
            dbError.code === "23505"
              ? `The name "${trimmed}" is already taken.`
              : "Couldn't save the player. Try again?",
          );
          return;
        }
      }

      // 3. Persist to localStorage so the player shows up in the roster.
      //    A blob: preview link dies with this tab, so it is never stored.
      addStoredPlayer({
        name: trimmed,
        avatarUrl: finalAvatarUrl?.startsWith("blob:") ? null : finalAvatarUrl,
        createdAt: Date.now(),
      });

      toast.success(
        dbSucceeded ? `${trimmed} added` : `${trimmed} added locally`,
        {
          description: dbSucceeded
            ? undefined
            : dbDenied
              ? "Only an admin can add players to the shared roster — saved to this browser."
              : "Supabase unavailable — saved to this browser.",
        }
      );

      router.push("/players");
    } catch (error) {
      console.error("Error creating player:", error);
      toast.error("Couldn't save the player. Try again?");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="flex-1 md:min-h-0 md:overflow-auto bg-[radial-gradient(circle_at_top,_rgba(57,255,20,0.05)_0%,_rgba(14,17,23,1)_60%)] text-[#FAFAFA] px-4 md:px-6 xl:px-12 py-5"
    >
      <div className="max-w-3xl mx-auto">
        <BackLink fallbackHref="/players" fallbackLabel="Players" className="mb-4 shrink-0" />

        {/* Press header: this page mints a brand-new player card */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="flex items-center gap-3 mb-5 shrink-0"
        >
          <div className="relative shrink-0 rounded-xl p-[1.5px] bg-[conic-gradient(from_200deg,#39FF14,#22d3ee,rgba(255,255,255,0.15),#facc15,#39FF14)] shadow-[0_0_20px_rgba(57,255,20,0.2)]">
            <div className="p-2.5 rounded-[10.5px] bg-[#10141b]">
              <UserPlus className="text-[#39FF14]" size={22} />
            </div>
          </div>
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-black tracking-[0.14em] uppercase text-[#39FF14]/70">
              <Spade size={11} aria-hidden="true" />
              Card press · new issue
            </p>
            <h1 className="text-2xl md:text-4xl font-black tracking-tight uppercase leading-none mt-1">
              Add New Player
            </h1>
            <p className="text-white/60 text-sm md:text-base mt-2">
              Pick a photo, frame it, name them, and print their rookie card.
            </p>
          </div>
        </motion.div>

        <form onSubmit={handleSave} className="grid md:grid-cols-2 gap-5 md:gap-6 items-start">
          {/* Left: the rookie card being printed, plus name + save */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08 }}
            className="flex flex-col gap-4"
          >
            {/* Foil-edged card preview (sibling of the Player Profile card) */}
            <div className="rounded-3xl p-[1.5px] bg-[linear-gradient(135deg,#39FF14,rgba(34,211,238,0.35)_40%,rgba(255,255,255,0.1)_60%,rgba(250,204,21,0.55))] shadow-[0_0_40px_rgba(57,255,20,0.08)]">
              <div className="relative rounded-[22.5px] bg-[linear-gradient(160deg,#16241c,#10141b_60%)] px-5 pt-4 pb-5">
                {/* Holographic sheen + fine card texture */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-[22.5px] overflow-hidden">
                  <div className="absolute -inset-y-10 -left-1/3 w-2/3 rotate-12 bg-[linear-gradient(90deg,transparent,rgba(34,211,238,0.07),rgba(57,255,20,0.06),rgba(250,204,21,0.05),transparent)] blur-xl" />
                  <div className="absolute inset-0 opacity-[0.35] bg-[repeating-linear-gradient(135deg,rgba(255,255,255,0.025)_0_1px,transparent_1px_7px)]" />
                </div>
                <FoilCorner className="top-2 left-2" />
                <FoilCorner className="top-2 right-2 rotate-90" />
                <FoilCorner className="bottom-2 right-2 rotate-180" />
                <FoilCorner className="bottom-2 left-2 -rotate-90" />

                {/* Card strip */}
                <div className="relative flex items-center justify-between gap-2 mb-4 pl-2 pr-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black tracking-[0.14em] uppercase text-white/55">
                    <Spade size={11} className="text-[#39FF14]/70" aria-hidden="true" />
                    Player card
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-black tracking-wider uppercase text-yellow-300 bg-yellow-400/10 border border-yellow-400/30 rounded-full px-2 py-0.5">
                    <Sparkles size={10} aria-hidden="true" />
                    Rookie
                  </span>
                </div>

                {/* Portrait: click to upload / replace */}
                <div className="relative flex flex-col items-center">
                  <div
                    className="relative group cursor-pointer"
                    onClick={handleAvatarClick}
                  >
                    <input
                      type="file"
                      ref={fileInputRef}
                      className="hidden"
                      accept="image/*"
                      onChange={handleFileChange}
                    />
                    <div
                      className={`rounded-full p-[3px] bg-[conic-gradient(from_200deg,#39FF14,#22d3ee,rgba(255,255,255,0.15),#facc15,#39FF14)] shadow-[0_0_28px_rgba(57,255,20,0.25)] transition-all duration-300 ${
                        isUploading ? "animate-pulse" : "group-hover:shadow-[0_0_34px_rgba(57,255,20,0.5)]"
                      }`}
                    >
                      <div
                        className={`w-32 h-32 rounded-full border-[3px] border-[#10141b] overflow-hidden transition-all duration-300 ${
                          isUploading ? "opacity-70" : ""
                        }`}
                      >
                        <PlayerAvatar
                          name={name || "?"}
                          avatarUrl={croppedPreview ?? avatarUrl}
                          size={128}
                          position={{ x: 50, y: 50, scale: 1 }}
                          festiveHat="none"
                        />
                      </div>
                    </div>

                    <div className="absolute inset-[3px] bg-black/60 rounded-full flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <Camera className="text-white mb-1" size={20} />
                      <span className="text-xs font-bold tracking-widest uppercase text-white">
                        {avatarUrl ? "Replace" : "Upload"}
                      </span>
                    </div>
                    {/* Always-visible camera chip, since phones have no hover */}
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0.5 right-0.5 flex h-8 w-8 items-center justify-center rounded-full bg-[#39FF14] text-black ring-[3px] ring-[#121a17] shadow-[0_0_12px_rgba(57,255,20,0.5)]"
                    >
                      <Camera size={15} />
                    </span>
                  </div>
                  <p className="text-xs text-white/55 mt-3 font-bold tracking-wider uppercase">
                    Tap to {avatarUrl ? "replace" : "upload"} photo
                  </p>

                  {/* Nameplate: prints the name as it's typed */}
                  <div className="mt-3 w-full border-t border-dashed border-white/10 pt-3 text-center">
                    <p
                      className={`text-xl md:text-2xl font-black uppercase tracking-tight leading-tight break-words transition-colors ${
                        name.trim() ? "text-white" : "text-white/20"
                      }`}
                    >
                      {name.trim() ? name.trim() : "Your name here"}
                    </p>
                    <p className="mt-1 text-xs font-black tracking-[0.14em] uppercase text-[#39FF14]/60">
                      {name.trim() ? "Ready to print" : "Awaiting name"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="new-player-name" className="flex items-center gap-2 text-sm font-bold text-white/70 uppercase tracking-widest mb-2">
                <User size={14} className="text-[#39FF14]" />
                Player Name
              </label>
              <input
                id="new-player-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Phil Ivey"
                className="w-full bg-black/40 backdrop-blur-xl border border-white/10 rounded-xl px-3 py-3 text-base text-white font-bold focus:outline-none focus:border-[#39FF14] focus:ring-1 focus:ring-[#39FF14] transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={isUploading || !name.trim()}
              className={`w-full py-3.5 rounded-xl font-black text-lg tracking-widest uppercase flex items-center justify-center gap-3 transition-all ${
                name.trim() && !isUploading
                  ? "bg-[#39FF14] text-black hover:bg-[#32e011] shadow-[0_0_30px_rgba(57,255,20,0.4)]"
                  : "bg-white/10 text-white/50 cursor-not-allowed"
              }`}
            >
              {isUploading ? (
                <span className="animate-pulse">Saving...</span>
              ) : (
                <>
                  <Save size={18} />
                  Save Player
                </>
              )}
            </button>
          </motion.div>

          {/* Right: framing station — the cropper once an image is picked */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.16 }}
            className="bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl p-5"
          >
            <div className="flex items-center gap-2 mb-4">
              <div className="p-1.5 rounded-lg border shrink-0 bg-cyan-400/10 border-cyan-400/30">
                <Crop size={14} className="text-cyan-400" />
              </div>
              <h3 className="text-sm font-black tracking-widest uppercase">Frame the Photo</h3>
              <span aria-hidden="true" className="ml-1 h-px flex-1 bg-gradient-to-r from-white/15 to-transparent" />
            </div>
            {avatarUrl ? (
              <AvatarCropper
                src={avatarUrl}
                size={200}
                view={cropView}
                onViewChange={setCropView}
              />
            ) : (
              <button
                type="button"
                onClick={handleAvatarClick}
                className="group relative w-full flex flex-col items-center justify-center gap-3 text-center rounded-2xl bg-black/30 border border-white/10 hover:border-[#39FF14]/40 transition-colors"
                style={{ minHeight: 240 }}
              >
                {/* Printer's crop marks */}
                <CropMark className="top-3 left-3" />
                <CropMark className="top-3 right-3 rotate-90" />
                <CropMark className="bottom-3 right-3 rotate-180" />
                <CropMark className="bottom-3 left-3 -rotate-90" />
                <span className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-dashed border-white/15 group-hover:border-[#39FF14]/50 transition-colors">
                  <ImagePlus size={28} className="text-white/50 group-hover:text-[#39FF14] transition-colors" />
                </span>
                <span className="text-sm font-black tracking-widest uppercase text-white/60 group-hover:text-white transition-colors">
                  Choose a photo
                </span>
                <span className="text-sm text-white/60 px-6">
                  Then drag and zoom it into the circle here.
                </span>
              </button>
            )}
          </motion.div>
        </form>
      </div>
    </motion.main>
  );
}

/** An L-shaped foil bracket for a corner of the rookie card. */
function FoilCorner({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute h-3.5 w-3.5 rounded-tl-md border-t-2 border-l-2 border-[#39FF14]/45 ${className}`}
    />
  );
}

/** A thin printer's crop mark for a corner of the empty framing area. */
function CropMark({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute h-4 w-4 border-t border-l border-white/25 ${className}`}
    />
  );
}
