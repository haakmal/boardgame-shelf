# Workbench icons

The workbench uses local SVG masks, with no fonts, remote requests or icon runtime. CSS supplies the current text colour.

## Font Awesome icons

The Font Awesome SVGs here are unmodified **Font Awesome Free 6.7.2**, by Fonticons, Inc., under **CC BY 4.0**. Their embedded attribution comments are retained. See `LICENSE.txt` and [the official free license](https://fontawesome.com/license/free).

The following additions use the same pinned release and solid icon family:

| File | Use | Original source |
| --- | --- | --- |
| `gear.svg` | Appearance | [6.7.2 / gear.svg](https://github.com/FortAwesome/Font-Awesome/blob/6.7.2/svgs/solid/gear.svg) |
| `sliders.svg` | Presentation | [6.7.2 / sliders.svg](https://github.com/FortAwesome/Font-Awesome/blob/6.7.2/svgs/solid/sliders.svg) |
| `cloud-arrow-up.svg` | Publishing | [6.7.2 / cloud-arrow-up.svg](https://github.com/FortAwesome/Font-Awesome/blob/6.7.2/svgs/solid/cloud-arrow-up.svg) |
| `diagram-project.svg` | Loom workspace | [6.7.2 / diagram-project.svg](https://github.com/FortAwesome/Font-Awesome/blob/6.7.2/svgs/solid/diagram-project.svg) |
| `shuffle.svg` | Randomiser | [6.7.2 / shuffle.svg](https://github.com/FortAwesome/Font-Awesome/blob/6.7.2/svgs/solid/shuffle.svg) |
| `filter.svg` | Conditions | [6.7.2 / filter.svg](https://github.com/FortAwesome/Font-Awesome/blob/6.7.2/svgs/solid/filter.svg) |
| `eye.svg` | Preview | [6.7.2 / eye.svg](https://github.com/FortAwesome/Font-Awesome/blob/6.7.2/svgs/solid/eye.svg) |

Workbench reuses `table-list.svg`; Loom uses the connected-node symbol. From 03C.1, icons accompany actions and interactive help; context labels, field labels and headings are plain text. The filter and eye assets remain available for custom actions. Icon-only help and remove controls retain accessible names. The randomiser's shared website stylesheet loads its local shuffle SVG without an icon runtime.

## Original sun

`sun.svg` is original geometry created for Knott: a circular disc with eight separate rays. It replaces the previous Font Awesome sun silhouette so the light-mode control is distinct from Appearance's gear. It is not a modified Font Awesome icon. Its separate **MIT** license is in `SUN-LICENSE.txt`.

To add an icon, place its SVG and relevant license here and declare its URL in `../styles/icons.css`.

## Original disclosure chevron

`chevron-right.svg` is original Knott geometry: a simple right-pointing chevron, rotated down when the Loom's Selection and labels panel is open. It is not a Font Awesome asset. The brand mark is kept separately in `../../brand/`.

`sign-out.svg` is also original local outline geometry.

## 04.9.4 original control symbols

`menu.svg`, `square-arrow-left-enter.svg`, and `square-arrow-right-enter.svg` are local original outline geometry implementing the requested hamburger, string and directional square-arrow concepts. They are not verbatim Lucide assets. The directional icons replace the former text glyphs.

## Lucide line-squiggle (04.9.5)

`line-squiggle.svg` now uses the exact path published in [lucide-solid 1.21.0](https://app.unpkg.com/lucide-solid@1.21.0/files/dist/esm/icons/line-squiggle.mjs), matching [Lucide line-squiggle](https://lucide.dev/icons/line-squiggle). Bundled locally under ISC; see `LUCIDE-LICENSE.txt`.

## Processing states (04.17.3)

`loader-circle.svg`, `circle-check.svg` and `circle-x.svg` use Lucide outline geometry, bundled under the existing `LUCIDE-LICENSE.txt`. The loader rotates only while an operation is pending; reduced-motion preferences suppress rotation.

`list-checks.svg` uses Lucide list-checks outline geometry (ISC, see LUCIDE-LICENSE.txt) for selection mode.

`file-x.svg` is a local outline file/cross symbol for discarding unfinished drafts, visually distinct from the trash symbol for Knot deletion.

`download.svg` is a local original outline download symbol for available core updates.

`waypoints.svg` is a locally drawn Waypoints-style outline for the Chain toggle, distinct from the Loom workspace icon. The upstream SVG was not retrieved; it is not a verbatim Lucide asset.

`pencil.svg` — original local outline for compact structured-list reference editing.

`grid-lines.svg` uses Lucide grid-lines outline geometry, verified against the Iconify Lucide collection (https://git.vdm.dev/agerix/iconify-collections-json/src/branch/master/json/lucide.json). Bundled under the existing ISC license. `accessibility.svg` and `input.svg` are original local outline icons.

`lock.svg` is a local outline symbol for local access settings.

`trash.svg`, `monitor.svg` and `undo.svg` use original local rounded outline geometry (04.20.10). The trash icon replaces the former solid Font Awesome asset; existing action labels and names are unchanged.

The 1.2.1 Fabric, files, hash and chart-column outline symbols are local Knott drawings. Spool is from Lucide (ISC; see LUCIDE-LICENSE.txt).
