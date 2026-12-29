# Boardgame Shelf 01.16: Fabric Pages

Requires Knott 1.1.0 and Boardgame Shelf 01.15. The theme introduces compatible Page layouts and a managed navigation slot; it does not create Pages, navigation entries, Threads or Weaves for you.

## Existing homepage

The root `index.html` is project-owned and is not in the update. To adopt navigation, insert this immediately after the closing `</header>` of the existing `bg-masthead`, before the status paragraph:

```html
<nav class="bg-page-nav" aria-label="Site navigation"><!--knott:navigation--><!--/knott:navigation--></nav>
```

Do not replace the homepage with the example or copy the collection template to the root. The empty slot is hidden until a menu is authored. If the source already has a managed navigation slot, keep it and do not add another. Review the diff. Published collection and game detail templates already contain the slot.

## Fabric

Create Pages, then add links in Fabric > Navigation. Keep the Shelf link pointing to Home. Choose the Page destinations by name. Save and publish through the existing workflow. No change to the homepage String or publishing settings for Plays is needed.

| Page | Type | Source | Layout | Theme layout |
| --- | --- | --- | --- | --- |
| Play history | Collection | Play history | Table | Play history |
| Selected games | Collection | Games + optional saved Thread | Table or List | Shelf collection |
| Featured game | Content | Games + selected Knot | - | Editorial page |
| Statistics | Composed | Saved Counter Weaves | - | Overview |
| Picker | Interaction | Saved Weave or Chain | - | Overview |

The table uses the source String's primary and secondary presentation Fields and source record order. For history, use Game as primary, Date and Players as secondary Fields. The history layout does not impose chronological sorting. Shelf collection is a generic theme-styled list/table/editorial view, not a duplicate of the interactive cover shelf. Statistics uses the authored Weaves; no metrics are inferred or hardcoded. The core controls which Page types can use a saved Thread and which Weaves can connect to it. Configure a component's Use Page Thread option where compatible.

The existing Shelf and game detail controller, headless play logger and picker are unchanged. New authored Pages use a small appearance module and Knott's existing embed runtime for components. All Page links resolve against the publication base path. New layouts share the same appearance preference key as the Shelf. A missing managed menu leaves the Shelf's previous navigation unchanged, and the authored Page layouts retain a Shelf fallback link. An explicitly empty menu clears the managed links.

## Local build

Apply reviewed configuration to a disposable local project, or publish through Workbench. Run `node knott/publish.mjs --base-url http://localhost:8000/` and then `node knott/dev.mjs --root dist --port 8000`. The source server alone does not generate authored Page routes.

## Statistics (01.17)

With Knott 1.2.0 and Boardgame Shelf 01.17, select the Statistics theme layout for a Composed Page. See [Statistics](STATISTICS.md) for authoring lifetime collection measures, connected play activity and visualisations. Existing Overview Pages remain unchanged until you choose the new layout.
