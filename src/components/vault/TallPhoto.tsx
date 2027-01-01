"use client";

// Somebody's photo filling a tall card, framed the way they framed it. No photo: a dark card with their letter.

import { avatarLetters } from "@/lib/names";
import { defaultAvatarPosition, getAvatarPosition } from "@/lib/local-store";
import { optimizedAvatarSrc } from "@/components/PlayerAvatar";
import { useIsMounted } from "@/lib/use-hydration";

export default function TallPhoto({ name, avatarUrl, size = 280, eager = false }: { name: string; avatarUrl?: string | null; size?: number; eager?: boolean }) {
  const mounted = useIsMounted();
  if (!avatarUrl)
    return (
      <span className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_50%_38%,#2a2620,#070909_78%)] font-bold leading-none text-[#E8C98F] [container-type:size]" aria-hidden="true">
        <span style={{ fontSize: "46cqw" }}>{avatarLetters(name)}</span>
      </span>
    );
  const { x, y, scale } = mounted ? getAvatarPosition(name) : defaultAvatarPosition;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- next/image can't be framed like this
    <img
      {...optimizedAvatarSrc(avatarUrl, size)}
      alt=""
      draggable={false}
      loading={eager ? "eager" : "lazy"}
      className="absolute inset-0 h-full w-full object-cover"
      style={{ objectPosition: `${x}% ${y}%`, transform: `scale(${scale})`, transformOrigin: `${x}% ${y}%` }}
    />
  );
}
