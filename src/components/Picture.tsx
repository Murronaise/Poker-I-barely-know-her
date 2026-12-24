import Image from "next/image";
import { picture, smallPicture, type PictureName } from "@/lib/pictures";

/**
 * One of the 3D pictures. It's decoration: the words beside it already say
 * what it means, so screen readers skip it. The files are made at the size
 * they're shown, so there's nothing for the image optimizer to do.
 */
export default function Picture({
  name,
  eager = false,
  first = false,
  small = false,
  className,
}: {
  name: PictureName;
  /** Load it straight away: for pictures at the top of a page. */
  eager?: boolean;
  /** Ahead of the other pictures: only for the biggest one at the top. */
  first?: boolean;
  /** The lighter copy, for tiles and badges: up to about 130 wide. */
  small?: boolean;
  className?: string;
}) {
  return (
    <Image
      {...(small ? smallPicture(name) : picture(name))}
      alt=""
      unoptimized
      draggable={false}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={first ? "high" : undefined}
      className={className}
    />
  );
}
