# Updating Knott

A site keeps its own copy of Knott. Updating the main Knott repository does not change other repositories automatically. Apply a named update to each project, check it, then commit it there. This works for a GitHub fork and for a site created by extracting Knott into a new repository.

## The current update

**04.3.1** is a Workbench maintenance patch for **04.3 / 0.6.0-rc.5**, including Boardgame Shelf copies with the same Workbench files. It keeps table values on one line and lets overflowing values scroll within their column. Record names and headings use ellipsis; opening a record still shows its full values.

**Data migration: none.** No YAML, record IDs, field keys, saved weaves, credentials or browser drafts change. The shared core asset version remains `0.6.0-rc.5`; changed Workbench assets carry an additional `patch=04.3.1` query. The installed patch is recorded in [Knott 04.3.1 changes](../knott/updates/04.3.1.md), separately from your application's package version and changelog.

This package includes a local preview/apply command. Workbench does not yet download or install Knott updates, and its Publish action continues to publish content drafts.

## Apply the checked package

Use Node 24 or newer. Save any open forms. Keep browser drafts in place; export pending work from **Repository → Export drafts** if you need a separate copy. Do not clear browser storage to refresh code.

Start from your site's repository root. Review your working tree and preserve any unfinished code changes before installing. The updater checks every file it would replace, including committed customisations; it does not require unrelated content edits to be discarded.

Extract this archive into Downloads or another staging folder, **not over your project**:

```bash
tar -xf ~/Downloads/knott-04.3.1-compact-tables-update.tar -C ~/Downloads
```

Preview the update from your project root:

```bash
git status --short
node ~/Downloads/knott-04.3.1-compact-tables/update.mjs --root "$PWD"
```

The command reports files to add, replace or skip. It reads the package's manifest and checks the old and new file hashes. If a target file has been customised, the package is damaged, or a path is unsafe, it stops before changing project files. There is no force-overwrite option. Review the reported file against the supplied replacement rather than changing its expected hash to bypass the check.

Apply the same reviewed package:

```bash
node ~/Downloads/knott-04.3.1-compact-tables/update.mjs --root "$PWD" --apply
npm run check
git diff --stat
git diff
git status --short
```

`--root` is explicit, so running the command from another working directory does not select that directory by accident. A repeated apply skips files that already match the update. Every preflight check completes before the first replacement. An ordinary write error triggers an attempt to restore files already changed; a process crash or power loss is not a multi-file transaction. Keep the code-update commit separate so recovery remains clear.

The package has 11 explicit targets: Workbench files, their tests, the guide reader, this guide and the patch changelog. It leaves every unlisted file alone, including your root README, CONTRIBUTING, CHANGELOG, package metadata, project configuration, data, theme, saved weaves and Boardgames publisher fix. The installer runs locally and needs no GitHub token.

Open your existing Workbench address with `?v=04.3.1` once to request the updated HTML. For example, a project served at `/boardgames/` uses `/boardgames/knott/?v=04.3.1`. Open Documentation with `?guide=updating-knott&v=04.3.1` if its old menu remains cached. These page queries do not change draft-storage keys.

Check a long field value in Table view, open its record, switch to List, then try a narrow window. The whole table remains horizontally scrollable; it does not become a list on mobile. Native cell scrollbars follow the browser and operating system and can add a small amount of row height.

After reviewing the patch, stage only its files:

```bash
git add knott/index.html knott/workbench/records.js \
  knott/workbench/workbench.js knott/workbench/styles/workbench.css \
  knott/tests/workbench.test.js knott/tests/asset-loading.test.js \
  knott/tests/docs.test.js docs/index.html docs/guide.js \
  docs/updating-knott.md knott/updates/04.3.1.md
git diff --cached --stat
git commit -m "Apply Knott 04.3.1 compact tables update"
```

Push that commit when ready. Incorporate any newer content commits from the remote first. Installing code locally does not update a hosted site. `npm run check` tests isolated sample data; it does not rebuild your website. If you serve generated `dist/`, publish the site again using its actual base URL, following [Publishing](publishing.md).

To undo this patch, revert its commit. The original wrapping behavior returns; your data needs no reverse conversion.

## What a Knott update owns

Updates should name individual files, not replace entire directories. The current layout has system files outside `knott/` and application additions inside it.

| Area | Treatment |
| --- | --- |
| Workbench, core and shipped weave runtime | Update only the release's listed files after baseline checks. |
| `knott.yaml`, data and schemas | Site-owned; change only through an explicitly documented migration if a future format requires one. |
| Saved weave YAML, themes, media, homepage and theme settings | Site-owned; preserve. |
| Root README, contribution guide, application changelog and package metadata | Site-owned; preserve. |
| Custom code, `knott/project.js`, extra tests and migrations | Preserve; any overlap with an upstream change needs review. |

A package hash detects an unexpected file or a damaged payload. It does not authenticate the publisher: obtain packages from the intended Knott release source. The main project is [haakmal/knott](https://github.com/haakmal/knott). This patch is supplied as an archive; the installer does not fetch a remote branch or discover releases.

The intended distribution method is a named GitHub release with its update archive, file manifest and change notes. [GitHub releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository) can carry those assets. An eventual **Update Knott** screen can use the same review rules. That screen has not been implemented.

[Syncing a GitHub fork](https://docs.github.com/en/pull-requests/how-tos/work-with-forks/syncing-a-fork) merges upstream repository history. That remains an option for maintainers of a source fork, but a copied starter may have separate history and repository-wide merges can include demo pages and documentation. The checked package does not depend on shared Git history.

## Data migrations

A code version and a data-format version are different things. Adding an optional feature should normally keep older YAML readable through defaults. Editing your own fields is ordinary CMS editing; it is not a Knott release migration, and Knott should not guess what a custom field means.

Your own schema changes can still affect a theme or weave that uses those field keys. Saving a schema validates the records; it does not automatically rename bindings or convert existing values. Review those application changes together.

There is currently no general project-format version marker or migration screen. The core has a specific recovery path for browser drafts from the older 03B.1 folder change; that does not constitute a general data-migration system. This maintenance installer accepts only `dataMigration: null` and refuses packages declaring a data migration. It never modifies content as a side effect of updating code.

Before shipping a release that genuinely changes a saved format, that release must provide the following workflow. These are requirements for a future migration, not commands or controls available in 04.3.1.

1. **Declare compatibility.** State the supported old format, target format, affected files and any theme/API changes. Introduce explicit format metadata when needed. Do not confuse it with the site's own package version or schema field names. The installed code must refuse incompatible writes rather than silently reinterpret an unknown format.
2. **Preserve the starting point.** Save and reconcile browser drafts, export any remaining drafts, and retain a copy or commit of the actual project. A disk or Git backup does not include unfinished browser work. Avoid editing or publishing from another open tab while the migration is being applied.
3. **Preview the conversion.** Use a release-provided command to transform a temporary copy and show the exact file changes. Follow paths in the project's configuration; do not assume one YAML file or default Games fields. Preserve IDs, relationships, slugs, custom keys and saved weave bindings unless an explicitly reviewed change requires otherwise. Ambiguous or lossy conversions stop for a decision.
4. **Validate before replacing.** Run core checks and build the actual migrated project with its themes and saved weaves. Check records, references and routes against its own schemas. Re-running the migration must not duplicate records or apply increments twice. A changed source file invalidates the preview and requires a fresh review.
5. **Apply and commit together.** Keep compatible code and its converted files in the same reviewed update commit, then deploy that revision. Retain the backup until the site has been checked. Browser drafts from the old format must be explicitly reconciled or converted before they can be published.
6. **Document reversal.** Explain whether the migration is reversible and which backup restores it. Reverting code alone is insufficient if it cannot read the new data. Consider later content edits before restoring an older snapshot; a rollback must not silently erase them.

For an incompatible format, a checked local command is the first implementation. A future Workbench update view can present **Compatibility → Changes → Apply**, with the same migration logic and validations. Neither opening the website nor a visitor using a weave should trigger a project migration.

File checks cannot guarantee that arbitrary custom JavaScript still works with a new API. Release notes and a build of the real site remain necessary when a release changes the APIs or templates your theme uses. This patch changes neither.
