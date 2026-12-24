# The poker chips (5.22)

Built on 24 December 2026 as 2.12.216, after Toby saw them on the real graphs and said "Build them".

- `make.py 1` asks ComfyUI (`../corner-icons/README.md` says how to start it) for one stack and one chip. `cut.py` cuts eight chips
  out of the stack, straightens each edge, gives it a top with matching stripes and the spade, and paints it in each colour.
  Copy its `final/*.webp` to `public/pictures`; the sizes go in `src/lib/picture-sizes.json`.
- **One file per colour**, 16 KB, eight chips side by side. `chips-mix` has one chip of each of eight colours, for single chips.
- **Where they show:** all through `src/components/ChipStackShape.tsx`. `ChipStackShape` for the two graphs, `ChipPile` for the blind
  clock, night tickets and the invite's welcome story, `LoneChip` for the paid and unlocked celebrations.
- **A stack ends exactly at its value**, rounded top included. `fitPile` stretches the chips very slightly to do it. The old ones
  rounded up to a whole chip.
- **Hanging stacks are the same picture upside down**, so their drop (`chip-drop-under`) runs the other way.
- Each chip has a plain block of its colour behind it, so a graph still reads if the picture never arrives.
