"use client";

import { plainError } from "@/lib/plain-error";
import { DEFAULT_CROP, photoFileName, pickedPhotoProblem, renderCrop, type CropView } from "@/lib/avatar-crop";
import { clearPlayerAvatarsCache } from "@/lib/player-avatars";
import { refreshSharedDataSafely } from "@/lib/refresh-shared-data";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "@/lib/groups/nav";
import { Brass } from "@/components/icons";
import PlayerCard from "@/components/vault/PlayerCard";
import { FIELD, GO, PLAIN } from "@/components/vault/kit";
import AvatarCropper from "@/components/AvatarCropper";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { addStoredPlayer } from "@/lib/local-store";
import { toast } from "sonner";
import BackLink from "@/components/BackLink";
import { addPlayerCard } from "@/lib/player-card";

export default function NewPlayerPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [cropView, setCropView] = useState<CropView>(DEFAULT_CROP);
  // Live, already-cropped, for the card.
  const [croppedPreview, setCroppedPreview] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarClick = () => fileInputRef.current?.click();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    const problem = pickedPhotoProblem(file);
    if (problem) {
      toast.error(problem);
      return;
    }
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
        );
        const fileName = photoFileName(trimmed, toUpload.name.split(".").pop() ?? "webp");
        const { error: uploadError } = await sb.storage
          .from("avatars")
          .upload(fileName, toUpload, { contentType: toUpload.type });
        if (uploadError) {
          console.error("Error uploading photo:", uploadError);
        } else {
          const { data } = sb.storage.from("avatars").getPublicUrl(fileName);
          finalAvatarUrl = data.publicUrl;
          uploadedUrl = data.publicUrl;
        }
      }

      // 2. Add them to the database. If that fails, stay on the form with what was typed.
      if (isSupabaseConfigured) {
        const dbError = await addPlayerCard(sb, trimmed, uploadedUrl);
        if (!dbError) {
          dbSucceeded = true;
          clearPlayerAvatarsCache();
          void refreshSharedDataSafely();
        }
        // Only a host can open this page, so a refusal means the login ran out.
        else {
          console.error("Error creating player:", dbError);
          toast.error(
            dbError.code === "23505"
              ? `The name "${trimmed}" is already taken.`
              : plainError(dbError, "Couldn't save the player. Try again."),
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
        dbSucceeded ? `${trimmed} added` : `${trimmed} added on this phone`,
        {
          description: dbSucceeded
            ? selectedFile && !uploadedUrl
              ? "Their photo didn't upload, though. You can add it on their page."
              : undefined
            : "Nobody else will see them.",
        }
      );

      router.push("/players");
    } catch (error) {
      console.error("Error creating player:", error);
      toast.error(plainError(error, "Couldn't save the player. Try again."));
    } finally {
      setIsUploading(false);
    }
  };

  const written = name.trim();
  return (
    <main className="flex-1 md:min-h-0 md:overflow-y-auto bg-[#070909] text-white">
      <div className="relative mx-auto w-full max-w-[520px] pb-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[url(/vault/wall.webp)] bg-cover bg-top brightness-[0.7] [mask-image:linear-gradient(#000_60%,transparent)]" />
        <div className="relative">
          <div className="px-5 pt-1">
            <BackLink fallbackHref="/players" fallbackLabel="Players" />
            <h1 className="mt-2 text-[26px] font-bold leading-tight">Add a player</h1>
            <p className="mt-1 text-[15px] leading-snug text-[#C9C4B8]">Give them a name and a photo, and their card&apos;s made.</p>
          </div>

          <form onSubmit={handleSave}>
            <div className="relative mt-2">
              <PlayerCard
                name={written || "Their name"}
                photoOf={written || "?"}
                avatarUrl={croppedPreview ?? avatarUrl}
                line={written ? "Ready to play" : "Needs a name"}
                corner={<span className="shrink-0 text-[14.5px] font-semibold text-[#E8C98F]">New</span>}
              />
              {/* The whole card takes a tap, so a photo's easy to add. */}
              <button type="button" onClick={handleAvatarClick} aria-label={avatarUrl ? "Change the photo" : "Add a photo"} className="absolute inset-y-4 left-1/2 w-[60%] -translate-x-1/2 rounded-2xl" />
            </div>
            <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleFileChange} />
            <div className="mt-3 text-center">
              <button type="button" onClick={handleAvatarClick} className={PLAIN}>
                <Brass name="camera" size={22} />
                {avatarUrl ? "Change the photo" : "Add a photo"}
              </button>
            </div>

            {avatarUrl && (
              <section aria-label="Frame the photo" className="mt-6 px-5">
                <h2 className="text-[19px] font-bold">Frame the photo</h2>
                <p className="mb-3 mt-1 text-[14.5px] text-[#C9C4B8]">Drag and zoom it into the circle.</p>
                <AvatarCropper src={avatarUrl} size={200} view={cropView} onViewChange={setCropView} />
              </section>
            )}

            <div className="mt-6 px-5">
              <label htmlFor="new-player-name" className="mb-2 block text-[17px] font-bold">
                Name
              </label>
              <input id="new-player-name" type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Such as Phil Ivey" className={FIELD} />
              <button type="submit" disabled={isUploading || !written} className={`mt-5 w-full ${GO}`}>
                {isUploading ? "Saving…" : "Save player"}
              </button>
              {!written && <p className="mt-2 text-center text-[14.5px] text-[#C9C4B8]">They need a name first. A photo can wait.</p>}
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}
