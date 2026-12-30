# Knott handbook

Knott is a self-contained authoring system for structured information, composable websites and personal applications. This handbook follows its repository-backed workflow. It separates structured content from reusable interactions and authored presentation. This handbook follows one project from start to finish: a collection of boardgames, a picker for choosing what to play, and a history of recorded sessions. The same architecture works for portfolios, directories, archives and journals.

## The working model

| Term | Responsibility | Boardgame example |
| --- | --- | --- |
| String | A named collection of records | Games, Play history |
| Knot | One record, with a stable ID | Azul, one play session |
| Field | A typed value defined in the String schema | Title, player count, date |
| Workbench | Edit content and its structure | Add Azul, define categories |
| Loom | Configure Weaves and Chains | Pick a game, count games, record a play |
| Chain | Connected stages with typed values | Player count → Filter → Draw → Select → Record |
| Settings | Configure authoring and the website | Choose appearance and connections |
| Thread | Reusable collection definition or temporary shared view of one String | Two-player games, or games matching today's filters |
| Page | Independent published destination using content and/or interactions | Play history, statistics |
| Fabric | Author Pages, navigation and reusable Threads; present the public website | Shelf, history and a site menu |
| Theme | Reusable visual and structural system | Index, Editorial, Table, Boardgame Shelf |

A Weave acts on data. A Thread lets several Weaves and website components share the same matching records. Neither is another collection. Fabric decides how information is presented. See the [terminology](../terminology.md) and [design charter](../principles.md) for the established contract.

## Start a project

Clone your own Git repository or extract a full release into an empty directory. For local development use Node 24 or newer; the supplied `.nvmrc` selects Node 24. No package installation is needed.

```sh
nvm install
nvm use
npm run dev
```

Open `http://localhost:8000/knott/` to edit and `http://localhost:8000/` for the site. The starter includes Games and Play history. Select Games and open Azul (or another sample record). Change its notes and Save draft. The unfinished edit is now a local Knot draft; the YAML file on disk has not changed.

Use a distinct port for each checkout (`npm run dev -- --port 8123` for a second project). Browser storage is scoped to the project URL; reusing one URL can expose the earlier checkout's drafts and saved connection. Do not open the HTML through `file://`.

## Find your way around

Workbench manages Strings and their Knots and Fields. Loom authors Weaves and Chains. Fabric authors Pages, Navigation and saved Threads. Settings, accessible from the site menu, is a dedicated workspace for local preferences, website configuration, repository access, drafts and updates. Switching preserves unfinished forms. See [Settings and workspaces](../settings.md).

For example, add a game in Workbench, switch to Loom and preview the existing Game picker, then return to the still-open game editor. Nothing is recorded merely by previewing the picker.

## From draft to website

Save draft keeps unfinished Knot edits locally. Mark ready validates and stages the change. Publish reviews selected files, commits them to GitHub and starts deployment. Alternatively, export drafts, inspect and apply their YAML to disk, then commit through Git. The site can be hosted directly as a static project or built into `dist/` with clean record URLs. A build reads files on disk, not browser drafts.

The normal sequence is content → interaction → presentation → publication. The next chapters follow that sequence. The left navigation holds chapters and detailed references; the right outline jumps within the current page. On a narrow screen, open Contents or On this page above the reading area.

## Storage and deployment

Repository-backed projects require no application server, database, framework or visual page builder. YAML is authoritative for those projects, Git preserves history, and compiled data and build output are disposable. Ordinary published site data, including records without pages, is public. Workbench's optional login is a convenience gate, not security for site content. GitHub separately authorizes writes.

The handbook examples use starter field keys. Optional cover and duration Fields are introduced in the following chapter; they are not assumed to exist in every project. Boardgame Shelf is an optional companion theme, not a dependency of Knott.

**Reference:** [Detailed installation and forking](../getting-started.md), [project structure and API](../api.md), [architecture decisions](../decisions.md).

## Authoring level

In Settings → Experience, select Basic for ordinary content, Pages and common Weaves, or Advanced for all authoring tools. Each column lists its included tools with checkmarks. Existing advanced objects and published functionality remain active; switching does not stage a file. See [Settings](../settings.md) and the [UI contract](../authoring-ui.md).

## Standalone device applications

A standalone Fabric application can use the device project entry point to save immediately in IndexedDB, back up and restore records, prepare an offline shell, and optionally synchronise with a self-hosted SQLite service. This is a separate deployment path, not a switch for the repository authoring workspace. See [Persistence architecture and application setup](../persistence.md).
