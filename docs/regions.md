# Regions and reference themes

Knott 04.13.2 completes the Fabric cycle. Themes remain authored HTML/CSS/JS with an optional contract. The [design charter](principles.md) still applies.

## Configure reference themes

In Appearance → Website, Index, Editorial and Table now expose Density and Page width. Editorial also exposes Number entries and Show collection metadata. The controls apply to those themes' collection layouts; they do not change the schema or saved Knots. Defaults reproduce the original design. Theme settings are saved per theme in `knott.yaml`; Use theme value removes an override. Source previews of the selected theme use saved project settings after reload, and generated pages carry the corresponding attributes for static CSS. Selecting a theme does not install or replace a homepage.

## Place saved Weaves

Open Theme configuration → Regions. Choose a saved Weave by name, Add, and use Move up, Move down or Remove to arrange the list. Save and Publish as usual. A region is an ordered placement, not a new Weave. Editing a saved Weave in Loom still updates every placement. A region only appears on pages with its named slot. Contextual Weaves still require a suitable page context; placing one does not grant write permissions or supply new values. Choose a region appropriate to the Weave. Avoid placing duplicate filters or Inputs elsewhere on the same page.

Index, Editorial and Table provide Before collection and After collection on their collection templates. To opt your authored root homepage into the same placements, add these empty divs outside the publisher's content slot:

```html
<div data-knott-region="introduction"></div>
<!-- existing collection content -->
<div data-knott-region="after_collection"></div>
```

Load `fabric/weaves/style.css` and `fabric/weaves/embed.js` using correct paths once, as for an ordinary saved embed. The supplied collection templates already include them. Source-preview Weaves use the existing published reader and draft-aware writer; publish configuration changes to see them in this loader. Standard reference-theme appearance settings use the draft-aware collection renderer in source previews. Boardgame Shelf's custom controller uses its existing draft-aware client and shared registry.

## Declare custom regions

In `fabric/themes/<theme>/theme.yaml`:

```yaml
format: 1
name: My theme
regions:
  - id: toolbar
    label: Toolbar
    description: Above the collection.
```

The placement is stored in the existing project manifest, not in a new file:

```yaml
fabric:
  theme: my-theme
  themeSettings:
    my-theme:
      regions:
        toolbar: [game-filters, matching-games]
```

Declare a region with a unique lowercase ID, label and optional description. Use one empty `<div data-knott-region="toolbar"></div>` per page outside binding scopes, repeat templates and content slots. The publisher emits saved-ID embed sections in order before resolving bindings, so a placed Filter's fixed conditions participate in static collection binding. The existing loader mounts those sections before connected consumers. Empty regions produce no visible controls. A missing declaration is inert; malformed nonempty slots fail rather than overwriting authored content. Authored headings, text, images and other components stay in the surrounding HTML. Arbitrary rich content placement is intentionally not added as another data model.

For a custom controller with an existing Knott client and Thread registry, call `mountRegions(scope,{knott,config,theme})` from `fabric/regions.js` before `mountWeaves` on the same scope. Do not start a second loader. The region expansion happens once per page mount; reload after changing project configuration. Inactive themes retain their placements. Remove a Weave from all configured regions before deleting it from Loom; invalid saved IDs are rejected on configuration save/publication.

Boardgame Shelf supplies Collection extras and Game extras through the existing extra-Weaves area; authored embeds there are retained. Its selected-game Input and picker are not region-managed.

## Workbench disclosure convention

Use `disclosure(label,{open,onToggle})` from `knott/workbench/disclosure.js` to create a native details/summary section with a `.disclosure-body`. The full heading is the toggle; the caret points right when closed and down when open. Borders, inset padding, section gaps and hover/focus states use the Workbench tokens. Nested sections use the same pattern without duplicate outer margins. Leave menu popovers and field help as their distinct existing controls. No animation or JavaScript keyboard emulation is needed.

## Examples and checks

The [Fabric composition guide](fabric-composition.md) contains specific/current Knot bindings, repeat templates and partials. Use those authored HTML patterns with Regions placed outside binding scopes. `npm run check` exercises the actual publisher and controllers against isolated fixture data. Test a source preview, a project-prefix build, light/dark and compact/comfortable Workbench, keyboard opening/closing, region ordering, and an Input/Filter beside a connected collection. No source data or authored homepage is replaced by this increment.

Index also supplies an optional **Directory grid** collection layout under String actions → Page fields. It uses the standard schema-selected title rather than assuming a Field called title. Its common footer is a build-time partial. Inspect the published layout rather than opening its raw template file. For a full declarative repeated-card example using the starter Games schema, open [the composition example](../fabric/examples/composition/index.html) and inspect its HTML and CSS.
