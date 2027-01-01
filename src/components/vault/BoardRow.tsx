import type { ReactNode } from "react";
import Link from "@/lib/groups/nav";
import { boardPicture } from "./boards";
import { ROW, RowWords } from "./Row";

/** A row with one of the leaderboards' objects beside it, and a figure. */
export default function BoardRow({ board, title, detail, value, more, href }: { board: string; title: ReactNode; detail: ReactNode; value?: string; more?: ReactNode; href: string }) {
  return (
    <Link href={href} className={ROW}>
      {/* eslint-disable-next-line @next/next/no-img-element -- small, already the right size */}
      <img src={boardPicture(board)} alt="" width={62} height={62} loading="lazy" className="-my-1 shrink-0" />
      <RowWords title={title} detail={detail} />
      {value && <span className={`shrink-0 text-right text-[19px] font-bold leading-tight ${value.startsWith("−") ? "text-[#FF6F61]" : /^[+]/.test(value) ? "text-[#7DFF62]" : "text-white"}`}>{value}{more && <span className="block text-[14px] font-medium text-[#C9C4B8]">{more}</span>}</span>}
    </Link>
  );
}
