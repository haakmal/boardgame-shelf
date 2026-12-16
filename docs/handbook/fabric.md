# Compose the site

Fabric gives the same content and interactions different public forms. A game can appear as a link in a directory, a cover in a gallery or a card in a shortlist. Its YAML does not change.

## Select and configure a theme

Appearance → Website selects a theme and shows its declared settings. Index, Editorial and Table expose Density and Page width; Editorial also offers numbering and collection metadata. The optional Boardgame Shelf theme provides catalogue, picker and play-history configuration. Open Theme configuration for connections, Field mappings and Regions. These controls come from `theme.yaml`, not from arbitrary JavaScript execution. The effective value comes from an explicit project override, then legacy settings.js, then the theme default.

For example, map Boardgame Shelf's duration role to the numeric `playing_time` Field, select the existing Game filters Weave and keep `shelf` as the catalogue Thread. Save stages the manifest. Reload a source preview after saving and publish for other browsers. Use theme value removes an override. Theme selection does not replace an authored homepage.

### Site identity and core links

Every theme configuration also provides a collapsed **Site identity and links** section. It can change a marked site name, hide or relabel Workbench, Handbook, Themes and Home links. These are common project overrides stored under the selected theme in `knott.yaml`; they do not edit `settings.js` or the theme's source HTML. A theme declares supported controls in the optional `chrome` list in `theme.yaml`, then marks a wrapper with `data-knott-chrome="workbench"` (or `handbook`, `themes`, `home`, `site-name`) and, for visible text, a child with the matching `data-knott-chrome-label` value. Legacy themes without a contract can use the common controls once they add the same HTML markers. For an icon-only link, Knott updates its accessible label and title. Unmarked elements remain controlled by the theme's HTML and CSS. For example, Boardgame Shelf can hide its Workbench icon or rename its Handbook link without changing the theme controller. The static publisher applies these choices to built pages; the browser runtime applies them in source previews.

## Write a theme

A theme is ordinary HTML/CSS/JS. Copy `fabric/themes/index/` into a new folder, e.g. `fabric/themes/my-shelf/`, and keep its `index.html`, `knot.html` and `style.css`. Update the theme identity and stylesheet paths. Register the folder via Appearance → Website → Add theme after it is served by the project. The root `index.html` remains the homepage; the theme templates are used for generated collection and Knot routes.

Use CSS to decide grid, typography and spacing. The optional theme contract can describe settings, Field roles, Threads, layouts and Regions. Declaring a setting alone does not apply CSS; a theme must use the setting. The reference themes show how the supplied presentation settings work.

## Bind individual Fields

This root-homepage example displays only the name and player range of one specific game. Knott retrieves the record once; individual bindings are presentation, not individual network requests.

```html
<article data-knott-string="games" data-knott-knot="azul">
  <h2 data-knott-field="title"></h2>
  <p><span data-knott-field="min_players"></span>–<span data-knott-field="max_players"></span> players</p>
</article>
<script type="module" src="./fabric/weaves/embed.js"></script>
```

Add `<img data-knott-field="image" data-knott-alt="title" alt="">` after adding the optional image Field. In a generated Knot template, `data-knott-knot="current"` selects the page's record. `data-knott-field="@cover"` uses a declared Field role if one is mapped. Text is escaped; image and link destinations are validated. Missing values remain predictable. See the [binding reference](../fabric-composition.md) for supported outputs.

## Compose a connected collection

Use a native repeat template to describe one card. Put a Filter Weave outside the binding scope and use a single loader. This root-homepage example assumes a saved Filter ID `game-filters` connected to Games / `shelf`:

```html
<section class="knott-weave" data-knott-weave="game-filters"></section>
<section data-knott-string="games" data-knott-thread="shelf">
  <template data-knott-repeat>
    <article class="game">
      <h2><a data-knott-link data-knott-field="title"></a></h2>
      <p data-knott-field="categories"></p>
    </article>
  </template>
  <div data-knott-results class="gallery"></div>
</section>
<script type="module" src="./fabric/weaves/embed.js"></script>
```

Use your actual Filter ID and load the Weave stylesheet. Style `.gallery` with CSS Grid. Without a Thread the collection is independent. The static publisher emits complete initial content, including applicable fixed Filter conditions; visitor choices update it at runtime. Keep forms, Weaves and scripts outside the binding scope. No nested scopes, arbitrary expressions or repeated IDs. Do not put the standard renderer and a custom binding renderer in charge of the same content.

## Layouts and partials

Named collection and Knot layouts are declared in `theme.yaml` and selected per String under String actions → Page fields. For Games, try the Index Directory grid layout. Default uses the original `index.html` and `knot.html`. Alternative layouts do not replace the authored homepage. A missing selected layout fails publication before replacing a good build.

Reuse ordinary fragments in `partials/`, such as `header.html`, through `<!--knott:include header-->`. Partials expand during publication, not in an unbuilt source preview. Paths and nesting are checked. Use `{{base}}` for project-root assets in generated templates.

## Place Weaves in Regions

A theme can declare named placements for saved Weaves. Index, Editorial and Table have Before collection and After collection. Under Theme configuration → Regions, select the Game picker or a Counter by name, Add, reorder, Save and Publish. A Region is only visible where the template has its named slot. For an authored homepage using a reference theme, add an empty `<div data-knott-region="introduction"></div>` outside content slots and binding scopes. Load the stylesheet and embed loader once. Remove a Weave from its regions before deleting it. Boardgame Shelf's Collection extras and Game extras use its existing registry and controller.

Regions are not another content store or a page builder. The designer owns surrounding headings, layout and markup. Existing manually authored embeds are preserved; avoid duplicate placements.

**Reference:** [Theme authoring](../fabric.md), [theme contracts](../theme-contracts.md), [Fabric composition](../fabric-composition.md), [Regions and reference themes](../regions.md), [working HTML/CSS example](../../fabric/examples/composition/index.html).
