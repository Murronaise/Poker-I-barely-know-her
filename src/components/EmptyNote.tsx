import type { ReactNode } from "react";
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
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`mx-auto flex w-full max-w-md flex-col items-center gap-3 px-2 py-4 text-center ${className}`}>
      <Picture name={picture} className="h-[150px] w-auto shrink-0" />
      <div className="min-w-0">
        <p className="text-[19px] font-bold leading-tight text-white text-balance">{title}</p>
        <p className="mt-1 text-[15px] leading-snug text-[#C9C4B8] text-balance">{children}</p>
      </div>
    </div>
  );
}
