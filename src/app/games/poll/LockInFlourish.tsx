"use client";

// The How It Works lock-in (padlock drops shut, sparks, "Game on"), sized to sit
// on one real calendar day. Plays when the day first scrolls into view, then
// fades to leave the ordinary locked tile. Everything is absolutely positioned
// and moved with transforms, so the calendar grid never reflows.

import { useEffect, useRef } from "react";
import { motion, useInView } from "framer-motion";

const NEON = "#39FF14";
const GREY = "rgba(255,255,255,0.55)";
const DURATION = 2.8; // seconds, fade-out included
const SNAP = 0.55; // when the padlock shuts
const SPARKS = Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6);

export default function LockInFlourish({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  // The bottom margin keeps it from playing underneath the phone's nav bar.
  const inView = useInView(ref, { once: true, amount: 0.9, margin: "0px 0px -72px 0px" });
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });

  useEffect(() => {
    if (!inView) return;
    const id = window.setTimeout(() => doneRef.current(), DURATION * 1000);
    return () => window.clearTimeout(id);
  }, [inView]);

  return (
    <span ref={ref} aria-hidden="true" className="absolute -inset-px pointer-events-none">
      {inView && (
        <>
          <motion.span
            className="absolute inset-0 rounded-lg border-2 flex items-center justify-center"
            initial={{ opacity: 0, scale: 1 }}
            animate={{
              opacity: [0, 1, 1, 0],
              scale: [1, 1, 1.18, 1],
              backgroundColor: ["#0E1117", "#0E1117", "#153d14", "#153d14"],
              borderColor: ["rgba(255,255,255,0.22)", "rgba(255,255,255,0.22)", NEON, NEON],
              boxShadow: ["0 0 0px rgba(57,255,20,0)", "0 0 0px rgba(57,255,20,0)", "0 0 18px rgba(57,255,20,0.7)", "0 0 10px rgba(57,255,20,0.55)"],
            }}
            transition={{
              opacity: { duration: DURATION, times: [0, 0.07, 0.85, 1] },
              scale: { duration: 0.45, delay: SNAP, times: [0, 0.01, 0.45, 1] },
              default: { duration: 0.9, delay: SNAP - 0.3, times: [0, 0.33, 0.55, 1] },
            }}
          >
            <svg viewBox="178 19 32 46" className="h-[78%] w-auto overflow-visible">
              <motion.path
                d="M186 40 v-7 a8 8 0 0 1 16 0 v7"
                fill="none"
                strokeWidth={3.5}
                strokeLinecap="round"
                initial={{ y: -5, stroke: GREY }}
                animate={{ y: 3, stroke: NEON }}
                transition={{ delay: SNAP, type: "spring", stiffness: 500, damping: 14 }}
              />
              <motion.rect
                x={182}
                y={42}
                width={24}
                height={20}
                rx={4}
                initial={{ fill: GREY }}
                animate={{ fill: NEON }}
                transition={{ delay: SNAP, duration: 0.2 }}
              />
              <circle cx={194} cy={50} r={2.5} fill="#0E1117" />
              <rect x={193} y={51} width={2} height={5} fill="#0E1117" />
            </svg>
          </motion.span>

          {SPARKS.map((angle, i) => (
            <motion.span
              key={angle}
              className="absolute left-1/2 top-1/2 rounded-full"
              style={{
                width: i % 2 === 0 ? 4 : 3,
                height: i % 2 === 0 ? 4 : 3,
                marginLeft: -2,
                marginTop: -2,
                backgroundColor: NEON,
              }}
              initial={{ x: Math.cos(angle) * 14, y: Math.sin(angle) * 14, opacity: 0 }}
              animate={{ x: Math.cos(angle) * 30, y: Math.sin(angle) * 30, opacity: [0, 1, 0] }}
              transition={{ delay: SNAP + 0.1, duration: 0.8, ease: "easeOut" }}
            />
          ))}

          <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1">
            <motion.span
              className="block whitespace-nowrap rounded-full px-2 py-1 text-[11px] leading-none font-black uppercase tracking-wider text-[#0E1117] shadow-[0_0_14px_rgba(57,255,20,0.6)]"
              style={{ backgroundColor: NEON }}
              initial={{ scale: 0.4, y: 8, opacity: 0 }}
              animate={{ scale: [0.4, 1.12, 1, 1], y: [8, 0, 0, 0], opacity: [0, 1, 1, 0] }}
              transition={{ delay: SNAP + 0.25, duration: DURATION - SNAP - 0.25, times: [0, 0.14, 0.82, 1] }}
            >
              Game on
            </motion.span>
          </span>
        </>
      )}
    </span>
  );
}
