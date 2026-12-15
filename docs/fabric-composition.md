# Fabric composition

Knott 04.13.1 adds opt-in HTML Field bindings, repeat templates, named layouts and build-time partials. The existing three-file themes, slots, generic renderer and custom controllers work as before. There is no template expression language or required framework. This guide uses the Games String as an example; use the actual String, Knot and Field keys in your project.

## Compose a particular Knot

Write ordinary HTML outside any `knott:content` slot that the publisher replaces:

```html
<article data-knott-string="games" data-knott-knot="azul">
  <img data-knott-field="image" data-knott-alt="title" loading="lazy" alt="">
  <h2><a data-knott-link data-knott-field="title"></a></h2>
  <span data-knott-field="max_players"></span> players
</article>
```

`azul` is the stable record ID, not its page slug. The publisher resolves this scope at build time. On a published Knot page, `<article data-knott-knot="current">` binds the actual page's record. On a published collection page `data-knott-string="current"` (or an empty attribute) selects its String; on the homepage it selects the configured homepage String. Current is reserved as a context selector. Explicit IDs are otherwise used. A Knot with `entryOnly: true` or disabled pages has no record href. The anchor's text remains available. The default rendering is escaped text (including numbers, false, and comma-separated lists). Select labels and reference display labels are resolved through the existing schema. An image binding sets `src` using the existing safe URL resolver; `data-knott-alt` sets the alternative text from a Field. For a Field containing a URL rather than a record link use `<a data-knott-field="website" data-knott-as="url">Website</a>`. A Markdown Field is safely rendered in a block container such as `<section data-knott-field="description"></section>`. Use `data-knott-as="text"` for literal Markdown text. A missing value renders empty; an unsafe image/link destination is removed. Unknown literal Field keys, missing explicit Knots and malformed scopes report errors instead of guessing. Computed Relations are not stored Field bindings; retain the standard relation renderer or use the API. Visibility settings are not access controls, and explicit authored bindings select the Field independently of the standard detail-field list.

For portable themes use a declared Field role: `data-knott-field="@cover"` or `data-knott-field="@title"`. The active theme's effective Field mapping for the scope's String is used; an unresolved optional role stays empty. See [Theme contracts](theme-contracts.md). No record or schema is rewritten by a binding.

## Repeat a collection

The author owns the layout. A native template contains one repeated fragment, and a separate results container receives the records. Use CSS classes rather than repeated HTML IDs.

```html
<section data-knott-string="games" data-knott-thread="shelf">
  <template data-knott-repeat>
    <article class="game">
      <img data-knott-field="image" data-knott-alt="title" alt="" loading="lazy">
      <h2><a data-knott-link data-knott-field="title"></a></h2>
      <p><span data-knott-field="max_players"></span> players</p>
    </article>
  </template>
  <div data-knott-results class="gallery" aria-live="polite"></div>
</section>
```

The `data-knott-thread` attribute is optional. With it, use an existing saved Filter Weave with the same source String and Thread, placed **outside** the binding scope, for example `<section data-knott-weave="game-filters"></section>`. Place the normal Weave stylesheet in the head and the stable embed script once, after the authored markup (paths are relative to the page source, or use `{{base}}` for built templates):

```html
<link rel="stylesheet" href="./fabric/weaves/style.css">
<script type="module" src="./fabric/weaves/embed.js"></script>
```

The loader now mounts HTML bindings after Weaves using their shared published client and page-local Thread registry. The static publisher renders the initial collection, including the fixed conditions of saved or inline Filter embeds actually authored on the page. Visitor state is never published. Live filtering reuses the Thread snapshot; no extra source String/schema reads on filter input. A Thread error or empty set does not cause a new unfiltered query. Without the script, built pages still contain full bound HTML. Source previews require the loader for data. `current` Knot needs a real published Knot route or an explicit context supplied by an advanced controller; an unbuilt `knot.html` file alone has no current record. Standard Fabric collection hooks (`main[data-string][data-view]`) are independent; do not put a second renderer in charge of the same bound scope. Keep forms, interactive Weaves and executable elements outside binding scopes. The initial implementation requires explicit balanced, DOM-valid HTML tags within scopes, no nested scopes, no repeated IDs, no arbitrary attribute expressions or raw HTML values. Use the API for advanced custom interactions. Static build and browser use the same Field renderer.

## Named layouts

Retain `index.html`, `knot.html` and `style.css` in the theme root. Add optional alternative files under `layouts/`, and declare them in `theme.yaml`:

```yaml
layouts:
  collection:
    - id: gallery
      label: Gallery
      template: layouts/gallery.html
  knot:
    - id: article
      label: Article
      template: layouts/article.html
```

In Workbench, select a String, then **String actions → Page fields**. If the selected theme declares layouts, choose Collection layout or Knot layout. These choices belong to the String schema, per theme, not to individual Knots. Default uses the original root files; other themes' assignments are retained. YAML example:

```yaml
presentation:
  layouts:
    my-theme:
      collection: gallery
      knot: article
```

The static publisher uses those templates for that String's generated pages. The authored root homepage stays as it is. A missing selected layout fails the build before replacing a good output. Named layouts may use existing content slots or explicitly authored bindings. The generic renderer and standard detail slots are unchanged. A custom bound layout is responsible for its own visible Fields.

## Shared HTML fragments

Add `partials/header.html` and include it in any authored homepage or selected theme template with:

```html
<!--knott:include header-->
```

The publisher expands these includes before slot replacement and bindings. A partial is ordinary HTML; includes may nest to a bounded depth, and missing files, recursive includes and paths outside the theme's `partials/` folder are rejected. Use simple names without extensions or path separators. Relative links are interpreted from the containing page template; `{{base}}` is useful for project-root links. Partials are build-time features (an unbuilt source preview does not expand them). No code execution or parameter language is introduced.

## Verify a design

Run `npm run check` (Node 24), then `npm run publish:site -- --base-url http://localhost:8123/` and `npm run dev -- --dir dist --port 8123`. Inspect actual generated routes, disabled-JavaScript output, responsive layout, keyboard links, escaping, empty matches, shared filters, role mappings and source drafts. The publisher reads files on disk; export/review browser drafts before a local build. No content migration is needed. Keep the design charter and existing save/publish workflow.

## Optional Regions

Place theme-declared Regions outside binding scopes. See [Regions and reference themes](regions.md) for configuration and examples.
