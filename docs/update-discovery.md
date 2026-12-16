# Discovering Knott updates

Workbench → Settings → Updates checks the public upstream release catalogue. The installed version is independent of the site's package version. When a newer release is listed, a quiet status bar link opens the panel. The next compatible release is determined by its exact `baseRelease`, not the latest tag or a repository-wide merge. Apply steps in order. A missing path requires manual reconciliation. A checked package still requires local preview, application and testing; this version does not download or install software inside Workbench.

An automatic check runs once after Workbench opens (and after local sign-in if enabled), without blocking the editor. Disable **Check automatically when Workbench opens** to keep discovery manual. The preference is stored per project in the browser. Manual checks remain available. Errors, timeouts and missing catalogues never prevent editing or publishing. No credentials, project data or draft values are sent to the update source. The public HTTPS request is made without credentials or referrer; the service can still see normal network information such as IP address.

Before a local update, back up unfinished drafts (Settings → Drafts) and export approved changes if needed (Publishing → Repository). Use the release archive and the existing [checked installer](updating-knott.md). Do not apply a repository-wide overwrite. Updates may conflict with customised core files. The update panel only checks release metadata; it does not prove local file compatibility or verify payload hashes.

## Maintaining the upstream catalogue

The configured source is the public `haakmal/knott` repository, branch `main`, file `knott/releases/catalogue.json`. The updater is independent of the destination repository and its credentials. A fork that publishes its own releases must explicitly adapt the two source constants in `knott/workbench/update-discovery.js` and maintain that change. Changing the issue-reporting destination alone does not change the update source.

For each actual release, publish a GitHub Release with a tag, the checked TAR package and its standalone `update.json` manifest (use a version-specific asset name). Then append a corresponding entry to the upstream catalogue and commit it to `main`. Do not publish entries for unreleased software. Maintain historical entries so older installations can find their next step. The packaged `catalogue.json` is a bootstrap example for the 04.17 release; copy it to the source repository only after that release and its matching assets have been published. Merge it into any existing catalogue instead of replacing historical entries.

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

`version` and `baseRelease` use numeric Knott release components (e.g. 04.17.1). There can be only one successor per base release and one entry per version. `kind` is `checked` or `manual`; checked releases require `dataMigration: null` and a manifest filename. Manual releases may declare a short migration description. All tags and filenames must be simple ASCII names, not external URLs or paths. Release notes are rendered as plain text. Format 1 supports at most 500 entries and a 256 KiB catalogue. The browser constructs links to GitHub releases under the configured source repository; catalogue metadata cannot redirect credentials or execute code.

A catalogue can be initially empty (`{"format":1,"releases":[]}`); 04.17 correctly reports no newer release. An unreachable or invalid catalogue is reported as an error, not as an up-to-date status. Publish and test the actual next increment before adding it. 04.17.1 will implement review and installation separately.
