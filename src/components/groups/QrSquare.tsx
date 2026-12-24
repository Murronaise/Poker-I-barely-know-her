import { useMemo } from "react";
import { qrPath } from "@/lib/qr-path";

export default function QrSquare({ text, className = "" }: { text: string; className?: string }) {
  const { size, path } = useMemo(() => qrPath(text), [text]);
  return (
    <span className={`block shrink-0 rounded-[18px] bg-[#f4fff7] ${className}`}>
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Code to scan" shapeRendering="crispEdges" className="block w-full"><path d={path} fill="#07281a" /></svg>
    </span>
  );
}
