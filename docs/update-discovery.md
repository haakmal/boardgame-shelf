# Discovering Knott updates

Settings → Updates checks the public upstream release catalogue. The installed version is independent of the site's package version. When a newer release is listed, a quiet status bar link opens the panel. The next compatible release is determined by its exact `baseRelease`, not the latest tag or a repository-wide merge. Apply compatible steps in order or as a reviewed cumulative update. A missing path requires manual reconciliation. A checked package without a browser checksum still requires local preview, application and testing. Browser installation is described below.

An automatic check runs once after Workbench opens (and after local sign-in if enabled), without blocking the editor. Disable **Check automatically when Workbench opens** to keep discovery manual. The preference is stored per project in the browser. Manual checks remain available. Errors, timeouts and missing catalogues never prevent editing or publishing. No credentials, project data or draft values are sent to the update source. The public HTTPS request is made without credentials or referrer; the service can still see normal network information such as IP address.

Before a local update, back up unfinished drafts (Settings → Drafts) and export approved changes if needed (Publishing → Repository). Use the release archive and the existing [checked installer](updating-knott.md). Do not apply a repository-wide overwrite. Updates may conflict with customised core files. Discovery alone does not prove compatibility; Review update checks the browser payload and destination files.

## Maintaining the upstream catalogue

The configured source is the public `haakmal/knott` repository, branch `main`, file `knott/releases/catalogue-v1.json` for 1.x and the compatibility bridge. Earlier installations use `knott/releases/catalogue.json`, frozen after 04.20.12. See [Stable releases](stable-releases.md). The updater is independent of the destination repository and its credentials. A fork that publishes its own releases must explicitly adapt the two source constants in `knott/workbench/update-discovery.js` and maintain that change. Changing the issue-reporting destination alone does not change the update source.

For each actual release, publish a GitHub Release with a tag, the checked TAR package and its standalone `update.json` manifest (use a version-specific asset name). Then append a corresponding entry to the upstream catalogue and commit it to `main`. Do not publish entries for unreleased software. Maintain historical entries so older installations can find their next step. Merge entries into the appropriate catalogue instead of replacing historical entries. The one-time transition is an explicit 04.20.12 → 1.0.0 edge. Subsequent releases belong only in catalogue-v1.json. The example below is historical.

```json
{
  "format": 1,
  "releases": [
    {
      "version": "04.17",
      "baseRelease": "04.16.1",
      "kind": "checked",
      "dataMigration": null,
      "notes": "Read-only update discovery and optional notifications.",
      "tag": "v04.17",
      "archive": "knott-04.17-update-discovery-update.tar",
      "manifest": "knott-04.17-update-discovery-manifest.json"
    }
  ]
}
```

`version` and `baseRelease` use canonical stable major.minor.patch or historical leading-zero development identifiers. There can be only one successor per base release and one entry per version. `kind` is `checked` or `manual`; checked releases require `dataMigration: null` and a manifest filename. Manual releases may declare a short migration description. All tags and filenames must be simple ASCII names, not external URLs or paths. Release notes are rendered as plain text. Format 1 supports at most 500 entries and a 256 KiB catalogue. The browser constructs links to GitHub releases under the configured source repository; catalogue metadata cannot redirect credentials or execute code.

A catalogue can be initially empty (`{"format":1,"releases":[]}`); it reports no newer release. An unreachable or invalid catalogue is reported as an error, not as an up-to-date status. Publish and test the actual next increment before adding it. 04.17.1 adds reviewed browser installation for eligible subsequent releases.

## Browser installation (04.17.1 and later)

A checked release can additionally declare `browserSha256`, the lowercase SHA-256 of the exact UTF-8 JSON payload at `knott/releases/packages/<version>.json` in the upstream `main` branch. This is a same-source raw HTTPS file, not a redirecting GitHub Release download. Keep the versioned payload immutable; publish it and the GitHub Release before adding the catalogue entry. A missing browser checksum means use the local TAR installer. A checksum does not constitute a signature; trust the configured upstream repository and protect its branch and maintainer accounts.

The payload is format 1 with `release`, `baseRelease`, `dataMigration: null`, and `files` entries containing `path`, `before`, `after`, and `source` (exact UTF-8 text). Both SHA-256 values correspond to the encoded text bytes; `before: null` denotes an addition. No deletions, binary files, migrations, BOMs, symlinks, executable files, workflow updates, project data, themes, root metadata, saved Weaves or release-catalogue files are supported. The browser limits the package to 8 MiB and 150 files (each at most 900 KiB). The destination core version file is required.

Connect to the intended destination repository on its configured publishing branch. Save unfinished drafts and resolve approved file changes before proceeding. Settings → Updates → Check for updates → Review update (or Review cumulative update) lists every target and its status. Any conflict prevents installation; reconcile locally. Verify the destination repository and branch, back up drafts, then choose Install update and confirm. The updater rechecks the reviewed head before constructing a non-force Git commit. No changes are staged in the editorial queue. A moved branch, permission failure or an uncertain network outcome must be reconciled before retrying. If publishing is enabled, the existing workflow monitor tracks the update commit. Reload only after deployment completes; the currently running version does not change just because GitHub accepted a commit. A repository with publishing disabled needs its usual manual deployment. Roll back using `git revert` on the update commit, not a force reset. Back up browser drafts first.
