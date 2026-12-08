# Contributing to Boardgame Shelf

Boardgame Shelf is a small application built with [Knott](https://github.com/haakmal/knott). Contributions should make it easier to find a game, understand the collection or record a play while keeping the interface simple.

## Scope

This repository owns the board-game theme, its setup instructions and examples. Keep game-specific rules in the theme. Knott supplies the generic editing, data, weave and publishing behaviour.

For a theme problem, use this repository’s Issues tab. For a change that belongs in the reusable CMS, start with the [Knott repository](https://github.com/haakmal/knott). Workbench’s support-link destination is separately configurable in `knott/project.js`; changing repository documentation does not change that setting.

## Work locally

Use Node 24 or newer. No package installation is required:

```sh
npm run dev
```

Open `http://localhost:8000/`. An existing static server is equally suitable. Run checks in a separate terminal:

```sh
npm run check
```

For focused theme work:

```sh
node --test knott/tests/boardgames-*.test.js
```

The checks use test-owned records and publish a temporary fixture. They do not validate your personal collection, overwrite it or rebuild your existing `dist/`.

To inspect a real build after putting content changes on disk, use a spare port:

```sh
npm run publish:site -- --base-url http://localhost:8123/
npm run dev -- --dir dist --port 8123
```

## Source map

| Location | Responsibility |
| --- | --- |
| `fabric/themes/boardgames/style.css` | Typography, layout, colour and responsive behaviour |
| `fabric/themes/boardgames/index.html`, `knot.html` | Collection and individual-game templates |
| `fabric/themes/boardgames/assets/` | Theme controller, data interpretation and interface helpers |
| `fabric/themes/boardgames/settings.js` | Site-specific Strings, field mappings and saved weave IDs |
| Root `index.html` | The authored homepage and extra weave placements |
| `fabric/themes/boardgames/examples/` | Homepage, weave and repository-document starters |
| `fabric/themes/boardgames/docs/` | Theme setup and release history |
| `knott/tests/boardgames-*.test.js` | Theme and integration checks |
| `data/` | This site’s collection and play history; keep personal edits separate from code contributions |
| `docs/` | Shared Knott guides |

## Design and behaviour

Keep the collection prominent, the controls compact and the language direct. The theme uses flat neutral surfaces, clear borders and a restrained accent so that the game covers provide the colour. Maintain light and dark modes, visible keyboard focus, accessible button names and a horizontally scrollable table on small screens.

Use Knott’s APIs and saved weaves for data interactions. Field keys and String names are configurable; do not introduce a dependency on a particular game, fixed game ID or private collection. A Played action creates a history record through the connected Input. Choosing a result or changing appearance must not write content.

Preserve project-relative URLs, stable IDs, browser draft keys and the root `boot.js`, `app.js` and stylesheet entry paths. Update release metadata and the theme’s versioned internal imports together when preparing a release. Existing homepage HTML should not need a version edit for ordinary updates.

## Before a pull request

- Explain the problem, the change and the resulting behaviour.
- Use small test-owned records for behavioural checks; keep personal YAML and credentials out of examples.
- Run the automated checks and describe what you inspected in a browser.
- Check shelf and table views, narrow widths, both colour modes, keyboard interaction and one Played action when relevant.
- Update the theme changelog and affected guide. When changing the application’s public README or contribution instructions, keep the starter copies in `examples/project/` consistent.

Keep HTML edits outside the publisher’s generated content slots when they must survive a build. Do not commit `dist/` as source. Review CMS-created commits before pushing local work; resolve differences without force-pushing over saved content.

## Report a problem

Include the theme version from `fabric/themes/boardgames/release.json`, browser, relevant project URL shape, steps, expected behaviour and actual behaviour. A small example or screenshot is useful. Do not include an access token or a private collection export.

For upstream Knott updates, review the source changes on a separate branch and retain the application’s homepage, settings, data and repository documents. Follow [Updates](docs/updates.md); a full Knott starter is for an empty folder.

## Attribution

Retain [LICENSE](LICENSE) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), and credit [Knott](https://github.com/haakmal/knott) as the underlying CMS. Keep rights and attribution for any artwork or other assets you add.
