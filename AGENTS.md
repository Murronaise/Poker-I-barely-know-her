<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Poker Tracker

Stack: Next.js 16 (App Router), TypeScript, Tailwind v4, Supabase, Framer Motion,
Recharts, sonner. For the working rules, release process, security model and
money model, read `docs/HANDOFF.md` before starting work — this file covers
only the UI design system, which doesn't belong there.

## Design system & aesthetics
- **Theme:** ultra-dark mode (background `#0E1117`) with subtle radial gradients.
- **Cards:** glassmorphism (`bg-white/5`, `border-white/10`). `backdrop-blur-xl` is only for things that lie over
  other content, like bars and pop-ups: on a card in the page it can't be seen and slows scrolling down, so
  `globals.css` switches it off there.
- **Accents:** neon green (`#39FF14`) and cyan gradients; hovering an interactive
  card triggers a glowing neon drop shadow (`shadow-[0_0_20px_rgba(57,255,20,0.4)]`).
- **Animations:** smooth entrance animations throughout, via Framer Motion
  (staggered reveals, drag-to-scroll, the raining-chips effect below). Never send what's on the first screen
  hidden (`initial={{ opacity: 0 }}` does): use the CSS `rise-in` class. Nothing loops for ever. Why, and how:
  `docs/handoff/speed/README.md`.
- **Rule of thumb:** never use plain/generic styles — every new component must
  match the existing high-fidelity, premium look.

## Critical animation & interaction patterns — do not break these
- **`ChipStackShape`** (in `src/components/ChipStackShape.tsx`, shared by the
  Home/Leaderboards profit chart and the Stats pot-size chart): a custom SVG bar
  shape for Recharts that replaces bars with 3D isometric poker chips, dropped in
  by the CSS `chip-drop` animation. The `<BarChart>` needs
  `style={{ overflow: "visible" }}` and the `<Bar>` needs
  `isAnimationActive={false}` — removing either breaks the chip-drop physics and
  clipping. Reuse it for new bar charts rather than copying it.
- **Drag-to-scroll metric cards** (also `page.tsx`): distinguish a swipe from
  a click using a tracked drag-distance (`dragged` state). Don't alter the
  `onClick`/`onMouseDown`/`onMouseMove` wiring on the wrapper or you'll break
  navigation.
- **Hydration safety:** nested clickable elements inside a motion wrapper use
  `onClick={(e) => e.stopPropagation()}` to avoid Next.js Link hydration
  errors — keep that pattern for new nested-click cases.

## Mobile & responsive design
- Tables collapse into stacked cards on mobile (prefer collapse over
  horizontal scroll); show only the relevant columns.
- Font sizes scale with the `text-base md:text-lg xl:text-xl` pattern.
- Test any new stat card or numeric display at 375px width — that's where
  text overflow shows up first.

## Permission enforcement
- Any game mutation (create, edit, delete, settle) and every admin action
  must check the admin role **on the server**, not just in the UI.
- Guard with both: hide/disable the control in the UI, AND validate server-side
  (API route / RLS policy) as defense in depth. Never rely on the UI check alone.
