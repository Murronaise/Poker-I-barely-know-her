// The avatar upload/crop/reframe flow for the profile page — split out of
// ProfileClient.tsx. Pure relocation: every comment, variable name and line
// of logic below is copied unchanged from ProfileClient; only the closures
// became explicit inputs (`playerName`, `initialAvatarUrl`, `isMounted`,
// `canEdit`) and outputs (everything returned). ProfileClient destructures
// the return value using these exact same names, so the avatar/crop JSX
// (the card portrait, the options menu, the crop dialog) is an unchanged
// reference to the same values, just sourced from the hook instead of local
// state.

import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { toast } from "sonner";
import { clearPlayerAvatarsCache } from "@/lib/player-avatars";
import { refreshSharedDataSafely } from "@/lib/refresh-shared-data";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { DEFAULT_CROP, renderCrop, type CropView } from "@/lib/avatar-crop";
import { getStoredPlayers, setAvatarPosition, defaultAvatarPosition } from "@/lib/local-store";

// Storage bucket rejects anything outside this set, but doing the check
// client-side gives users a fast error message and avoids burning their
// upload quota on a doomed request.
const AVATAR_MAX_BYTES = 4 * 1024 * 1024; // 4 MB
const AVATAR_ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const AVATAR_ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif"]);

export function useAvatarUpload(params: {
  playerName: string;
  /** This player's avatar from the database, if they have one. */
  initialAvatarUrl: string | null;
  isMounted: boolean;
  /** Only the owning account (or an admin) can change the picture. */
  canEdit: boolean;
}) {
  const { playerName, initialAvatarUrl, isMounted, canEdit } = params;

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
  const [showAvatarMenu, setShowAvatarMenu] = useState(false);
  const [posBump, setPosBump] = useState(0); // forces PlayerAvatar to re-read its framing after a save
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleAvatarClick = () => {
    // Only the owning account (or an admin) can change the picture. We've
    // already hidden the edit affordances when canEdit is false, but this
    // belt-and-braces guard stops the menu from opening if the click reaches
    // the avatar through some other path (keyboard focus, etc.).
    if (!canEdit) return;
    // Always toggle the menu so users can choose between Replace and Adjust.
    // (Previously, with no avatar set we jumped straight to the file picker,
    // which hid the menu entirely once supabase fell back to a placeholder.)
    setShowAvatarMenu((m) => !m);
  };

  // "Change photo" on Me comes here with ?photo, so the choices are already open.
  useEffect(() => {
    if (!canEdit || !new URLSearchParams(window.location.search).has("photo")) return;
    const id = window.setTimeout(() => setShowAvatarMenu(true), 0);
    return () => window.clearTimeout(id);
  }, [canEdit]);

  // Close avatar menu when clicking outside
  useEffect(() => {
    if (!showAvatarMenu) return;
    const close = () => setShowAvatarMenu(false);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [showAvatarMenu]);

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
    if (file.size > AVATAR_MAX_BYTES) {
      toast.error(`Image is too large — keep it under ${Math.round(AVATAR_MAX_BYTES / (1024 * 1024))} MB.`);
      return;
    }
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const mimeOk = AVATAR_ALLOWED_TYPES.has(file.type);
    const extOk = AVATAR_ALLOWED_EXTENSIONS.has(ext);
    if (!mimeOk || !extOk) {
      toast.error("Avatar must be a JPG, PNG, WEBP, or GIF image.");
      return;
    }

    // Open the crop step first; the upload happens when they confirm it.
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
      const fileName = `${playerName.replace(/ /g, "-").toLowerCase()}-${Math.random()}.${uploadExt}`;

      const { error: uploadError } = await sb.storage
        .from("avatars")
        .upload(fileName, toUpload, { contentType: toUpload.type });

      if (uploadError) {
        console.error("Error uploading avatar:", uploadError);
        toast.error("Couldn't upload your avatar — please try again.");
        return;
      }

      const { data } = sb.storage.from("avatars").getPublicUrl(fileName);
      const { error: upsertError } = await sb
        .from("players")
        .upsert({ name: playerName, avatar_url: data.publicUrl }, { onConflict: "name" });
      clearPlayerAvatarsCache();
      void refreshSharedDataSafely();
      if (upsertError) {
        console.error("Error saving avatar URL:", upsertError);
        toast.error("Avatar uploaded, but saving it to your profile failed.");
        return;
      }
      // The new file is already framed, so drop any older per-browser framing
      // or it would be applied on top of the crop.
      setAvatarPosition(playerName, defaultAvatarPosition);
      setAvatarUrl(data.publicUrl);
      setPosBump((n) => n + 1);
      closeCropper();
      toast.success("Profile picture updated");
    } catch (error) {
      console.error("Error uploading avatar:", error);
      toast.error("Something went wrong uploading your avatar.");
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
    showAvatarMenu,
    setShowAvatarMenu,
    posBump,
    fileInputRef,
    handleAvatarClick,
    openCropper,
    closeCropper,
    handleFileChange,
    handleCropSave,
  };
}
