// Changing the photo on a player's page: picking one, framing it, and saving it.

import { plainError } from "@/lib/plain-error";
import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { toast } from "sonner";
import { clearPlayerAvatarsCache } from "@/lib/player-avatars";
import { refreshSharedDataSafely } from "@/lib/refresh-shared-data";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { DEFAULT_CROP, photoFileName, pickedPhotoProblem, renderCrop, type CropView } from "@/lib/avatar-crop";
import { getStoredPlayers, setAvatarPosition, defaultAvatarPosition } from "@/lib/local-store";
import { savePlayerPhoto } from "@/lib/player-card";

export function useAvatarUpload(params: {
  playerName: string;
  /** This player's avatar from the database, if they have one. */
  initialAvatarUrl: string | null;
  isMounted: boolean;
}) {
  const { playerName, initialAvatarUrl, isMounted } = params;

  // A picture set in this browser session (upload / preview). Takes priority
  // over the server's avatar.
  const [avatarOverride, setAvatarOverride] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  // A player added locally (when Supabase wasn't available) can still show
  // their saved avatar. Browser-only, so applied after mount.
  const localAvatar = useMemo(() => {
    if (!isMounted) return null;
    const stored = getStoredPlayers().find(
      (p) => p.name.toLowerCase() === playerName.toLowerCase(),
    );
    return stored?.avatarUrl ?? null;
  }, [isMounted, playerName]);
  const avatarUrl = avatarOverride ?? initialAvatarUrl ?? localAvatar;
  const setAvatarUrl = setAvatarOverride;
  // The picture being cropped (a freshly picked file, or the current avatar
  // when reframing). Nothing is uploaded until the player confirms the crop.
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropView, setCropView] = useState<CropView>(DEFAULT_CROP);
  const [cropReady, setCropReady] = useState(false);
  const [posBump, setPosBump] = useState(0); // makes the card read its framing again after a save
  const fileInputRef = useRef<HTMLInputElement>(null);

  const openCropper = (src: string) => {
    setCropView(DEFAULT_CROP);
    setCropReady(false);
    setCropSrc(src);
  };

  const closeCropper = useCallback(() => {
    setCropSrc((src) => {
      if (src?.startsWith("blob:")) URL.revokeObjectURL(src);
      return null;
    });
  }, []);

  // Close the cropper on Escape (unless a save is in flight)
  useEffect(() => {
    if (!cropSrc || isUploading) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeCropper();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [cropSrc, isUploading, closeCropper]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset the input so the same file can be re-selected if the upload
    // gets rejected (otherwise onChange won't fire twice in a row).
    e.target.value = "";

    // Validate before we kick off the upload. The bucket should reject the
    // same set of inputs server-side, but failing early avoids a hung
    // "uploading" state.
    const problem = pickedPhotoProblem(file);
    if (problem) {
      toast.error(problem);
      return;
    }

    openCropper(URL.createObjectURL(file));
  };

  // Cuts the chosen square out of the picture, uploads that, and saves it.
  // The crop is baked into the stored file, so everyone sees the framing the
  // player chose (not just this browser).
  const handleCropSave = async () => {
    if (!cropSrc || isUploading) return;
    try {
      setIsUploading(true);
      const toUpload = await renderCrop(cropSrc, cropView, "avatar");
      const uploadExt = toUpload.name.split(".").pop()?.toLowerCase() ?? "webp";

      // Use the SSR-aware client so the upload + upsert carry the user's
      // auth cookie. Storage RLS and the players-table policy reject
      // unauthenticated writes, which is what was happening with the plain
      // module client.
      const sb = createSupabaseBrowserClient();
      // The extension comes from our own rendered file, never from the
      // original filename.
      const fileName = photoFileName(playerName, uploadExt);

      const { error: uploadError } = await sb.storage
        .from("avatars")
        .upload(fileName, toUpload, { contentType: toUpload.type });

      if (uploadError) {
        console.error("Error uploading avatar:", uploadError);
        toast.error(plainError(uploadError, "Your photo didn't upload. Try again."));
        return;
      }

      const { data } = sb.storage.from("avatars").getPublicUrl(fileName);
      const upsertError = await savePlayerPhoto(sb, playerName, data.publicUrl);
      clearPlayerAvatarsCache();
      void refreshSharedDataSafely();
      if (upsertError) {
        console.error("Error saving avatar URL:", upsertError);
        toast.error(plainError(upsertError, "Your photo didn't save. Try again."));
        return;
      }
      // The new file is already framed, so drop any older per-browser framing
      // or it would be applied on top of the crop.
      setAvatarPosition(playerName, defaultAvatarPosition);
      setAvatarUrl(data.publicUrl);
      setPosBump((n) => n + 1);
      closeCropper();
      toast.success("New photo saved.");
    } catch (error) {
      console.error("Error uploading avatar:", error);
      toast.error(plainError(error, "Your photo didn't upload. Try again."));
    } finally {
      setIsUploading(false);
    }
  };

  return {
    avatarUrl,
    setAvatarUrl,
    isUploading,
    cropSrc,
    cropView,
    setCropView,
    cropReady,
    setCropReady,
    posBump,
    fileInputRef,
    openCropper,
    closeCropper,
    handleFileChange,
    handleCropSave,
  };
}
