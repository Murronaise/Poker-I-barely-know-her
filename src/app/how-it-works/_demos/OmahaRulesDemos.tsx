"use client";

// Three short beats covering the actual card game this group plays: dealing
// and the four streets, the 2-from-hand + 3-from-board rule (the one that
// causes most table arguments), then showdown and hand ranking.

import OmahaDealDemo from "./OmahaDealDemo";
import OmahaTwoThreeDemo from "./OmahaTwoThreeDemo";
import OmahaShowdownDemo from "./OmahaShowdownDemo";

const STEPS = [
  { label: "1. Dealing & the streets", Demo: OmahaDealDemo },
  { label: "2. The 2 + 3 rule", Demo: OmahaTwoThreeDemo },
  { label: "3. Showdown", Demo: OmahaShowdownDemo },
];

export default function OmahaRulesDemos() {
  return (
    <div className="flex flex-col gap-1">
      {STEPS.map(({ label, Demo }) => (
        <div key={label}>
          <p className="ml-1 mb-1 text-[10px] font-black tracking-widest uppercase text-[#22d3ee]/60">{label}</p>
          <Demo />
        </div>
      ))}
    </div>
  );
}
