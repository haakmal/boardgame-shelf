# Compose the site

Fabric gives the same content and interactions different public forms. A game can appear as a link in a directory, a cover in a gallery or a card in a shortlist. Its YAML does not change.

## Select and configure a theme

Settings → Appearance selects a theme and shows its declared settings. Index, Editorial and Table expose Density and Page width; Editorial also offers numbering and collection metadata. The optional Boardgame Shelf theme provides catalogue, picker and play-history configuration. Use Settings → Connections, Field mappings and Regions. These controls come from `theme.yaml`, not from arbitrary JavaScript execution. The effective value comes from an explicit project override, then legacy settings.js, then the theme default.

For example, map Boardgame Shelf's duration role to the numeric `playing_time` Field, select the existing Game filters Weave and keep `shelf` as the catalogue Thread. Save stages the manifest. Reload a source preview after saving and publish for other browsers. Use theme value removes an override. Theme selection does not replace an authored homepage.

### Site identity and core links

Every theme configuration also provides a **Site identity and links** section. It can change a marked site name, hide or relabel Workbench, Handbook, Themes and Home links. These are common project overrides stored under the selected theme in `knott.yaml`; they do not edit `settings.js` or the theme's source HTML. A theme declares supported controls in the optional `chrome` list in `theme.yaml`, then marks a wrapper with `data-knott-chrome="workbench"` (or `handbook`, `themes`, `home`, `site-name`) and, for visible text, a child with the matching `data-knott-chrome-label` value. Legacy themes without a contract can use the common controls once they add the same HTML markers. For an icon-only link, Knott updates its accessible label and title. Unmarked elements remain controlled by the theme's HTML and CSS. For example, Boardgame Shelf can hide its Workbench icon or rename its Handbook link without changing the theme controller. The static publisher applies these choices to built pages; the browser runtime applies them in source previews.

## Write a theme

A theme is ordinary HTML/CSS/JS. Copy `fabric/themes/index/` into a new folder, e.g. `fabric/themes/my-shelf/`, and keep its `index.html`, `knot.html` and `style.css`. Update the theme identity and stylesheet paths. Register the folder via Settings → Appearance → Add theme after it is served by the project. The root `index.html` remains the homepage; the theme templates are used for generated collection and Knot routes.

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

A theme can declare named placements for saved Weaves. Index, Editorial and Table have Before collection and After collection. Under Settings → Regions, select the Game picker or a Counter by name, Add, reorder, Save and Publish. A Region is only visible where the template has its named slot. For an authored homepage using a reference theme, add an empty `<div data-knott-region="introduction"></div>` outside content slots and binding scopes. Load the stylesheet and embed loader once. Remove a Weave from its regions before deleting it. Boardgame Shelf's Collection extras and Game extras use its existing registry and controller.

Regions are not another content store or a page builder. The designer owns surrounding headings, layout and markup. Existing manually authored embeds are preserved; avoid duplicate placements.

**Reference:** [Theme authoring](../fabric.md), [theme contracts](../theme-contracts.md), [Fabric composition](../fabric-composition.md), [Regions and reference themes](../regions.md), [working HTML/CSS example](../../fabric/examples/composition/index.html).

## Chain presentation

A saved Chain can be embedded as a Standard component or executed headlessly by a theme. The website does not inherit Loom's authoring controls. See [Chains](../chains.md) for the embed and execution contract.

## Independent Pages

Fabric now has a dedicated authoring workspace. Collection Pages use a String as their source; Content Pages use one Knot. They have stable IDs and explicit URL paths, independently of generated String and Knot routes. Saving a Page stages the project manifest; publishing builds its route. Source Strings do not need their own publishing routes enabled. Removing a Page does not remove its source.

### Compose a Page

In Fabric, choose New Page and enter a title and unique path. Collection and Content Pages can include named saved Weaves or Chains before and after their source. A Composed Page has no implicit source: place one or more components in Main content, with optional Before and After groups. An Interaction Page contains exactly one main Weave or Chain. Use the arrows to arrange components within each group. Remove a placement without deleting its saved definition. Save Page stages `knott.yaml`; publishing produces the URL. Page references protect saved components from removal until disconnected.

The Edit / Preview selector shows a read-only content and placement sketch using actual records (up to 20 collection rows). It does not execute a Weave or Chain or apply theme HTML. To test the final site, publish a disposable manifest and serve the built output. Published components use their saved configurations and existing embed runtime. In a Content Page, a contextual Weave can use the original Knot ID. Preview never stages records.

### Declare Page layouts

Theme developers can add an optional `page` list to the existing `layouts` mapping in `theme.yaml`. Do not replace existing collection or Knot layout definitions:

```yaml
layouts:
  page:
    - id: dashboard
      label: Dashboard
      template: layouts/dashboard.html
      types: [composed, interaction]
```

Add `layouts/dashboard.html` to that theme. A complete minimal template is:

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title data-knott-title>Page</title>
  <!--knott:head--><!--/knott:head-->
  <link rel="stylesheet" href="../style.css">
</head>
<body>
  <main class="dashboard">
    <h1>{{title}}</h1>
    <!--knott:content--><!--/knott:content-->
  </main>
</body>
</html>
```

The publisher fills exactly one complete content slot (or `{{content}}`) with the ordered composition, resolves asset paths and adds the component stylesheet and loader if needed. Do not add a second loader or a specialised catalogue bootstrap to these templates. Existing partials and theme chrome markers can be used. Choose a compatible layout in Fabric; a layout belongs to the declaring theme, and switching to a different theme uses the neutral shell. Missing or malformed selected layouts prevent publication before replacing existing output.

Knott 1.1 uses three standard placement regions, not arbitrary theme-defined named slots. Reusable Thread definitions and Page-specific collection context are described below. Existing theme files and generated routes remain unchanged. See `knott/updates/1.1.0-alpha.2.md` for the Page manifest example.

## Website navigation

In Fabric, switch from Pages to Navigation. Create navigation, then add, label, reorder or remove links. Destinations are Home, a saved Page, a published String collection, or an absolute HTTP(S) URL. Only selected destinations appear in the menu. Unlisted Pages remain published and accessible directly. Links to Pages and Strings store their stable IDs, so changing a route updates the menu on the next build. A linked Page cannot be removed, and a linked String cannot be removed or have its publishing disabled, until the corresponding link is removed or changed.

Save Navigation stages `knott.yaml`, not content. The menu preview is read-only. Use theme default restores the original navigation after saving and publishing. An explicitly empty list is different: it displays no links in managed slots.

```yaml
fabric:
  # Keep your existing theme, String, pages and other settings.
  navigation:
    - label: Home
      target: {kind: home}
    - label: History
      target: {kind: page, id: history}
    - label: Recipes
      target: {kind: string, id: recipes}
    - label: Project notes
      target: {kind: external, url: 'https://example.org/notes/'}
```

### Opt a theme into managed navigation

Neutral authored Pages use the configured menu automatically. Existing theme templates and the authored homepage are unchanged unless the theme declares the following optional top-level property in `fabric/themes/<theme>/theme.yaml`:

```yaml
navigation: true
```

Place the following paired slot in the desired navigation container in the homepage, collection/Knot templates and any custom Page layouts (or a shared partial included by them):

```html
<nav aria-label="Site">
  <!--knott:navigation-->
  <a href="/">Home</a>
  <!--/knott:navigation-->
</nav>
```

The root-relative fallback is rebased to the project prefix during publication, just like other template links. With managed navigation configured, the publisher replaces the complete slot with escaped anchors in the saved order. Internal links use the project base path; the exact current destination receives `aria-current="page"`. The theme controls all presentation. Keep persistent administrative links, theme controls and other independent navigation outside the slot. A theme without the opt-in, or a template without a slot, keeps its existing navigation. No generated URL is changed by adding or removing menu links. Nested menus and multiple named menu groups are not part of this first navigation contract.


## Saved Threads and Page context

Open **Fabric → Threads**, create a named Thread, choose a source String and add fixed conditions. All conditions must match; no conditions include the entire String. Values retain their types, and missing values do not match ordinary comparisons. Save Threads stages only the manifest. Existing data is neither copied nor rewritten. IDs are assigned from the initial name and remain stable when the display name changes.

Open a Collection Page, select its source String, then select a compatible **Page Thread**. This is a reusable view of the String, not another String. Composed and Interaction Pages can also choose a Thread to supply collection context to their components; Content Pages retain their existing individual Knot context. A Page can select one saved Thread in this release.

In Components, enable **Use Page Thread** on compatible read Weaves or Filter controls. Only components using the Thread's String can connect. The placement supplies the Thread name without editing the saved Weave. Chains retain their authored graph: choose the matching named Thread in the Chain's read-stage Weave (`fromThread`), and select that Thread on the Page. Run the read stage again after changing visitor filters to obtain a new result. No Action is executed implicitly.

```yaml
fabric:
  threads:
    - id: two-player
      name: Two-player games
      source: games
      filters:
        - {field: min_players, operator: lte, value: 2}
        - {field: max_players, operator: gte, value: 2}
  pages:
    - id: for-two
      title: Games for two
      path: for-two
      type: collection
      source: {string: games}
      layout: table
      thread: two-player
      components:
        - {kind: weave, id: count-games, region: before, thread: true}
```

The build publishes matching collection rows using the fixed baseline and the fixed conditions of connected Filter Weaves. On the published Page the registry applies the same baseline; visitor conditions can narrow but never widen beyond it. Clearing visitor filters does not clear saved conditions. A second Page using the same Thread has its own runtime session. The preview in Fabric shows the saved baseline and component placements, not live visitor controls. Loom discovers saved Threads and uses their baseline for Weave and Chain preview.

The new baseline applies to authored Pages that explicitly select a saved Thread, not to older theme-specific mounts which keep their existing page-local Thread behaviour. Custom themes using their own headless clients must explicitly opt in to a saved Thread registry. Saved conditions use stored Fields, not computed relations or cross-String joins. A linked Page prevents removal of its Thread; deleting a source String or removing a condition Field requires disconnecting or adjusting saved Threads first. A Thread is not a permission boundary: the published source remains public.

## Authoring level

Basic keeps Pages, Navigation, all saved components and their ordering. Existing Thread connections are shown read-only; use Advanced to create Threads or change Page context. Changing a connected Page's type or source requires Advanced, because these edits can clear its connections. Removing a placement explicitly still removes that placement. Unfinished Fabric sessions retain their current controls until saved or discarded.
