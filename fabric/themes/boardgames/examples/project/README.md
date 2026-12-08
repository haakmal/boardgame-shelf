# Boardgame Shelf

A small website for browsing a board-game collection, choosing what to play and keeping track of the games that make it to the table.

Boardgame Shelf is built on [Knott](https://github.com/haakmal/knott), a lightweight Git-based CMS. The shelf is an application of Knott’s collections and reusable components: the catalogue, picker and play controls work with the same editable YAML data.

## What it does

- Browse a **shelf of covers** or a compact **table of names and stats**.
- Search and filter by player count, game type and neglected status.
- Pick a random game from the current selection and the picker’s saved rules.
- Record a play and see the play counts update.
- Open a game’s own page for notes and further details.
- Choose Automatic, Light or Dark appearance.

Covers use image URLs. A missing or unavailable cover falls back to the game’s name.

A game is **neglected** when it does not appear in the latest five recorded plays. This measures turns at the table rather than elapsed days; repeat plays count as separate events. The window is configurable. Play history supplies both the count and recency, so there is no second total to maintain.

## Use the shelf

Search or open Filters to narrow the collection, then use **Pick a game**. The **+** beside a game selects it for logging; **Played** records the play. Selecting a game by itself does not save anything.

Open **Workbench** to add games, edit notes or change the collection’s fields. In **Loom**, configure the picker and Played control as reusable weaves. The [theme walkthrough](fabric/themes/boardgames/docs/WALKTHROUGH.md) covers that setup, including covers, field mappings and optional extra components.

## Run your own copy

With Node 24 or newer, run from the repository root:

```sh
npm run dev
```

Open [the shelf](http://localhost:8000/) or [Workbench](http://localhost:8000/knott/). There is no package-install step. An existing static web server also works; keep the project folder in the URL, such as `http://localhost/boardgames/`.

If starting with a fresh Knott copy rather than this configured application, follow the [theme installation guide](fabric/themes/boardgames/README.md#first-installation) first.

When making your own fork, keep your repository as `origin`, review its starting collection and check the repository and branch selected in Workbench before publishing. A separate project path or port keeps local browser drafts separate from another copy.

## How changes are saved

**Save** in Workbench or Loom keeps a draft in the current browser for this project. Played uses that same draft mechanism, so local play counts can update immediately.

To update local files, use **Repository → Export drafts**, inspect the export and apply the changed YAML. To update the hosted copy for other browsers, review and **Publish** through Workbench. A visitor’s play action stays in that visitor’s browser; it does not submit a play to the owner’s repository.

Theme and documentation edits use your editor and Git. They are not part of the CMS’s YAML draft review. See [Publishing](docs/publishing.md) for repository setup and deployment.

## Make it yours

| Change | Location |
| --- | --- |
| Games, notes and play history | Workbench; files under `data/` |
| Title, field mappings and connected weave IDs | `fabric/themes/boardgames/settings.js` |
| Typography, spacing and colour | `fabric/themes/boardgames/style.css` |
| Homepage layout and extra weave placements | Root `index.html` |
| Collection and game-page templates | `fabric/themes/boardgames/index.html` and `knot.html` |
| Theme behaviour | `fabric/themes/boardgames/assets/` |

The [Knott theming guide](docs/fabric.md) explains how templates, data and weaves fit together. The [theme README](fabric/themes/boardgames/README.md) explains the folder structure and updates.

## Development

```sh
npm run check
```

This runs automated checks and builds an isolated example without replacing your collection or existing `dist/`. Browser layout and the experience of using the shelf still need a visual check. See [Contributing](CONTRIBUTING.md) and the [changelog](CHANGELOG.md).

## Built with Knott

[Knott](https://github.com/haakmal/knott) provides the CMS, Workbench, Loom, YAML data layer and static publisher. This repository contains the board-game application and its theme. For the underlying CMS, its source and contributions, visit the [Knott repository](https://github.com/haakmal/knott).

## Licence

The code and documentation use the [MIT licence](LICENSE), copyright © 2026 Dr Haider Ali Akmal. Keep the bundled attributions in [Third-party notices](THIRD_PARTY_NOTICES.md). Referenced board-game artwork belongs to its respective rights holders.
