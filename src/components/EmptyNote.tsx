import Picture from "@/components/Picture";
import type { PictureName } from "@/lib/pictures";

/** What a list says when there's nothing in it: a picture, what's missing, and what to do about it. */
export default function EmptyNote({
  picture,
  title,
  children,
  className = "",
}: {
  picture: PictureName;
  title: string;
  children: string;
  className?: string;
}) {
  return (
    <div className={`mx-auto flex w-full max-w-md items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.035] px-4 py-3.5 text-left ${className}`}>
      <Picture name={picture} className="w-[104px] shrink-0" />
      <div className="min-w-0">
        <p className="text-lg font-black leading-tight text-white text-balance">{title}</p>
        <p className="mt-1 text-sm text-white/70">{children}</p>
      </div>
    </div>
  );
}
