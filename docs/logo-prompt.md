# Animated logo prompt

Recreates the Kizzy Set logo effect for another name. Written from `.brand`, `.gold` and `.mark` in `src/styles.css`.

```text
Create an animated logo for "TYRONNE OS" as a single self-contained HTML file
using only inline SVG and CSS. No JavaScript, images or external libraries.

LAYOUT
- Dark black-purple background.
- Left: a vintage film camera drawn in SVG (body, lens, two film reels).
- Right: "TYRONNE OS" in uppercase, wide, extra-bold sans-serif, on one line.

LETTERS
- Metallic gold, made with a gradient clipped to the text:
  linear-gradient(100deg, #8a5716 0%, #f3cf78 24%, #b97a20 46%,
                  #f6d88a 66%, #c58527 82%, #8a5716 100%)
- On first load only, the name pulls into focus: 1.3s, from blurred,
  transparent and 1.25x size to sharp.

CAMERA (one 8s loop)
- Rests tilted 4 degrees, away from the name.
- Lifts to -9 degrees to look at the name by 34%, holds until 58%,
  then eases back.
- Both reels spin continuously (5s and 3.6s per turn).

THE FLASH (same 8s loop, only while the camera is looking)
- 37% to 47%: a small glint pops on the lens (peaks at 40%).
- 39% to 48%: one narrow warm-white band of light sweeps left to right
  across the letters, visible only inside the letter shapes.
- At the same moment a soft warm glow travels from the lens across the name.
- The rest of the loop has no light effect at all.

RULES
- Subtle and elegant: one instant flash, never a constant shimmer or strobe.
- Scope every animation class to the logo so it can't affect other elements.
- Respect prefers-reduced-motion by showing a still logo.
- Scales cleanly from 320px to large screens.
```
