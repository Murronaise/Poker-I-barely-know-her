"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Move, RotateCcw, ZoomIn } from "lucide-react";
import {
  DEFAULT_CROP,
  MAX_ZOOM,
  MIN_ZOOM,
  clampView,
  panView,
  viewLayout,
  type CropView,
} from "@/lib/avatar-crop";

type Props = {
  src: string;
  /** Side of the square stage in px (the circle fills it edge to edge). */
  size?: number;
  view: CropView;
  onViewChange: (view: CropView) => void;
  /** Called once the picture has loaded (true) or failed to (false). */
  onLoadState?: (ok: boolean) => void;
};

/**
 * Drag-to-reposition, scroll / pinch / slider to zoom, inside a circular
 * mask. It only edits the `view`; `renderCrop` (lib/avatar-crop) turns that
 * view into the file that gets uploaded.
 */
export default function AvatarCropper({ src, size = 240, view, onViewChange, onLoadState }: Props) {
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [dragging, setDragging] = useState(false);

  // Handlers read the freshest values from refs so pointer/wheel listeners
  // never act on a stale render.
  const viewRef = useRef(view);
  const dimsRef = useRef(dims);
  useEffect(() => {
    viewRef.current = view;
    dimsRef.current = dims;
  });

  const stageRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<{ dist: number; zoom: number } | null>(null);

  const update = useCallback(
    (next: CropView) => {
      const d = dimsRef.current;
      if (!d) return;
      onViewChange(clampView(d.w, d.h, next));
    },
    [onViewChange],
  );

  // A new picture starts from the default framing.
  const [prevSrc, setPrevSrc] = useState(src);
  if (prevSrc !== src) {
    setPrevSrc(src);
    setDims(null);
    setFailed(false);
  }

  // Wheel zoom needs a non-passive listener so the page doesn't scroll too.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!dimsRef.current) return;
      e.preventDefault();
      const v = viewRef.current;
      update({ ...v, zoom: v.zoom * Math.exp(-e.deltaY * 0.0015) });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [update]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dims) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setDragging(true);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchStart.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom: viewRef.current.zoom };
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dimsRef.current;
    const prev = pointers.current.get(e.pointerId);
    if (!d || !prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size >= 2 && pinchStart.current) {
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchStart.current.dist > 0) {
        update({ ...viewRef.current, zoom: pinchStart.current.zoom * (dist / pinchStart.current.dist) });
      }
      return;
    }
    update(panView(d.w, d.h, viewRef.current, e.clientX - prev.x, e.clientY - prev.y, size));
  };

  const endPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    pinchStart.current = null;
    if (pointers.current.size === 0) setDragging(false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const d = dimsRef.current;
    if (!d) return;
    const step = size * 0.05;
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    };
    if (arrows[e.key]) {
      e.preventDefault();
      update(panView(d.w, d.h, view, arrows[e.key][0], arrows[e.key][1], size));
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      update({ ...view, zoom: view.zoom * 1.1 });
    } else if (e.key === "-") {
      e.preventDefault();
      update({ ...view, zoom: view.zoom / 1.1 });
    }
  };

  const layout = dims ? viewLayout(dims.w, dims.h, view, size) : null;
  const dirty = view.zoom !== DEFAULT_CROP.zoom || view.cx !== DEFAULT_CROP.cx || view.cy !== DEFAULT_CROP.cy;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-center gap-2 text-xs font-bold tracking-widest uppercase text-white/40">
        <Move size={11} className="text-[#39FF14]" />
        Drag to move · pinch or scroll to zoom
      </div>

      <div
        className="mx-auto rounded-2xl p-2 bg-white/5 backdrop-blur-xl border border-white/10"
        style={{ width: size + 16 }}
      >
        <div
          ref={stageRef}
          role="application"
          tabIndex={0}
          aria-label="Profile picture crop. Arrow keys move the picture, plus and minus zoom."
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onKeyDown={onKeyDown}
          className={`relative overflow-hidden rounded-xl bg-black/60 select-none outline-none focus-visible:ring-2 focus-visible:ring-[#39FF14]/60 ${
            dragging ? "cursor-grabbing" : "cursor-grab"
          }`}
          style={{ width: size, height: size, touchAction: "none" }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt=""
            crossOrigin="anonymous"
            draggable={false}
            onLoad={(e) => {
              const img = e.currentTarget;
              setDims({ w: img.naturalWidth, h: img.naturalHeight });
              onLoadState?.(true);
            }}
            onError={() => {
              setFailed(true);
              onLoadState?.(false);
            }}
            className="absolute max-w-none pointer-events-none"
            style={
              layout
                ? { left: layout.left, top: layout.top, width: layout.width, height: layout.height }
                : { opacity: 0, width: 1, height: 1 }
            }
          />

          {!dims && (
            <div className="absolute inset-0 flex items-center justify-center text-xs font-bold tracking-widest uppercase text-white/40">
              {failed ? "Couldn't load picture" : <span className="animate-pulse">Loading…</span>}
            </div>
          )}

          {dims && (
            <>
              {/* Dim everything outside the circle: this is what the player's
                  picture will be cut to everywhere in the app. */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    "radial-gradient(circle at center, transparent calc(50% - 1px), rgba(14,17,23,0.78) 50%)",
                }}
              />
              <div
                className={`absolute inset-0 rounded-full pointer-events-none border-2 transition-all duration-200 ${
                  dragging
                    ? "border-[#39FF14] shadow-[0_0_24px_rgba(57,255,20,0.55)]"
                    : "border-[#39FF14]/60 shadow-[0_0_14px_rgba(57,255,20,0.25)]"
                }`}
              />
              {/* Thirds guide, shown while moving so a face can be lined up. */}
              <div
                className={`absolute inset-0 rounded-full overflow-hidden pointer-events-none transition-opacity duration-200 ${
                  dragging ? "opacity-100" : "opacity-0"
                }`}
              >
                <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
                <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
              </div>
            </>
          )}
        </div>
      </div>

      <div>
        <label
          htmlFor="avatar-cropper-zoom"
          className="flex items-center justify-between gap-3 text-xs font-bold tracking-widest uppercase text-white/50 mb-2"
        >
          <span className="flex items-center gap-1.5">
            <ZoomIn size={12} className="text-[#39FF14]" /> Zoom
          </span>
          <span className="font-mono text-white/40">{view.zoom.toFixed(2)}×</span>
        </label>
        <input
          id="avatar-cropper-zoom"
          type="range"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.01}
          value={view.zoom}
          disabled={!dims}
          onChange={(e) => update({ ...view, zoom: Number(e.target.value) })}
          className="w-full accent-[#39FF14]"
        />
      </div>

      <button
        type="button"
        onClick={() => update(DEFAULT_CROP)}
        disabled={!dims || !dirty}
        className="w-full flex items-center justify-center gap-2 text-sm font-bold tracking-widest uppercase px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20 text-white/60 hover:text-white transition-colors disabled:opacity-40 disabled:pointer-events-none"
      >
        <RotateCcw size={12} /> Reset
      </button>
    </div>
  );
}
