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
The look is "Inside the vault" (2.12.227 on). Shared pieces are in `src/components/vault/`: start with `kit.ts`
(buttons, sheets, small buttons, pick-one choices) and reuse them.
- **Dark only.** Black `#070909`, panel `#15171a`, steel `#59636b`, soft text `#c9c4b8`, cream `#fbf2e0` (this is
  Tailwind's `white`), brass `#b98a45`, light brass `#e8c98f` (Tailwind's cyan and yellow are brass too).
- **Green `#7dff62`** is for money up, "in" and the main button. **Red `#ff6f61`** is money down, "no" and delete.
  **Amber `#ff9f2e`** is only for waiting or maybe. Never tell things apart by colour alone: add a sign, word or icon.
- **Type:** Saira, 700 at the heaviest. Nothing under 12px. Sentence case.
- **Buttons:** green-ringed pill for the main one (one to a screen), steel-edged pill for the rest. At least 44px to tap.
- **Pictures** are our own models, in `public/vault/`. Never alter faces. Use the logo, not the app's name.
- `backdrop-blur-xl` is only for things that lie over other content, like bars and pop-ups: on a card in the page
  it can't be seen and slows scrolling down, so `globals.css` switches it off there.
- **Movement:** never send what's on the first screen hidden (`initial={{ opacity: 0 }}` does): use the CSS
  `rise-in` class. Nothing loops for ever. Why, and how: `docs/handoff/speed/README.md`.

## Critical animation & interaction patterns — do not break these
- **`ChipStackShape`** (in `src/components/ChipStackShape.tsx`, shared by the
  Home/Leaderboards profit chart and the Stats pot-size chart): a custom SVG bar
  shape for Recharts that replaces bars with 3D isometric poker chips, dropped in
  by the CSS `chip-drop` animation. The `<BarChart>` needs
  `style={{ overflow: "visible" }}` and the `<Bar>` needs
  `isAnimationActive={false}` — removing either breaks the chip-drop physics and
  clipping. Reuse it for new bar charts rather than copying it.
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
