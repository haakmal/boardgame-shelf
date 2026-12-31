# Releases and compatibility

Knott 1.0.0 establishes the stable product release series after 04.20.11. The historical 04.x numbers are development-generation identifiers, not semantic major versions. Existing Git history, content formats, saved Weaves, Chains, themes and stable IDs are retained.

## Version policy

Stable core releases use major.minor.patch: patches for compatible fixes, minor releases for compatible additions, major releases for intentionally breaking public contracts. The updater accepts canonical numeric stable releases (not prerelease or build-metadata versions); release candidates, if ever needed, require a separate distribution path. Historical leading-zero versions are compared in their own earlier generation. The only cross-generation browser update edge is 04.20.12 → 1.0.0.

`knott/version.json` is authoritative for the installed product release. The historical `baseCore` and old asset query strings remain compatibility identifiers, not an alternative product version. Theme releases are independent. A site's package metadata and README belong to that site.

## Existing installations

Knott 1.4.1 upgrades to 1.5.0 in one checked terminal overlay, `knott-1.5.0-responsive-applications-update.tar`. No alpha/RC installations or data migrations are needed. Settings > Updates discovers the release but deliberately directs you to the local installer: the older browser allowlist cannot install all required application files. The catalogue entry has no browser checksum. See [Knott 1.5.0](../knott/updates/1.5.0.md) for installation and application setup. Existing deployed apps and project-owned root metadata, records, themes and Git connections remain independent. Do not use a fresh starter over an existing app.

Knott 1.1.0 upgrades directly to 1.2.0 through Settings → Updates or the checked public TAR. No intermediate alpha releases or data migration are required. The stable catalogue retains its earlier entries. Aggregate Weaves are optional; existing saved Weaves and themes remain compatible. Before rolling back after authoring new Aggregates, preserve and disconnect configurations unsupported by the older runtime.

Knott 1.0.0 upgrades directly to 1.1.0 through Settings → Updates or the checked 1.1.0 TAR. No intermediate alpha releases or data migration are required. The stable catalogue retains the 1.0.0 entry and adds the 1.1.0 edge. Existing themes retain their menus until they opt into managed navigation; authored Pages are optional.

From 04.20.11, use the checked direct 1.0.0 update archive. Existing browser-updated installations can reach the final legacy compatibility bridge (04.20.12) through Settings → Updates. After the bridge commit is deployed, refresh and check again: the new catalogue offers 1.0.0. The bridge is an installer identifier, not a new feature release. Older installations can follow their reviewed cumulative path to the bridge; if a gap or review limit prevents this, use the corresponding historical installers.

The legacy catalogue remains readable by old clients and is frozen after the bridge entry. The stable catalogue is separate (`knott/releases/catalogue-v1.json`). Both use checksum-verified browser packages in `knott/releases/packages/`. Do not insert 1.x entries into the legacy catalogue. The stable catalogue starts at the explicit bridge edge. Keep both public paths available.

Save or export unfinished drafts; resolve approved publication changes before a browser update. Check your repository and branch. A checked update refuses unexpected file hashes or a stale branch head. Resolve customisations rather than forcing replacement. Code updates never migrate project data by implication.

## Maintain a project

Run `npm run check` with Node 24 or later, review the code diff, and build the actual project. Preserve project-owned files. Roll back a code-only update using `git revert` on its commit; do not erase subsequent content commits. A full page reload does not retain unfinished unsaved Loom sessions.

See [Updating Knott](updating-knott.md) and [Publishing](publishing.md). The stable release does not imply exhaustive browser or accessibility certification.
