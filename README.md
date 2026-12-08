<img src="knott/brand/wordmark.svg" width="180" height="100" alt="Description">

A small Git-based CMS for data-driven websites.

**Release candidate 04.3 · 0.6.0-rc.5**

---

\
Knott emerged from an attempt at making a board game cataloging website. It turned into something modular and more freeing which I decided would be best shared with the world.

In this Git-based CMS you can edit YAML records and fields in the browser, use compilings of data in ordinary HTML, CSS and JavaScript, or publish as static pages with clean URLs. Knott's _Workbench_ provides a clean way to edit data and what I call the _Loom_ for configuring reusable components called _Weaves_.

No framework, database or package installation is required.Simply fork and follow the instructions in the `docs/`.

## Ideology

Knott follows a simple ideology of being data-first. All data is considered a _string_, and collections of strings make up a _knot_. These knot's form the _fabric_ of what makes the website on the other end. Knott's workbench lets you put together you strings and knotts, and the dedicated _Loom_ in the workbench lets you bring together your strings and knots into _weaves_, collections of data that make sense or have purpose, all compiled into your web pages.

This ideology is what drives the data-first approach and is what you see throughout the code. It's is all thematic through, so feel free to make it your own.

## Try it locally

Download the full release into an empty folder, or clone your repository. With **Node 24 or later**, run from that folder:

```sh
npm run dev
```

Open the [Workbench](http://localhost:8000/knott/) and choose a record to edit. Don't forget to **Save** as it keeps a draft in your browser. No account or repository connection is needed to try it.

For a hosted copy, follow [Getting started](docs/getting-started.md) to fork the repository, enable GitHub Pages and connect your Workbench. The project menu's **Getting started** guide can be reopened whenever you need it.

## The basic workflow

1. In **Workbench**, choose a **String** (collection). Edit its **Knots** (records), **Fields** or **Presentation**.
2. **Save** a browser draft. **Publish** reviews selected YAML changes, commits them to GitHub and starts the static-site build.
3. In **Loom**, choose a Randomiser, Filtered list, Counter or Input. Configure it, try the preview and save it.
4. Place its copied embed in your source HTML once. Later changes to that saved weave use the same Save and Publish workflow.

Input can be a form, button, number entry, text area or toggle. These controls add records, edit fields or adjust numbers in the current browser's drafts. They do not send visitors' submissions to the site owner. The preview checks input without saving it. See [Input controls](docs/loom.md#input-forms).

## Project structure

| Path         | Purpose                                                  |
| ------------ | -------------------------------------------------------- |
| `knott/`     | CMS, data API, bundled dependencies, tests and publisher |
| `data/`      | Your records and field definitions                       |
| `fabric/`    | Website themes, styles, scripts, media and weaves        |
| `docs/`      | Guides and reference                                     |
| `knott.yaml` | Project settings and collection paths                    |
| `index.html` | Website homepage                                         |

Themes are ordinary editable files. Generated `dist/` is build output and is ignored by Git. A fork can change any part of the project; keeping site-specific work in `data/` and `fabric/` makes CMS updates easier to review.

## Guides

[Getting started](docs/getting-started.md) · [Workbench](docs/workbench.md) · [Loom](docs/loom.md) · [Weave recipes](docs/weave-recipes.md) · [Publishing](docs/publishing.md) · [Themes](docs/fabric.md) · [Data API](docs/api.md) · [Updates](docs/updates.md)

The [docs index](docs/README.md) explains the terms. [Decisions](docs/decisions.md) describes the deliberately limited scope. Changes are recorded in [CHANGELOG.md](CHANGELOG.md).

## Before using your own content

Browser drafts do not change files on disk. Publish and pull, or export drafts, before a local build. Deployed YAML and schemas are public website files, including entry-only records and collections without pages. Repository credentials stay separately in browser storage and are not included in project files or draft exports.

Use a different port for each local checkout, such as `npm run dev -- --port 8123` for a fork. Reusing the same URL also reuses its browser drafts and repository connection; check the destination before publishing. [Getting started](docs/getting-started.md#fork-and-publish-a-copy) explains which changes are included when you fork.

YAML form saves preserve values but normalise formatting and discard comments. HTML and CSS edits use your editor and Git; they are not pending YAML drafts in Workbench.

## Development

```sh
npm run check
```

This runs the tests and builds a fixture project. See [Contributing](CONTRIBUTING.md) for the source map and checks, and [Verification](docs/verification.md) for what has been tested. This is a release candidate; real-browser and fork/deployment acceptance checks remain part of release validation.

## Licence

Knott is available under the [MIT licence](LICENSE), copyright © 2026 Dr Haider Ali Akmal. Bundled components retain their own licences; see [Third-party notices](THIRD_PARTY_NOTICES.md).
