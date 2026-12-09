# Publishing

The browser commits source. GitHub Actions runs Node, generates `dist/` and deploys it. Routine publishing needs no terminal or local Node service.

## Set up once

For a new fork, follow [Getting started](getting-started.md#fork-and-publish-a-copy) through the first deployment. Keep `.github/workflows/knott-publish.yml`, enable workflows if prompted, choose **GitHub Actions** as the Pages source, and run **Publish Knott** on the configured publishing branch. Then open Workbench at the deployed website's `/knott/` path, including any repository prefix.

In Workbench, open **Repository** and connect your repository and publishing branch. A fork uses its own owner and repository name. In **Publishing**, enable **Publish site**, select the homepage String and enable individual pages as needed. Choose the website theme in **Settings → Appearance → Website → Theme**. Save the changed settings before publishing them.

Theme selection is a manifest draft. A custom theme's HTML, CSS and JavaScript must also be present in the repository before the selected theme can build. When testing a new folder locally, commit those files with the exported manifest, or deploy the folder before selecting it from the hosted Workbench. See [Add a theme](fabric.md#add-a-theme).

A fine-grained token needs access to the chosen repository and **Contents: read and write**; **Actions: read** is optional for status checks. Installing workflow files with a token may also require **Workflows: write**. Ordinary content edits do not modify workflows. Enter the token only in Repository: it must not be stored in project YAML, an HTML embed or a commit.

### Keep the connection

After connecting, Knott keeps the credential in this tab's session storage and reconnects once when the page reloads. Select **Remember on this device** before choosing **Connect repository** to use persistent browser storage instead. If already connected, change the checkbox and choose **Reconnect** to apply it.

The saved connection belongs to this project URL and includes the repository and branch. It is separate from YAML, draft exports and Git commits. Reopening Repository leaves the token field blank; a matching saved credential can be reused. Switching to another repository or branch requires its connection details. **Disconnect** clears this project's saved credential while retaining content drafts. A rejected token is forgotten; a temporary network failure leaves it available for another attempt.

Browser storage can be unavailable or blocked. Knott reports when the connection can last only for the current page; it does not silently opt into persistent storage. Remembering a device does not make its token encrypted or available on another device.

The workflow reads its branch from `knott.yaml` and uses GitHub's configured Pages URL, including project prefixes/custom domains. Its build URL overrides `publishing.siteUrl`; if you set that value for local builds, check it when copying a project or changing domains. The included workflow's `workflow_dispatch` declaration must exist on the default branch for GitHub to offer a manual run.

## Daily use

Edit → **Save** → **Publish** → choose and review files → **Publish to GitHub**.

All saved drafts are initially included. Uncheck a file to leave it pending while publishing the others. This is useful when a Games edit needs review but a weave is ready. Keep dependent changes together: a new String needs its manifest, schema and data files, and a new reference needs the record it points to. Selected files are written in one commit. If a selected draft changes after review, reopen the review.

GitHub already containing the exact submitted source is treated as already applied. It is acknowledged locally without another write for that file. If every selected file already matches, no new commit or publishing run is created.

**Published** requires the matching commit's deployment job to succeed. Failure or unavailable status retains a GitHub link. Checks stop after a bounded interval; **Check publishing** resumes them. Commit success alone is not deployment success.

### Review a file changed in GitHub

A conflict means the file in GitHub differs from both the draft's original version and its proposed source. Knott keeps the draft and opens **Review GitHub changes**. You can also start a review from Repository or the publish review.

1. Read the **GitHub source** and **Proposed YAML** for each conflicting file.
2. Choose **Use GitHub** to adopt that file, or edit the proposed YAML and choose **Use edited draft** to retain or combine changes.
3. **Apply resolutions**. Knott validates the combined sources, checks that the inspected drafts have not changed, and updates their local bases.
4. Review the selected files again and publish when ready.

Applying resolutions changes browser drafts only. It does not push to GitHub. Export drafts first if you want an independent copy. Files not involved in the resolution remain intact. Missing remote files require an explicit edited source to restore them; there is no implicit deletion.

An unfinished form for an affected file must be saved or discarded before applying its resolution. Unrelated forms remain in place. Clean affected editors reload the reconciled values so saving an older open form cannot undo the resolution. If GitHub changes again before publication, the write stops for another review.

Knott compares exact source text and never guesses a record merge or forces the branch. Explicit YAML formatting changes can therefore require review too. Saving an unchanged record through its form avoids creating a formatting-only draft.

### Deployment delay

The workbench retains acknowledged source while Pages catches up. If several commits are made quickly, an intermediate deployment must not replace the latest acknowledged version. These temporary receipts are removed once the hosted source matches the acknowledged source. Browser drafts still take priority until they are published, resolved or explicitly discarded.

Disable site publishing for data-only **Commit**. Disabling a string's **Pages** suppresses its generated pages and gives plain labels in source previews too.

## Entry-only knots

Use **Entry only** beside a knot's Page slug to retain that record as data without an individual page or preview modal. It remains listed and available to references and weaves. No page URL is added to the sitemap. The next successful build removes any previously generated page for it; redirects are not created.

The stored slug is retained. Switching Entry only off restores normal page eligibility when the string's Pages setting is enabled; conflicting or invalid slugs must be corrected first.

## Public files

The deployed site includes the workbench and its YAML/schema files, including entry-only knots and strings with pages disabled. These are display/publication settings, not privacy controls. A private repository does not make its Pages site or deployed files private. Keep only intended site content here.

## Local test

Export drafts to disk, or commit and pull first. With Node 24:

```sh
node knott/publish.mjs --base-url http://localhost:8000/
npm run dev -- --dir dist
```

Stop any source-preview server using port 8000 before starting this server. Rebuild after changes. Generated content pages work without JavaScript; interactive weaves still require it. Optional publisher flags include `--base-path /project/` and `--out preview`; existing non-Knott output folders are protected. The development server serves files only and does not write browser drafts to disk.

## Common setup problems

| Symptom | Check |
| --- | --- |
| No **Run workflow** button | Enable the fork's workflows if prompted, and ensure the workflow file is on the default branch. |
| Build succeeds but deployment is skipped | Run the branch named by `publishing.branch` and check `publishing.enabled`. |
| Workbench or assets return 404 | Use the deployed Pages URL, including the repository prefix, then append `knott/`. |
| Connection is rejected | Check the fork owner/name, branch, token expiry and repository permission. |
| A local build lacks a browser edit | Export drafts into the source folder, or publish and pull the commit before building. |
| Git rejects a local push after a CMS edit | Pull and reconcile the CMS commit before pushing; do not force-push over it. |

## GitHub references

[Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Manual workflow runs](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow) · [Workflow run API](https://docs.github.com/en/rest/actions/workflow-runs) · [Pages visibility](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
