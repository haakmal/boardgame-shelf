# Contributing to Knott

Knott is a deliberately small CMS built with ordinary HTML, CSS, JavaScript and YAML. Changes should keep the data format readable, the editing interface quiet and the browser workflow understandable.

## Run and check

Use Node 24 or later. There is no package-install step:

```sh
npm run dev
npm run check
```

Run these in separate terminals if the preview server is still running. `dev` serves the project at `http://localhost:8000/`; `check` runs the automated tests and builds a fixture project. It does not need GitHub credentials or publish anything. To run tests alone, use `npm test`.

Publishing checks use the page templates, collection data and saved weaves in `knott/tests/fixtures/project/`, together with the real application modules. Keep changes to your website in its normal source files; the tests do not use your homepage or public theme templates as fixtures.

For a real site build after putting content changes on disk:

```sh
node knott/publish.mjs --base-url http://localhost:8000/
npm run dev -- --dir dist
```

Stop the source server first if it uses the same port. See [Getting started](docs/getting-started.md) for the distinction between browser drafts, source files and generated output.

## Where changes belong

| Area | Responsibility |
| --- | --- |
| `knott/core/` | Data validation, YAML, drafts, routes, repository access and publishing state |
| `knott/workbench/` | Workbench and Loom controls, forms, menus and feedback |
| `knott/publish.mjs` | Optional Node publisher for real HTML pages |
| `fabric/weaves/` | Reusable weave configuration and rendering |
| `fabric/themes/`, `fabric/` | Website templates, styles and application-specific scripts |
| `data/` | Example records and schemas; a user's collection in their own project |
| `knott/tests/fixtures/` | Isolated test projects |
| `docs/` | Setup, usage, extension and update guidance |

Keep application-specific rules in the site layer. A board-game picker can combine Games and Play history without making the core CMS understand games. A theme can have its own colour, layout and identity without changing Workbench.

## Before proposing a change

- Explain the user problem, the resulting behaviour and any compatibility effect.
- Preserve stable IDs, YAML paths, browser storage keys and public imports unless the change includes a deliberate migration.
- Keep entered values and drafts intact when validation, storage or network operations fail.
- Add a focused regression test when fixing behaviour. Use existing fixtures rather than relying on a contributor's collection or token.
- Keep the existing flat Workbench design: clear borders, consistent spacing, deliberate icons and concise labels. Put contextual explanations in help controls.
- Update the relevant guide and `CHANGELOG.md`. Retain bundled licences and attribution when changing dependencies or icons.

Run `npm run check` before submitting. For UI changes, also inspect the actual browser layout, keyboard focus, narrow screens and both colour modes. DOM tests cannot establish those visual results. GitHub integration tests use simulated responses; describe any live test separately and never include its token or personal drafts.

Workbench's release query must stay consistent across its entry script, lazy Loom import, website Appearance module, theme helpers, Input runtime/helper imports and Loom/weave stylesheet links. Updating only the parent URL does not change its relative child import URLs. The asset-loading tests check the complete path against old cached unversioned responses. Workbench imports one versioned `knott/core/knott.js` client and passes it to its child views; the Git adapter must import that same core URL. Do not load a second client under a different URL. Public API paths remain available, and project roots and storage keys must stay stable when updating asset URLs.

## Working from a fork

`origin` should be your fork. To keep an upstream reference, add it once:

```sh
git remote add upstream https://github.com/haakmal/knott.git
git remote -v
```

Before bringing in an upstream update, save browser work, commit local source edits and return to your publishing branch. Pull any commits made through Workbench, then use a separate branch to inspect the merge:

```sh
git pull --ff-only
git fetch upstream
git switch -c update-knott
git merge upstream/main
npm run check
git status --short
```

Use the upstream's actual default branch if it differs from `main`, and another branch name if `update-knott` already exists. Inspect conflicts and the resulting changes, especially your `data/`, `knott.yaml` and site files. Resolve them deliberately before merging the update into your publishing branch. Do not force-push over content commits or extract a full starter over a customised site. Release update archives are another supported route; follow [Updates](docs/updates.md).

The issue link in Workbench is configured in `knott/project.js`. A fork may keep the Knott support destination or point to its own tracker. The connected content repository is a separate setting.

## Licence and reports

Knott's original code and documentation use the [MIT licence](LICENSE). Preserve the notices listed in [Third-party notices](THIRD_PARTY_NOTICES.md).

For a bug report, include the version, browser, steps to reproduce, expected result and actual result. Use a small example where possible. Do not attach access tokens or private collection exports. For a suspected security problem, use a repository's private reporting option when available rather than publishing credentials or an exploit against somebody else's site.
