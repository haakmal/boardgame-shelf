# Website themes

Use the supplied renderer, replace it, or read the API directly. **Appearance → Website → Theme** selects the website theme; **Publishing** selects the homepage String and page routes. These choices are stored in the manifest:

```yaml
fabric:
  theme: index
  string: games
```

`fabric/themes/` contains Index, Editorial and Table, each with `index.html`, `knot.html` and `style.css`. Shared styles: `fabric/style.css`. List renderer: `fabric/app.js`. Source previews include drafts; generated pages remain static.

## Choose a theme

Open **Appearance** from the project menu. Under **Website**, choose a **Theme** and use **Preview** to open its source example. Previewing stages no changes. **Save** keeps the website choice as a browser draft; review and **Publish** it through the normal workflow.

The **Workbench** section in the same panel controls this browser's Mode and Density. Those preferences apply immediately and are separate from the website theme.

Theme selection changes the homepage's theme stylesheet and built-in presentation, plus the collection and individual-page templates used when publishing. Root `index.html` remains your homepage source, including its custom HTML and placed weaves. Selecting a theme does not replace that file with the theme's collection template.

The gallery at `/fabric/themes/` remains a set of previews. Opening one does not select it for the website. Custom source templates can likewise pin their own `data-theme` for previewing.

## Add a theme

Place the theme's files in `fabric/themes/<folder>/` through your local editor or Git. The folder must contain `index.html`, `knot.html` and `style.css`; templates follow the conventions below.

In **Appearance → Website**, open **Add theme**, enter the folder name, such as `boardgames`, and add it to the list. Use a lowercase name beginning with a letter, followed by letters, digits, hyphens or underscores. Knott checks the required files before selecting the new option. **Save** records the selected theme and its registration together in `knott.yaml`; no manual YAML edit is needed. A missing file leaves your selection and drafts available for correction.

Registration identifies an existing theme folder. It does not upload files or scan server directories. The browser checks files on the site currently open: a local folder is not yet available to the hosted Workbench. When publishing a locally added theme, commit its files together with the selected manifest, or deploy the files before selecting it on the hosted site. Workbench's YAML draft review does not upload theme HTML, CSS or JavaScript.

The optional registered list is ordinary configuration:

```yaml
fabric:
  theme: boardgames
  string: games
  themes: [index, editorial, table, boardgames]
```

If `themes` is absent, the selector starts with Index, Editorial and Table. It always retains the current theme as an option, including an existing custom theme. Registration and selection use the same draft, export and Git workflow as other project settings.

## Lists and pages

Schema presentation selects fields:

```yaml
presentation:
  primary: title
  secondary: [categories, min_players, max_players]
  detail: [notes, categories, available]
```

Omit `detail` for all fields, with the primary label as heading. Include `id` explicitly if needed. References show labels and link to enabled pages.

Enable pages in Publishing, or in the manifest:

```yaml
strings:
  games:
    label: Games
    schema: data/schemas/games.yaml
    data: data/strings/games.yaml
    publish: { enabled: true, path: games }
```

`id: azul` becomes `/games/azul/`. An explicit `slug` overrides the stable-ID fallback. Use lowercase letters, numbers, hyphens and underscores. Conflicting paths fail validation or the build.

Set `entryOnly: true` on a knot to keep it listed without a page, link or preview modal:

```yaml
- id: spare-token
  title: Spare token
  entryOnly: true
```

Absent or `false` keeps normal page behavior. References still show the record's label; filters, randomisers and other weaves still receive its data. Disabling pages for the whole string also gives plain list labels in both source previews and published output. An existing slug is retained, ready for normal validation if pages are re-enabled.

## Custom labels

Use the shared route helper instead of assembling URLs. From a module at the project root:

```js
import { knotHref } from './knott/core/routes.js';

function labelFor(config, string, record, basePath = '/') {
  const href = knotHref(config, string, record, { basePath });
  const label = document.createElement(href ? 'a' : 'span');
  label.textContent = record.title ?? record.id;
  if (href) label.href = href;
  return label;
}
```

Pass the site's base path, such as `/collection/`. A `null` result means no page; do not attach a modal handler either. The supplied `fabric/app.js` applies these rules to all three themes. Custom frontend code should honour the same setting; existing theme templates need no changes.

## Templates

Root `index.html` is the homepage; collections use the theme index template. Comment slots retain source fallbacks:

```html
<h1 id="title"><!--knott:title-->Games<!--/knott:title--></h1>
<!--knott:content-->
<p id="status">Loading…</p>
<div id="knots"></div>
<!--/knott:content-->
```

Keep `knott:head` in `<head>` for metadata. The source renderer also needs `main[data-string][data-view]` and the IDs above. Empty data attributes use the manifest's string and theme.

Knot templates support `{{title}}`, `{{content}}`, `{{head}}`, `{{base}}`, `{{string}}` and `{{backHref}}`. The base includes leading/trailing slashes. Content and metadata are HTML; text values are escaped. Relative `href` and `src` attributes are rebased for generated pages. Templates are trusted code, not a general template language.

The Index theme source at `fabric/themes/index/index.html` can be previewed at `/fabric/themes/index/`; it also supplies generated collection pages such as `/games/`. It is separate from the root homepage. Relative asset paths in a template must start from the template's source location. Inline JavaScript import specifiers are not rewritten by the publisher.

## Content

Markdown supports paragraphs, headings, lists, quotes, emphasis, links and code; raw HTML is escaped. Plain text retains line breaks. Images accept paths such as `fabric/media/azul.jpg` or HTTP(S) URLs. Relative links/images start at the project root; no media uploader is included.

`description` or `summary` supplies record metadata, falling back to `project.description`. A record's `image` can supply a social image. `publishing.siteUrl`, or the workflow's URL, enables canonical links and a sitemap. Local builds can override it with `--base-url`.

## Weaves

The [Loom](loom.md) configures Randomisers, Filtered lists, Counters and Input controls, previews the actual website component and provides **Copy embed**. Conditions and optional knot selections choose eligible records; a result-label field controls their displayed text. Input reuses schema fields through a Form, Button, Number, Text area or Toggle. The theme styles those controls without implementing their writes. Paste the generated section where it belongs in your HTML. Its `data-knott-weave` value is a stable saved ID. Later configuration changes follow the normal Save and Publish flow; the placed HTML stays the same.

Input controls save browser drafts for review in Workbench on the same browser and project URL. They do not collect remote visitors' submissions into your repository. Standard read-only embeds use published data; publish a saved draft and reload before expecting those results to change. A custom page can share a draft-aware client between an Input and related counts; see the [Data API example](api.md#input-controls-and-related-counts).

Place the first embed by editing the source HTML and committing it with Git or GitHub's file editor. On the supplied homepage, put the complete generated code before `<!--knott:content-->`, after the heading. The publisher replaces that marked content region; custom HTML outside it is retained. External HTML edits do not appear in Knott's YAML draft review. Copying an embed does not itself alter the page.

Use `./` in Loom's path field for the root homepage, or `../../../` for a file in `fabric/themes/index/`. The generated embed uses an external `embed.js` loader so both its stylesheet and script follow the publisher's path adjustments. For a knot template, place the embed outside the `{{content}}` token. Replace an older inline embed when placing it in a generated template.

For a reusable Input tied to the surrounding record, supply a named page value on its section:

```html
<section class="knott-weave" data-knott-weave="played"
  data-knott-context='{"gameId":"azul"}'></section>
```

The saved configuration uses `values: {game_id: {context: gameId}}` when creating a play, or `targetContext: gameId` when editing that game. The theme supplies the actual record ID; the publisher does not replace a literal `azul` or infer it from a URL. For components created in JavaScript, pass `context` to `mountWeave()`. Context is a snapshot, so dispose and remount when the surrounding record changes. See [Played button](weave-recipes.md#played-button) for the complete configuration and [Input](loom.md#input-forms) for other controls.

`fabric/weaves/style.css` provides optional bordered monochrome styles. Override its `.knott-weave-*` classes in the theme:

| Hook | Use |
| --- | --- |
| `.knott-weave` | Placement and outer layout |
| `.knott-weave-title` | Component heading |
| `.knott-weave-form` | Shared input form layout |
| `.knott-weave-input-button`, `.knott-weave-input-number`, `.knott-weave-input-textarea`, `.knott-weave-input-toggle` | Styling for one compact control |
| `.knott-weave-action` | Action or save button |
| `.knott-weave-value` | The current number beside an adjustment button |
| `.knott-weave-toggle` | Toggle label and checkbox |
| `.knott-weave-status` | Validation and save feedback |

Keep labels, keyboard focus and status feedback visible when restyling. The shared script supplies behavior; ordinary HTML/CSS controls layout. No visual page builder is included.

The simple `fabric/examples/weaves/` page puts the first saved randomiser above its String's list. It reads files without browser drafts. `fabric/examples/boardgames/` demonstrates an application using Games and Play history, including local draft logging. Neither example is required by the CMS.

Weave results link to eligible clean pages through the shared route helper. Entry-only records and Strings without pages stay plain labels. In a source-only local preview, page links need a generated build before those routes exist. Older inline-configuration snippets keep their copied rules; replace them with a Loom ID embed if future edits should follow the saved weave.
