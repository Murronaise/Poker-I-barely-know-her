"use client";

// Everything the table can do, in groups, behind "More". On a phone it's the only way to most of them; a wider screen
// has buttons for the busiest ones too.

import { Brass } from "@/components/icons";
import { ROW, RowWords } from "@/components/vault/Row";
import Link from "@/lib/groups/nav";
import ToolSheet from "./ToolSheet";

export type TableTool =
  | "helper" | "who-wins" | "side-pots" | "shot-clock" | "bomb-pots"
  | "chips" | "hand-out" | "swap"
  | "add" | "seats" | "scan" | "food" | "tv" | "look"
  | "fix" | "pretend-rebuy";

type Item = { tool: TableTool; label: string; icon: string };

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "This hand",
    items: [
      { tool: "helper", label: "Hand helper", icon: "hand" },
      { tool: "who-wins", label: "Who wins?", icon: "whowins" },
      { tool: "side-pots", label: "Side pots", icon: "sidepots" },
      { tool: "shot-clock", label: "Shot clock", icon: "shotclock" },
      { tool: "bomb-pots", label: "Bomb pots", icon: "bomb" },
    ],
  },
  {
    title: "Chips and money",
    items: [
      { tool: "chips", label: "Count chips", icon: "count" },
      { tool: "hand-out", label: "Hand out chips", icon: "handout" },
      { tool: "swap", label: "Swap chips", icon: "swap" },
      { tool: "food", label: "Split the food", icon: "food" },
    ],
  },
  {
    title: "The table",
    items: [
      { tool: "add", label: "Add player", icon: "late" },
      { tool: "seats", label: "Draw seats", icon: "seat" },
      { tool: "scan", label: "Code to follow on a phone", icon: "codes" },
      { tool: "tv", label: "Show on TV", icon: "tv" },
      { tool: "look", label: "Table look", icon: "look" },
      { tool: "fix", label: "Fix a mistake", icon: "fix" },
    ],
  },
];

export default function MoreMenu({
  expired,
  isTest,
  onNextLevel,
  onPick,
  onClose,
}: {
  /** Next Level only makes sense once the current level has run out. */
  expired: boolean;
  /** A test game has nobody else in it, so the host can pretend somebody asked for chips. */
  isTest: boolean;
  onNextLevel: () => void;
  onPick: (tool: TableTool) => void;
  onClose: () => void;
}) {
  // Shut it first, so a slow one never leaves a stale menu behind it.
  const pick = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const row = (key: string, icon: string, label: string, fn: () => void) => (
    <button key={key} type="button" onClick={pick(fn)} className={`${ROW} min-h-[54px]!`}>
      <Brass name={icon} size={27} />
      <RowWords title={label} />
    </button>
  );
  return (
    <ToolSheet title="More" onClose={onClose}>
      {expired && row("next", "nextblinds", "Next level", onNextLevel)}
      {GROUPS.map((group) => (
        <section key={group.title} aria-label={group.title} className="mb-4">
          <h3 className="pt-2 text-[15px] font-semibold text-[#C9C4B8]">{group.title}</h3>
          <div className="sm:grid sm:grid-cols-2 sm:gap-x-5">
            {group.items.map((i) => row(i.tool, i.icon, i.label, () => onPick(i.tool)))}
            {isTest && group.title === "The table" && row("pretend", "rebuys", "Pretend somebody wants chips", () => onPick("pretend-rebuy"))}
            {group.title === "This hand" && (
              <Link href="/how-it-works#omaha-rules" onClick={onClose} className={`${ROW} min-h-[54px]!`}>
                <Brass name="omaha" size={27} />
                <RowWords title="Omaha rules" />
              </Link>
            )}
          </div>
        </section>
      ))}
    </ToolSheet>
  );
}
