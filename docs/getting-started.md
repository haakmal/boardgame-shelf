# Getting started

For local development, `.nvmrc` declares Node 24. If you use NVM, run `nvm install` and `nvm use` in the project root, then verify `node -v` before `npm run check`. This does not change the published website or require NVM for ordinary use.

Knott is a static project. You can try it locally without an account, or fork it and publish a copy through GitHub Pages. Games and Play history are sample collections; the CMS can use your own fields and data.

For an existing installation, use the matching [update archive](updates.md). Extract a full release only into a new, empty folder.

## Try it locally

Clone your repository or extract the full release. With Node 24 or later, run from the project folder:

```sh
npm run dev
```

No `npm install` is needed. Open [Workbench](http://localhost:8000/knott/) or [the homepage](http://localhost:8000/). Serve the complete project; opening an HTML file directly will not load its modules and YAML correctly.

| Local URL | Purpose |
| --- | --- |
| `http://localhost:8000/knott/` | Workbench and Loom |
| `http://localhost:8000/` | Homepage and source previews |
| `http://localhost:8000/fabric/themes/` | Theme examples |
| `http://localhost:8000/fabric/examples/boardgames/` | Board-game application example |

The server only serves files. It does not receive edits, write YAML or publish anything. Use `npm run dev -- --port 8123` for a different port. Any static server can replace it, including `python3 -m http.server 8000` when Python is available.

Use a distinct port for each local checkout—for example, port 8000 for Knott and `npm run dev -- --port 8123` for a board-game fork. Two checkouts served at the same URL share browser drafts and saved repository connections. If you reuse a URL, review its drafts and check the Repository owner, name and branch before publishing.

## Fork and publish a copy

Only committed repository files are forked. Save unfinished forms, then publish any browser drafts you want included. Alternatively, export drafts from Repository, review and extract their YAML into your source folder, then commit and push those files before forking. Export alone downloads a TAR; it does not write your source files or update GitHub.

### 1. Create your repository

On GitHub, open the [Knott repository](https://github.com/haakmal/knott) and choose **Fork**. Choose the destination owner and repository name. Your fork will contain the sample data, site and CMS together.

If GitHub does not offer the intended owner, choose an eligible organisation or account. The release-archive route at the end of this guide creates an independent repository instead; that does not establish a GitHub fork relationship.

If you want to edit files locally, clone **your fork**:

```sh
git clone https://github.com/YOUR-NAME/YOUR-REPOSITORY.git
cd YOUR-REPOSITORY
git remote -v
npm run dev
```

`origin` should point to your repository. A clone already has Git history; do not run `git init` in it. The browser connection configured later must also point to your fork.

### 2. Deploy the starter

1. Open your repository's **Actions** tab. Enable workflows if GitHub asks you to do so for the fork.
2. Select **Settings → Pages → Build and deployment → Source → GitHub Actions**. Keep the included workflow; no replacement Pages template is needed.
3. In **Actions**, choose **Publish Knott → Run workflow**. Use the branch named by `publishing.branch` in `knott.yaml`; the starter uses `main`.
4. Wait for both the build and deployment jobs to succeed. Open the website URL shown by the deployment or Pages settings.

The manual-run option requires the workflow file on the repository's default branch. If you changed the starter's publishing branch, update `knott.yaml` and run that branch. A run on another branch deliberately skips publication.

The workflow obtains the actual Pages URL, including a repository prefix or custom domain. You do not need to insert your account name into theme files. For a project site such as `https://YOUR-NAME.github.io/YOUR-REPOSITORY/`, Workbench is at `https://YOUR-NAME.github.io/YOUR-REPOSITORY/knott/`.

The first deployment uses the workflow's GitHub token. It does not require the personal access token used later by Workbench.

### 3. Connect Workbench

Open the deployed Workbench. In the project menu choose **Repository**, then enter your repository's owner, name, branch and access token. Use the fork's details, not the upstream repository's.

Choose a fine-grained token with access to this repository and **Contents: read and write**. **Actions: read** allows deployment status checks. Keep it in the Repository form; never paste it into YAML or commit it. See [Publishing](publishing.md#set-up-once) for token and connection details.

The connection survives refresh in the same tab. **Remember on this device** optionally retains it after the browser closes. **Disconnect** forgets that project's saved connection without discarding content drafts.

## Make your first change

1. In Workbench, select **Games**, then open **Azul**.
2. Add a short note and choose **Save**. This creates a draft in the current browser.
3. Choose **Publish**, review the changed YAML, and select **Publish to GitHub**.
4. Wait for deployment, then open or reload the website. The published game page should show the note.

**Save**, a Git commit and a deployed website are separate stages. Your first local experiment does not change files on disk or send data anywhere. Publishing requires your repository connection and the configured workflow.

For a local-only trial, use **Publishing → Repository → Export drafts**. Review the downloaded TAR and extract its YAML into the project root when you want those changes on disk. If you publish from the browser instead, pull that Git commit before editing local files:

```sh
git pull --ff-only
```

Save or commit existing local edits before pulling. If local and remote commits have diverged, inspect them and merge or rebase deliberately; do not force-push over CMS commits. [Publishing](publishing.md#review-a-file-changed-in-github) covers browser conflict review.

## Make your first weave

Switch to **Loom**, choose **New weave**, then a Type and String. Try the preview, save the configuration and copy the embed. Paste it into your source HTML outside the generated content region, commit that HTML edit, and publish the weave configuration.

The [Loom guide](loom.md#place-it-in-html) shows exact placement and paths. Copying an embed does not edit an HTML file. For a write interaction, choose **Input** and a Control: Form, Button, Number, Text area or Toggle. Try [Record a play](weave-recipes.md#record-a-play) for a form, or [Played button](weave-recipes.md#played-button) for a button supplied with a game's ID. Preview checks the action without saving data.

On the website, Input saves drafts for its current browser and project URL. Open Workbench at that same URL to review and publish them. It does not collect visitors' submissions into your repository. Standard Counter and list embeds show published data; they include a new draft after publication and reload.

## Make it yours

Keep the example while learning, or create your own String through **String actions → New string**. Add its fields and records, then choose the homepage String in **Publishing**. Choose the website theme in **Settings → Appearance → Website**, use **Preview** if needed, then **Save** and **Publish** the choice. Workbench's Mode and Density in the same panel are immediate browser preferences. Edit `project.name` in `knott.yaml` when naming your project.

Site-specific HTML, CSS, JavaScript and media belong in `fabric/`; records and schemas belong in `data/`. The root `index.html` is the homepage. [Themes](fabric.md) explains collection and individual page templates. After adding a theme folder through your editor or Git, **Settings → Appearance → Website → Add theme** can register it without editing YAML; see [Add a theme](fabric.md#add-a-theme).

Removing a String retains its YAML files and checks references first. To remove the supplied examples, change or delete their saved weaves and the Play history reference before removing Games. No onboarding action automatically clears sample data. See [Remove a String](workbench.md#remove-a-string).

## Test generated pages locally

Export drafts to disk, or publish and pull them first. Stop any server using port 8000, then run:

```sh
node knott/publish.mjs --base-url http://localhost:8000/
npm run dev -- --dir dist
```

This serves the generated website, including clean URLs such as `/games/azul/`. Rebuild after source changes. `dist/` is regenerated; edit source files rather than generated output.

## Keep the boundaries clear

- Browser drafts and saved connections belong to a browser and project URL. Localhost, another port and the hosted site have separate storage.
- Deployed YAML and schema files are public content. Entry only and disabled Pages settings control presentation; they do not hide data.
- HTML/CSS edits are ordinary Git changes. Workbench's pending-file review handles its managed YAML drafts.
- The **Report an issue** destination is set in `knott/project.js`. A fork can keep the upstream destination, change it or hide it; connecting a content repository does not change that link.

## Starting from a release archive instead

If you extracted the full release into an empty folder and are creating an independent repository, create an empty GitHub repository first. From that folder:

```sh
git init
git add .
git commit -m "Start Knott"
git branch -M main
git remote add origin https://github.com/YOUR-NAME/YOUR-REPOSITORY.git
git push -u origin main
```

Keep the included workflow, then follow **Deploy the starter** above. This creates a new repository; it does not establish a GitHub fork relationship.

## GitHub references

[Create and clone a fork](https://docs.github.com/en/pull-requests/how-tos/work-with-forks/fork-a-repo) · [Workflow events and forks](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows) · [Choose a Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Run a workflow manually](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)
