// The one-line tagline shown under a player's name. Renders nothing when the
// player has no tagline (or the feature isn't switched on yet).

export default function PlayerTagline({
  text,
  className = "",
}: {
  text?: string | null;
  className?: string;
}) {
  if (!text) return null;
  return (
    <p className={`text-xs italic text-white/45 truncate mt-0.5 ${className}`} title={text}>
      {text}
    </p>
  );
}
