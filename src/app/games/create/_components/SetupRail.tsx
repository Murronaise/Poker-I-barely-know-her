"use client";

// Checklist progress rail across the top of the create-game setup sheet —
// split out of page.tsx as a pure display piece: given the list of steps
// (label/accent/ready, all computed by the page from its own state), it
// just renders the progress bars. No state or closures of its own.

import { motion } from "framer-motion";
import { STEP_ACCENTS, stepNo, type StepAccent } from "./SetupStep";

/** Checklist progress across the top of the sheet: one bar per step. */
export default function SetupRail({
  steps,
}: {
  steps: { label: string; accent: StepAccent; ready: boolean }[];
}) {
  const done = steps.filter((s) => s.ready).length;
  const all = done === steps.length;
  return (
    <div className="mt-4 flex items-end gap-3" aria-label={`${done} of ${steps.length} setup steps ready`} role="group">
      <ol className="flex-1 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((s, i) => (
          <li key={s.label} className="flex flex-col gap-1 min-w-0">
            <span
              className={`font-mono text-[10px] font-bold tracking-widest uppercase truncate ${
                s.ready ? STEP_ACCENTS[s.accent].text : "text-white/30"
              }`}
            >
              {stepNo(i + 1)}
              <span className="hidden sm:inline"> {s.label}</span>
            </span>
            <span className="relative h-1.5 rounded-full bg-white/10 overflow-hidden">
              <motion.span
                className={`absolute inset-y-0 left-0 rounded-full ${STEP_ACCENTS[s.accent].bar}`}
                initial={false}
                animate={{ width: s.ready ? "100%" : "0%" }}
                transition={{ duration: 0.35, ease: "easeOut" }}
              />
            </span>
          </li>
        ))}
      </ol>
      <span
        className={`font-mono text-xs md:text-sm font-black tabular-nums shrink-0 ${all ? "text-[#39FF14]" : "text-white/50"}`}
      >
        {done}/{steps.length}
      </span>
    </div>
  );
}
