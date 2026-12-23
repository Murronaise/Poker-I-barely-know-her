"use client";

import React, { useMemo } from "react";
import Image, { getImageProps } from "next/image";
import { getAvatarPosition, type AvatarPosition, defaultAvatarPosition } from "@/lib/local-store";
import { useIsMounted } from "@/lib/use-hydration";
import { useHat } from "@/lib/use-festive";
import { NightHat } from "@/components/festive/Festive";

// Uploaded avatars are full-size originals (~1-2 MB, 1024px PNGs) but render
// at 20-128px. Route Supabase-hosted ones through the Next image optimizer so
// the browser gets a small WebP instead. We request 2x the box (so a zoomed
// framing up to ~2x stays sharp) and let the srcSet cover high-DPR screens.
// Anything else (blob:/data: previews, unknown hosts) is passed through as-is
// because the optimizer only accepts hosts listed in next.config.ts.
const OPTIMIZABLE_AVATAR = /^https:\/\/[^/]+\.supabase\.co\/storage\//;

export function optimizedAvatarSrc(
  url: string,
  size: number,
): { src: string; srcSet?: string } {
  if (!OPTIMIZABLE_AVATAR.test(url)) return { src: url };
  const px = Math.max(32, Math.round(size * 2));
  const { props } = getImageProps({ src: url, alt: "", width: px, height: px });
  return { src: props.src, srcSet: props.srcSet };
}

// Below this a hat is just a smudge.
const HAT_MIN_SIZE = 28;

type PlayerAvatarProps = {
  name: string;
  avatarUrl?: string | null;
  size?: number;
  className?: string;
  isSelected?: boolean;
  /** Override stored position. If omitted, looks up by name in localStorage. */
  position?: AvatarPosition;
  /** The hat it wears in December, or on a special night at the table. Winners' Santa hats are gold. */
  festiveHat?: "red" | "gold" | "none";
};

export default function PlayerAvatar({
  name,
  avatarUrl,
  size = 48,
  className = "",
  isSelected = false,
  position,
  festiveHat = "red",
}: PlayerAvatarProps) {
  // The hat hangs over the edge, so the photo is clipped by the span inside.
  const night = useHat(name);
  const hat = night !== null && size >= HAT_MIN_SIZE && festiveHat !== "none";
  const clip = hat ? "" : "overflow-hidden ";

  // Avatar framing comes from localStorage and varies between SSR (none) and
  // the client (saved value). To stop the avatar from visibly jumping during
  // hydration we keep opacity at 0 until the stored position is resolved.
  // For callers that pass an explicit `position` prop we already have the
  // value at first paint, so there's nothing to wait for.
  const isMounted = useIsMounted();
  const resolvedPos = useMemo<AvatarPosition | null>(() => {
    if (position) return position;
    if (!isMounted) return null;
    return avatarUrl ? getAvatarPosition(name) : defaultAvatarPosition;
  }, [isMounted, position, avatarUrl, name]);
  const positionReady = resolvedPos !== null;
  const drawPos = resolvedPos ?? defaultAvatarPosition;

  // Custom uploaded image — render plain img so objectPosition + transform compose correctly
  if (avatarUrl) {
    return (
      <div
        className={`relative ${clip}flex-shrink-0 rounded-full ${className}`}
        style={{ width: size, height: size }}
      >
        <span className="relative block h-full w-full overflow-hidden rounded-[inherit]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            {...optimizedAvatarSrc(avatarUrl, size)}
            alt={name}
            className="w-full h-full object-cover transition-opacity"
            style={{
              objectPosition: `${drawPos.x}% ${drawPos.y}%`,
              transform: `scale(${drawPos.scale})`,
              transformOrigin: `${drawPos.x}% ${drawPos.y}%`,
              opacity: positionReady ? 1 : 0,
            }}
            draggable={false}
          />
        </span>
        {hat && <NightHat name={name} gold={festiveHat === "gold"} />}
      </div>
    );
  }

  // Fallback to neon initial generator
  const background = isSelected ? "39FF14" : "0E1117";
  const color = isSelected ? "000000" : "39FF14";

  const fallbackUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=${background}&color=${color}&bold=true&rounded=true&size=${size * 2}`;

  return (
    <div
      className={`relative ${clip}flex-shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <span className="relative block h-full w-full overflow-hidden rounded-[inherit]">
        <Image
          src={fallbackUrl}
          alt={name}
          fill
          sizes={`${size}px`}
          className="object-cover"
          unoptimized
        />
      </span>
      {hat && <NightHat name={name} gold={festiveHat === "gold"} />}
    </div>
  );
}
