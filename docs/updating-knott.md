# Updating Knott

A site keeps its own copy of Knott. Updating the main Knott repository does not change other repositories automatically. Apply a named update to each project, check it, then commit it there. This works for a GitHub fork and for a site created by extracting Knott into a new repository.

## The current update

Knott 1.1.0 upgrades directly from 1.0.0 without a data migration. Install using Settings → Updates or the checked public TAR. Development checkpoint installers are not public catalogue entries. For installations still on 04.x, see [stable releases](stable-releases.md) for the one-time browser bridge and the separate stable catalogue. For older releases see [historical updates](updates.md).

## Apply the checked package

Use Node 24 or later. Save forms and export unfinished drafts when needed. From a clean project repository, extract the matching release archive outside the repository. Preview with `node /path/to/update.mjs --root "$PWD"`, then add `--apply` only after the review passes. Run `npm run check`, inspect the manifest paths and commit the intended changes. Do not force a mismatch.

The browser updater under Settings → Updates supports reviewed, cumulative, migration-free packages. It requires an appropriate repository connection and no approved publication queue. Reopen the site after deployment. The legacy bridge requires a second update check.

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

The intended distribution method is a named GitHub release with its update archive, file manifest and change notes. [GitHub releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository) can carry those assets. The Settings → Updates screen implements these review rules for checked browser packages.

[Syncing a GitHub fork](https://docs.github.com/en/pull-requests/how-tos/work-with-forks/syncing-a-fork) merges upstream repository history. That remains an option for maintainers of a source fork, but a copied starter may have separate history and repository-wide merges can include demo pages and documentation. The checked package does not depend on shared Git history.

## Data migrations

A code version and a data-format version are different things. Adding an optional feature should normally keep older YAML readable through defaults. Editing your own fields is ordinary CMS editing; it is not a Knott release migration, and Knott should not guess what a custom field means.

Your own schema changes can still affect a theme or weave that uses those field keys. Saving a schema validates the records; it does not automatically rename bindings or convert existing values. Review those application changes together.

There is currently no general project-format version marker or migration screen. The core has a specific recovery path for browser drafts from the older 03B.1 folder change; that does not constitute a general data-migration system. This maintenance installer accepts only `dataMigration: null` and refuses packages declaring a data migration. It never modifies content as a side effect of updating code.

Before shipping a release that genuinely changes a saved format, that release must provide the following workflow. These are requirements for a future migration, not a general migration command in 1.0.

1. **Declare compatibility.** State the supported old format, target format, affected files and any theme/API changes. Introduce explicit format metadata when needed. Do not confuse it with the site's own package version or schema field names. The installed code must refuse incompatible writes rather than silently reinterpret an unknown format.
2. **Preserve the starting point.** Save and reconcile browser drafts, export any remaining drafts, and retain a copy or commit of the actual project. A disk or Git backup does not include unfinished browser work. Avoid editing or publishing from another open tab while the migration is being applied.
3. **Preview the conversion.** Use a release-provided command to transform a temporary copy and show the exact file changes. Follow paths in the project's configuration; do not assume one YAML file or default Games fields. Preserve IDs, relationships, slugs, custom keys and saved weave bindings unless an explicitly reviewed change requires otherwise. Ambiguous or lossy conversions stop for a decision.
4. **Validate before replacing.** Run core checks and build the actual migrated project with its themes and saved weaves. Check records, references and routes against its own schemas. Re-running the migration must not duplicate records or apply increments twice. A changed source file invalidates the preview and requires a fresh review.
5. **Apply and commit together.** Keep compatible code and its converted files in the same reviewed update commit, then deploy that revision. Retain the backup until the site has been checked. Browser drafts from the old format must be explicitly reconciled or converted before they can be published.
6. **Document reversal.** Explain whether the migration is reversible and which backup restores it. Reverting code alone is insufficient if it cannot read the new data. Consider later content edits before restoring an older snapshot; a rollback must not silently erase them.

For an incompatible format, a checked local command is the first implementation. A future Workbench update view can present **Compatibility → Changes → Apply**, with the same migration logic and validations. Neither opening the website nor a visitor using a weave should trigger a project migration.

File checks cannot guarantee that arbitrary custom JavaScript still works with a new API. Release notes and a build of the real site remain necessary when a release changes the APIs or templates your theme uses. Review theme opt-in contracts for the new Page and navigation functionality.
