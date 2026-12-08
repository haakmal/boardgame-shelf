# Knott identity

The wordmark replaces its **o** with a rounded scribbled knot. That letter, the standalone mark and favicon share one vector outline. Its overlapping loops, uneven curves and open centre are part of the drawing.

## Assets

| File | Use |
| --- | --- |
| `knot.svg` | Dark standalone mark on a transparent background; the canonical outline. |
| `knot-light.svg` | The same mark in light ink for dark backgrounds. |
| `wordmark.svg` | Complete approved wordmark in dark ink, with a subdued full stop. |
| `wordmark-light.svg` | Complete wordmark in light ink for dark backgrounds. |
| `favicon.svg` | The same knot in white on a solid dark tile. |
| `favicon.ico` | 16, 32 and 48 pixel fallbacks from the same favicon artwork. |

The complete wordmark SVGs have outlined lettering, so they preserve the type and spacing without requiring a font installation. Every SVG is self-contained, with a transparent background except for the favicon tile.

## In the Workbench

The Workbench uses live system type, weight and tracking. The normal **o** supplies the letter space and the text baseline. A zero-size anchor shares that baseline, and the mask draws upward from it. The knot's size follows the font's x-height; it is not centred within the font box. System fonts vary between operating systems.

The mask follows the interface's text colour. An ordinary **o** appears if masking is unavailable or forced colours are active. Keep the link's accessible label as “Knott workbench”. The standalone exports are available for placements that need the same lettering on every platform.

## Reuse

Use the full wordmark where the name should be read and the knot alone for compact identification. Scale either uniformly; keep the opening clear and leave space around the artwork. For an HTML image, provide an appropriate accessible name, such as `alt="Knott"`; decorative repeats may use an empty alternative.

The wordmark exports and favicon embed the exact path from `knot.svg`. If the mark is intentionally revised later, regenerate all of them from that same outline so they remain consistent.
