# Knott maintenance changelog

## 04.3.1 — Compact tables and checked updates

9 December 2026. Applies to 04.3 / core asset version 0.6.0-rc.5 when the listed original files match. The same patch supports the current Boardgame Shelf installation. This is a Workbench maintenance increment, not a data-format release.

### Changed

- Table headings and record/field names remain on one line with ellipsis. Complete names remain available in their titles and Inspect/Edit actions.
- Other table values scroll horizontally inside their existing column width. URLs, multiline notes and category lists retain their complete text; nothing is shortened in YAML.
- Only overflowing values enter the keyboard tab order, with a clear focus outline and a descriptive label. Their width is rechecked when the table resizes. Previous observers are disconnected when the view changes.
- Interacting with an overflowing value does not open its record accidentally. Short values and the primary Inspect/Edit buttons retain their opening action.
- The selected Table view remains a real horizontally scrollable table on small screens. List view and the detail editor retain their existing layout.
- Changed Workbench assets use a patch query, preserving one shared core client and the existing draft-storage location.
- Documentation now includes **Updating Knott**, covering independent repositories, file ownership, the current installer and requirements for future data migrations.
- Cache regression checks use the Knott asset version independently of a site's own package version.

### Update delivery

This release uses a staged TAR with a manifest and dependency-free Node preview/apply command. It validates all listed original and replacement hashes before changing files, skips already-installed files and stops on local conflicts. Unlisted files are preserved. It does not download releases or make Git commits.

The update records its notes here so an application's own root changelog stays intact. See [Updating Knott](../../docs/updating-knott.md) for installation, verification and Git steps.

### Data and compatibility

**No data migration is required.** This package declares `dataMigration: null`; its installer refuses migration-bearing packages. Schemas, records, field keys, page routes, saved weave settings, drafts and API behavior do not change. Boardgames theme files and its publisher enhancement are not update targets.

The core package/asset version remains 0.6.0-rc.5, with `patch=04.3.1` on changed Workbench assets. Site package metadata and root release metadata are preserved; this file identifies the installed maintenance increment. There is no Workbench update or migration screen in this increment.

### Verification limits

Regression tests check the full values, click behavior, overflow focusability, resize handling, observer cleanup and asset URLs. They use a DOM harness and do not establish rendered row heights or native touch/scrollbar behavior in a browser. Native scrollbar sizing is platform-dependent.

For this code-only patch, revert its update commit to roll back. No content conversion or browser-storage reset is needed.
