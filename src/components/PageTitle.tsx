import Picture from "@/components/Picture";
import type { PictureName } from "@/lib/pictures";

/**
 * The top of Players, Game nights, Polls and Stats: a small cyan line, the
 * title, one line of explanation, and a picture running off the right-hand
 * side. The picture hangs behind the words and takes no room of its own.
 */
export default function PageTitle({
  picture,
  eyebrow,
  title,
  subtitle,
}: {
  picture: PictureName;
  eyebrow: string;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="page-top">
      <Picture name={picture} eager />
      <div className="over-picture relative max-w-[53%] md:max-w-none">
        <p className="mb-1 whitespace-nowrap text-xs font-black uppercase tracking-[0.16em] text-cyan-300/90">{eyebrow}</p>
        <h1 className="whitespace-nowrap text-[1.7rem] font-black uppercase leading-none tracking-tight text-white md:text-4xl">{title}</h1>
        <p className="mt-1.5 text-sm text-white/70 text-pretty md:text-base">{subtitle}</p>
      </div>
    </div>
  );
}
