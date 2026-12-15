# Website themes

A theme gives Knott's data a website. It supplies ordinary HTML and CSS, with JavaScript when the page needs an interaction. Workbench edits the content and Loom configures weaves; the theme decides where that content and those controls appear.

Start by copying a supplied theme and changing its stylesheet. Add a custom renderer only when your layout needs more than the supplied list, table or editorial presentation. No framework or build tool is required to write a theme. Node is used when you want Knott to generate clean page URLs.

## Make your first theme

This example uses the name `my-theme`. Run commands from the project folder containing `knott.yaml` and `package.json`.

### 1. Copy the Index theme

Choose a new folder name, then copy the three-file starter:

```sh
cp -R fabric/themes/index fabric/themes/my-theme
```

In the new `index.html`:

- Change `data-theme="index"` to `data-theme="my-theme"`.
- Change the theme stylesheet path from `../../../fabric/themes/index/style.css` to `../../../fabric/themes/my-theme/style.css`.
- Keep `data-string=""` to preview the homepage String selected in Publishing. Set it to a specific String ID only if this preview should always use that collection.

In the new `knot.html`, change `{{base}}fabric/themes/index/style.css` to `{{base}}fabric/themes/my-theme/style.css`. Keep the other paths and template slots.

For a dynamic browser title, use `<title>{{title}}</title>`. The publisher fills it when building. The supplied collection renderer also sets the source preview's title after loading data. A raw `knot.html` is a template, so inspect its title on a generated record page. Avoid comment slots inside `<title>`: browsers can display those comment markers as text before publication.

### 2. Make a visible style change

Edit the new `style.css`. For example:

```css
body { max-width: 54rem; }
h1 { font-size: clamp(1.75rem, 4vw, 2.5rem); }
.knot-list li { padding: 1rem 0; }
.knot-link { font-weight: 600; }
```

The shared `fabric/style.css` already supplies a neutral palette, automatic light/dark colours, field layouts and keyboard focus. Your stylesheet loads afterward and can override it. These files style the website; Workbench has its own interface.

### 3. Preview, register and select it

Use your existing static server, or start the optional server with Node 24 or newer:

```sh
npm run dev
```

Open `http://localhost:8000/fabric/themes/my-theme/`. If your server serves Knott at `http://localhost/my-project/`, use `http://localhost/my-project/fabric/themes/my-theme/` instead.

In Workbench, open **Appearance → Website → Add theme**, enter `my-theme`, choose **Add**, then **Save**. The homepage now uses the selected theme's stylesheet. The root homepage's HTML stays in place.

### 4. Check a generated page

A local build reads files on disk. If the theme selection or page settings are still browser drafts, use **Repository → Export drafts**, review the exported YAML and apply it to the project first. Enable pages for at least one String in **Publishing**.

```sh
npm run check
npm run publish:site -- --base-url http://localhost:8123/
npm run dev -- --dir dist --port 8123
```

Open `http://localhost:8123/`, then follow a record link. The last command serves the generated site; leave it running while testing. `npm run check` uses isolated sample content and preserves your existing `dist/`. `publish:site` builds your actual files into `dist/`.

Your first theme can stop here. The remaining sections explain how to change its structure and add interactions.

## Files and responsibilities

Only three files are required inside `fabric/themes/<name>/`:

| File | Purpose |
| --- | --- |
| `index.html` | Template for each published collection page; it can also be a source preview |
| `knot.html` | Template for each published record page |
| `style.css` | The stylesheet selected for that theme |

Keep these at the theme root. Knott does not look inside an arbitrary `templates/` folder for them. The folder name is the theme ID.

As a theme grows, group supporting files by purpose:

| Optional location | Contents |
| --- | --- |
| `assets/` | Page controllers, small JavaScript helpers, theme images or fonts |
| `examples/` | Copyable homepage starters, sample weave configurations and optional project documents |
| `docs/` | Longer setup instructions and the theme changelog |
| `settings.js` | A theme-defined settings object: String IDs, field mappings or saved weave IDs |
| `README.md` | A short introduction, file map and link to setup instructions |
| `boot.js`, `app.js`, `release.json` | Optional loading and release conventions chosen by the theme author |

None of those optional names has special meaning to Knott. A simple theme needs no settings object or loader. A larger application such as Boardgame Shelf can keep stable entry files at the root while grouping its implementation under `assets/`.

Keep site content in the project's configured data files. Do not duplicate records into a theme's JavaScript. If you provide example YAML, explain how to add it deliberately rather than silently overwriting an existing collection.

## Choose a theme

Open **Appearance → Website → Theme**, choose an option and use **Preview** to inspect its source page. Previewing stages nothing; **Save** stores the selection as a browser draft. Review and publish that draft through the normal workflow, or export it for local files.

The **Workbench** section in Appearance controls this browser's Mode and Density. Those immediate preferences are separate from the website's theme or its own appearance controls.

The theme gallery at `fabric/themes/` contains previews. Opening a preview does not select it. A preview can pin its own `data-theme`; the normal homepage leaves that value empty to follow the manifest.

## Add a theme

Place its folder under `fabric/themes/` through your editor or Git. Use a lowercase name beginning with a letter, followed by letters, digits, hyphens or underscores. **Add theme** checks the three required files before selecting the option. **Save** records registration and selection together in `knott.yaml`.

Registration identifies an existing folder. It does not upload files or scan the server. The hosted Workbench can only check files already deployed there. Commit the theme with the exported configuration, or deploy its files before registering it on the hosted site.

The optional registry is ordinary configuration:

```yaml
fabric:
  theme: my-theme
  string: games
  themes: [index, editorial, table, my-theme]
```

If `themes` is absent, the selector starts with Index, Editorial and Table. It always retains the active theme, including a custom one.

## Homepage, collections and records

These are separate source files with separate jobs:

| Website output | Source Knott uses |
| --- | --- |
| Project homepage | The project's root `index.html` |
| A collection such as `games/` | The selected theme's `index.html` |
| A record such as `games/azul/` | The selected theme's `knot.html` |

Selecting a theme updates the homepage's `#theme-style` stylesheet reference and the supplied renderer's presentation. It also selects collection and record templates for publication. It does not replace the root homepage HTML or install a custom controller into that page.

For a completely different homepage, a theme may supply `examples/home.html` written for the project root. Copying that file is an explicit installation step which replaces the homepage; retain any wanted custom sections first. Do not copy a nested collection preview unchanged to the root: its relative paths describe a different location.

## Templates

The supplied source renderer uses these hooks:

```html
<main data-string="" data-view="list" data-theme="my-theme">
  <h1 id="title"><!--knott:title-->Collection<!--/knott:title--></h1>
  <!-- Place authored sections and weave embeds outside the content slot. -->
  <!--knott:content-->
  <p id="status" role="status">Loading…</p>
  <div id="knots"></div>
  <!--/knott:content-->
</main>
```

Load `fabric/app.js` with a module script at the correct relative path. Keep the `title`, `status` and `knots` IDs if you use this renderer. Empty `data-string` uses the configured homepage String. Empty `data-view` follows the selected built-in presentation; a custom theme name falls back to a list. Naming a theme does not add a new rendering algorithm.

The publisher replaces the content slot with complete HTML. Include `<!--knott:head--><!--/knott:head-->` in `<head>` for generated metadata. Record templates can use tokens:

| Token | Value |
| --- | --- |
| `{{title}}` | Escaped collection or record title |
| `{{content}}` | Generated collection or field HTML |
| `{{head}}` | Metadata, canonical URL when configured, and the build marker |
| `{{base}}` | Project path, including leading and trailing slashes |
| `{{string}}` | Collection label |
| `{{backHref}}` | Back link supplied for a record page |

Comment slots allow readable source fallbacks in the body; tokens suit generated templates. Keep custom layout and embeds outside the content replacement region. Templates are trusted source code, with these few substitutions rather than a general template language.

## Asset paths

Write each relative path from the location of the file that contains it:

| File location | Path to Workbench | Path to the shared renderer |
| --- | --- | --- |
| Root `index.html` | `knott/` | `fabric/app.js` |
| `fabric/themes/my-theme/index.html` | `../../../knott/` | `../../../fabric/app.js` |

The publisher rebases HTML `href` and `src` attributes from the template's source location to the chosen project path. It does not rewrite JavaScript imports, CSS `url()` paths, arbitrary data attributes or strings inside scripts. A CSS URL is relative to its stylesheet; a module import is relative to its module.

For a custom module at `fabric/themes/my-theme/assets/app.js`, derive the project root from that module:

```js
import { createKnott } from '../../../../knott/core/knott.js';
const base = new URL('../../../../', import.meta.url);
const client = createKnott({ base });
const workbenchURL = new URL('knott/', base);
```

That root remains correct when a generated page sits at `games/azul/` or the whole project is hosted under `/my-project/`. Use it for data, links and shared controls. Root-relative links such as `/knott/` bypass a source project's subfolder.

An error saying a JavaScript module has MIME type `text/html` often means its URL returned an HTML error page. Inspect the requested path and status before changing server MIME settings.

## Lists and pages

Use **Presentation** in Workbench to choose displayed fields. The schema stores those choices:

```yaml
presentation:
  primary: title
  secondary: [categories, min_players, max_players]
  detail: [notes, categories, available]
```

Omit `detail` to show all fields, with the primary label as the heading. Include `id` explicitly if needed. References display labels and link to enabled pages.

Enable pages and choose their path in **Publishing**:

```yaml
strings:
  games:
    label: Games
    schema: data/schemas/games.yaml
    data: data/strings/games.yaml
    publish: { enabled: true, path: games }
```

A knot with `id: azul` gets `games/azul/`. An explicit `slug` overrides the ID fallback. A project hosted under `/my-project/` gets `/my-project/games/azul/`. Use lowercase letters, numbers, hyphens and underscores for slugs; conflicting routes fail validation or publication.

`entryOnly: true` keeps a knot in lists, references and weaves while suppressing its page, link and preview modal. Absent or `false` keeps normal page behaviour. Disabling pages for a whole String also produces plain labels. An existing slug is retained for later use.

### Custom labels

Use the route helper when making your own list. This example belongs in a module at the project root:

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

Pass the actual project path. A `null` result means no page; do not attach a modal handler either. The supplied renderer follows this rule. Its source preview opens eligible records in a dialog; published output links to the generated clean URLs.

## Content

Markdown supports paragraphs, headings, lists, quotes, emphasis, links and code; raw HTML is escaped. Plain text retains line breaks. Image fields accept project paths such as `fabric/media/azul.jpg` or HTTP(S) URLs. Content links and images are resolved from the project root; no media uploader is included.

`description` or `summary` supplies record metadata, falling back to `project.description`. A record's `image` can supply a social image. `publishing.siteUrl`, or the workflow's URL, enables canonical links and a sitemap. A local build can override that URL with `--base-url`.

## Styling and appearance

Use a small set of CSS variables for surfaces, text, borders and spacing. The shared stylesheet exposes `--background`, `--text`, `--muted`, `--line` and `--surface`. Override the values in your theme for a different palette, with readable foreground/background pairs in both modes.

Shared styles follow `prefers-color-scheme`. A manual Light/Dark/Automatic button is optional theme code; it is not supplied automatically by the CMS's website selector. If you add one, make Automatic follow the system, keep the choice local to that project, and give the control an accessible label. Preserve focus indicators, input labels, feedback and usable touch targets. Icons can shorten a button visually without removing its name for assistive technology.

## Weaves

Use [Loom](loom.md) to configure and save a Randomiser, Filtered list, Counter or Input, then choose **Copy embed**. The theme styles and places the component. The saved weave ID connects the page to its configuration, so changing its rules does not require replacing the embed.

For the root homepage, use `./` in Loom's path field. For a template in `fabric/themes/my-theme/`, use `../../../`. Paste the complete generated block outside `knott:content` or `{{content}}`. Its external `embed.js` loader lets script and stylesheet paths follow publication. Copying code does not edit a file or create a CMS commit.

Input can be a Form, Button, Number, Text area or Toggle. It writes validated browser drafts for review in Workbench on the same browser and project URL. It does not send visitors' submissions into the owner's repository. Standard read-only embeds read published data; a custom interactive page can share one draft-aware client between its Input and related counts. See [Input controls and related counts](api.md#input-controls-and-related-counts).

For a control tied to the current record, the page supplies context:

```html
<section class="knott-weave" data-knott-weave="played"
  data-knott-context='{"gameId":"azul"}'></section>
```

This section still needs the stylesheet and loader from the complete embed. Its saved configuration can use `values: {game_id: {context: gameId}}` to create a play, or `targetContext: gameId` to update a game. These names are examples: `game_id` is a schema field and `gameId` is a page-value name. The theme must supply the actual selected record ID; the publisher does not replace a literal `azul` or infer it from the route.

A custom controller can instead call `mountWeave()` or `mountWeaves()` with its shared client, writer, base path and context. Give each component one mounting owner: omit a second embed loader if the controller already mounts that section. Dispose and remount when its record context changes. See [Played button](weave-recipes.md#played-button) and the [Data API](api.md) for complete examples.

Load `fabric/weaves/style.css` before the theme stylesheet, then override its hooks:

| Hook | Use |
| --- | --- |
| `.knott-weave`, `.knott-weave-title` | Placement and heading |
| `.knott-weave-form` | Shared form layout |
| `.knott-weave-input-button`, `.knott-weave-input-number`, `.knott-weave-input-textarea`, `.knott-weave-input-toggle` | One compact Input kind |
| `.knott-weave-action`, `.knott-weave-value`, `.knott-weave-toggle` | Buttons, number display and toggle label |
| `.knott-weave-status` | Validation and save feedback |

Keep feedback visible when restyling. `fabric/examples/weaves/` demonstrates a published-data embed; `fabric/examples/boardgames/` demonstrates local draft logging. These examples are optional. Weave links honour page settings and Entry only; source-only clean links need a generated build before their destinations exist.

## Custom JavaScript

Use `client.get()` and `client.schema()` to read ordinary records and field definitions. A custom page can interpret them for its application while keeping String IDs and field names in a small settings object. Knott remains responsible for validation and drafts. Use its API or Input weaves for writes rather than creating a second storage format.

Keep a single shared client for related interactive components and dispose subscriptions when removing them. Preserve generated content as a fallback if your script enhances published pages. The shared `fabric/app.js` automatically skips generated pages marked `knott-built`; a custom controller must decide its own enhancement behaviour.

## Save, publish and update

| Change | How it reaches files and the website |
| --- | --- |
| Record, schema, weave or website setting | Save a browser draft, then Publish to GitHub or export the changed YAML for local files |
| Theme HTML, CSS, JavaScript or documentation | Edit files, review with Git, commit and deploy |
| Browser appearance preference | Apply locally; no content commit |
| Generated clean pages | Build from source and deploy the generated output |

Test the homepage, a collection and a record, including a project subfolder, Entry only data and an empty collection. Try keyboard focus, narrow screens and both colour modes. A local source preview can include drafts that are not yet in a build.

When distributing an update, keep stable public entry paths where possible. An optional loader can read release metadata and choose versioned assets; its own cached older copy must still find a working entry point. Knott does not automatically version arbitrary custom theme scripts. Theme authors should maintain their asset versions so site owners do not repeatedly edit homepage references.

A TAR overlay adds or replaces files but cannot remove old paths. A reorganisation needs explicit moves or a cleanup step that preserves edited copies. Preserve site-specific settings, authored homepage sections, collections and saved weave configurations. Keep a changelog and explain what changed, how to test it and how to revert the update. Review remote CMS commits before pushing; use the [update guide](updates.md) for the Git workflow.

## Theme contracts, Fabric composition and Regions

The supplied themes now offer optional appearance settings and named placements for saved Weaves. For the current configuration and authoring APIs, see [Theme contracts](theme-contracts.md), [Fabric composition](fabric-composition.md), [Regions and reference themes](regions.md), [Connected Weaves](connected-weaves.md) and [Weave presentation](weave-presentation.md). These guides extend the examples above; the three-file theme remains valid.
