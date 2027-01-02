import Link from "@/lib/groups/nav";
import { ChevronRight } from "@/components/icons";
import { ROW, RowWords } from "@/components/vault/Row";
import { boardPicture } from "@/components/vault/boards";
import type { PointsRecord } from "@/lib/points-night";

/** Points nights, kept apart from the money. Opens the league they count towards. */
export default function PointsRecordCard({ record: { played, won, points } }: { record: PointsRecord }) {
  return (
    <Link href="/leaderboards?category=the-league" className={ROW}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a small fixed file */}
      <img src={boardPicture("points")} alt="" width={56} height={56} loading="lazy" className="shrink-0" />
      <RowWords title="Points nights" detail={`Played ${played}, won ${won}. ${points} league ${points === 1 ? "point" : "points"} from them: one for turning up, and one for everyone they finished above.`} />
      <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-[#C9C4B8]" />
    </Link>
  );
}
