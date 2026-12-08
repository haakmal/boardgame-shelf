# Updates

## 04.2 / 04.2.1 → 04.3: Website theme selector

Version **0.6.0-rc.5** puts website theme selection in **Appearance → Website**, alongside a Preview link and an optional Add theme control. **Workbench** in the same panel retains immediate Mode and Density preferences. Website changes use **Save** to stage a normal browser draft and **Publish** to apply it to the hosted site.

Apply the **update** TAR over **04.2 or 04.2.1**, from the project root containing `package.json` and `knott.yaml`. Save open forms and review local source edits before extraction:

```bash
git status --short
tar -xf ~/Downloads/knott-04.3-theme-selector-update.tar
git diff --stat
npm run check
```

Your existing static server remains supported. For a project at `http://localhost/Knott/`, open `http://localhost/Knott/knott/?v=04.3` once to load the updated Workbench HTML. No switch to the npm server or browser-storage reset is needed. If you serve generated `dist/`, rebuild it using your actual site URL before checking that output; `npm run check` leaves existing output intact.

Open **Appearance**, choose a **Website → Theme**, and use **Preview** to inspect its source page without saving. Choose **Save** when ready. Then review and publish the manifest draft in the normal way. Website theme selection has moved out of **Publishing**; homepage String and page/deployment settings remain there.

To register a custom theme, first place its folder under `fabric/themes/` with `index.html`, `knot.html` and `style.css`. In Appearance, open **Add theme**, enter its simple folder name, choose **Add**, then **Save**. Hosted Workbench must be able to read those files before registration, so commit/deploy the folder first if using the hosted site. A local Workbench can check local files, which must then accompany the configuration in Git. See [Website themes](fabric.md) for the complete contract.

No manifest edit is required to install this code update. The optional registered-theme list is written only when used; existing projects and custom selected themes retain their choices. Website selection controls the existing styles and collection/detail templates, retaining custom root homepage HTML and placed weaves. Workbench Mode and Density are browser preferences and are not included in that project draft.

After checking the intended changes:

```bash
git add -A
git diff --cached --stat
git commit -m "Add website theme selection to Appearance (04.3)"
```

Push when ready to deploy; pull any remote CMS commits before pushing and do not force-push over them. The full TAR is for a fresh folder. The update includes the README with its supplied prose intact and only the release label changed for this increment. Review newer local README changes before committing.

Rollback: revert this code-update commit. Existing `fabric.theme` choices remain readable by earlier code; that code ignores the optional theme list. Retain custom theme folders while a selected theme uses them. Content and browser drafts need no migration.

## 04.2 → 04.2.1: Loom loading

Version **0.6.0-rc.4** fixes an older cached Loom module hiding the Input Control selector. The reported page still said **Input form**, while a fresh request and private browsing showed the new **Input** option. Workbench loads Loom on demand, so its module and related Input assets now use explicit release query strings. The source files remain ordinary HTML, CSS and JavaScript.

Apply the **update** TAR over **04.2 / 0.6.0-rc.3**, from the project root containing `package.json` and `knott.yaml`. Save open browser forms and review any uncommitted source edits before extracting:

```bash
git status --short
tar -xf ~/Downloads/knott-04.2.1-loom-loading-update.tar
git diff --stat
npm run check
```

Your existing static server remains supported. If the project is served at `http://localhost/Knott/`, open Workbench at `http://localhost/Knott/knott/?v=04.2.1` once to request the updated HTML. Then choose **Loom → Type → Input**; **Control** offers Form, Button, Number, Text area and Toggle. The page query does not change the project URL used for drafts or repository settings. You can return to the usual Workbench URL afterward.

If the normal window still has old resources, open Developer Tools, select **Network → Disable cache**, reload and open Loom while Developer Tools remains open. This avoids clearing site data, which holds drafts and saved connection details. Chrome documents this in its [Network reference](https://developer.chrome.com/docs/devtools/network/reference/#disable-cache).

`npm run dev` is an optional local file server, not a requirement to use Knott. `npm run dev -- --dir dist` serves the last generated build. If your existing server deliberately serves `dist/`, rebuild that output with your actual website URL; updating source and running `npm run check` do not rebuild it. The check command uses a temporary fixture to preserve your site's data and output.

After reviewing the patch:

```bash
git add -A
git diff --cached --stat
git commit -m "Refresh lazy-loaded Loom assets (04.2.1)"
```

Push when ready to deploy. If the 04.2 update is still uncommitted, both increments may be committed together after checking that the working tree contains only the intended changes. Pull remote CMS commits before pushing when needed; do not force-push over them.

The patch changes asset references, tests, release labels and documentation. It retains the existing core client, storage keys, Input configurations, data, public themes and brand artwork. Existing public weave embeds remain supported; this patch versions Workbench's loading path. It does not impose cache headers on a custom server or rewrite hand-authored website embed tags. The full TAR is for a fresh folder. Roll back by reverting the patch commit; no content conversion is required.

## 04.1 → 04.2: Input controls

Version **0.6.0-rc.3** extends **Input** in Loom with **Form, Button, Number, Text area and Toggle**. Existing saved forms and embed IDs continue to work. A Button can add an entry or adjust a numeric field; other compact controls update one compatible field. All writes use the existing browser drafts and Workbench publishing flow.

Apply the **update** TAR over **04.1 / 0.6.0-rc.2**. The full TAR is for a new, empty folder. Save open browser forms and retain or export pending drafts. Commit local source changes and pull any commits made through Workbench before extracting into the project root:

```bash
git status --short
git pull --ff-only
tar -xf ~/Downloads/knott-04.2-input-controls-update.tar
git status --short
git diff --stat
npm run check
npm run dev
```

Skip pull/push if no remote is configured. Use Node 24 or newer. Open `http://localhost:8000/knott/`, switch to **Loom**, create an **Input** and choose its **Control**. The preview checks or simulates interactions without saving records. A Button that adds an entry needs all required values from its **Values** section or schema defaults. A page binding can be tested in **Preview values**; these temporary values are not saved or copied into embed code.

Named page values must be supplied by the embedding page, using `data-knott-context` or the JavaScript `context` option. See [Input controls](loom.md#input-forms) and [the recipes](weave-recipes.md). A live Input saves drafts in the same browser and project URL; review and publish them from Workbench. A published-only Counter still reflects published data until publication; the API guide shows how a custom theme can share a draft-aware client for immediate local updates.

The update replaces system code, tests, documentation and release metadata. It includes the README based on the supplied revision: its introduction, wordmark and Ideology section are retained, with only the release label and two Input passages updated. Review any README edits made since that revision before committing. The archive does not replace `knott.yaml`, collection data or schemas, saved weave configurations, homepage, public themes, media or brand assets.

After checking the changes, including new files:

```bash
git add -A
git diff --cached --stat
git commit -m "Add generic Input controls to Knott (04.2)"
git push
```

Use `git add -A` only after confirming that the working tree contains the intended update. Reload Workbench and embedded pages after deployment. To check the actual site's data and templates from disk, run `npm run publish:site -- --base-url http://localhost:8000/`; `npm run check` deliberately uses test-owned content.

Rollback: revert the update commit and push. Existing full-form configurations and ordinary content records need no conversion. Before reverting, remove or revert any newly saved compact-control configurations and embeds; older code does not understand their control, value or context settings. Content commits remain independent of the code update.

## 04 → 04.1: Isolated publishing fixtures

Version **0.6.0-rc.2** fixes the `saved embeds ... asset paths` test failure where a customised page gives `4 !== 2`. The old fixture read the site's HTML, so an existing embed was counted alongside the test's own embed. The corrected tests use their own pages and exercise both one and two saved embeds.

Apply the update TAR over **04 / 0.6.0-rc.1**. Keep existing embeds where they are; no HTML, data or theme repair is needed for this assertion failure. Save browser work, commit any local changes and pull remote commits before extracting into the project root:

If the earlier 04 update is still uncommitted because its test failed, apply this patch on top and commit both updates together after the checks pass. Skip the pull until those local changes are safely committed; keep unrelated edits separate.

```bash
git status --short
git pull --ff-only
tar -xf ~/Downloads/knott-04.1-test-fixtures-update.tar
git status --short
git diff --stat
npm run check
```

Skip pull/push if no remote is configured. Review the changes, including the new test fixture files, before staging:

```bash
git add -A
git diff --cached --stat
git commit -m "Isolate Knott publishing tests from site customisations (04.1)"
git push
```

The update changes test setup, the check command, release labels and documentation. It does not replace the homepage, public themes, media, collection data, schemas, manifest or saved weave configurations. The full TAR is for a new, empty folder.

`npm run check` checks application code against a known fixture. Use `npm run publish:site -- --base-url http://localhost:8000/` after putting edits on disk to validate your actual site. The latter builds your own templates and data into `dist/`.

Rollback by reverting this update's commit. Drafts and source data require no conversion; the old false test failure may return when existing embeds are present.

## 03D → 04: Release candidate

Version **0.6.0-rc.1** prepares Knott for public use with MIT licensing, a short Getting started panel, readable browser guides, shared field/UI modules and one-command local development and verification. Existing content and saved weave formats do not change.

For code extensions: existing import paths and exported names remain available. The field-type exports now share a frozen list in Workbench display order; copy it before sorting or modifying it for your own UI. Supported field types are unchanged. Explicit null defaults in ordinary fields now remain null instead of becoming false.

Apply the **update** TAR over **03D / 0.5.0**. Use the full TAR only for a new, empty folder. Save unfinished browser forms and export pending drafts as a backup; retain those drafts in the browser. Commit local source edits, then pull any commits made through Workbench before extracting. Start with a clean Git working tree and review customisations to the system files being replaced.

From the project root, with Node 24 or newer:

```bash
git status --short
git pull --ff-only
tar -xf ~/Downloads/knott-04-release-candidate-update.tar
git status --short
git diff --stat
npm run check
```

Skip pull/push if no remote is configured. The update contains application code, tests, guides, release metadata, licence files and the new check workflow. It does not replace `knott.yaml`, collection data or schemas, saved weave configurations, your homepage, public themes or media. The approved wordmark and favicon assets are also unchanged.

Try the local Workbench and its **Getting started** menu action:

```bash
npm run dev
```

Open `http://localhost:8000/knott/?setup=1`. Browser saves remain drafts; this static server does not write them to disk. Documentation now opens a readable guide at `/docs/`. If this checkout must stay separate from another local Knott project, use a different port, for example `npm run dev -- --port 8123`.

After reviewing the complete change, including new files:

```bash
git add -A
git diff --cached --stat
git commit -m "Prepare Knott release candidate 04"
git push
```

Only use `git add -A` after checking that the working tree contains the intended update. After deployment, reload Workbench and the guides. Try an edit, a Loom preview and a save/publish cycle on the fork as described in [Getting started](getting-started.md). The check workflow validates code on pushes and pull requests; the existing publishing workflow still handles deployment separately.

Rollback: revert the update commit and push. Browser drafts, YAML, stable IDs, existing embed code and Input forms need no conversion. New onboarding URLs and `npm run dev`/`npm run check` belong to this release; use the previous setup commands after reverting. Later content commits are independent of the code rollback.

## 03C.9 → 03D: Input weaves

Version **0.5.0** adds Input forms to Loom. Forms create or update browser drafts using existing String fields. They do not send visitors' submissions to the site owner. Workbench still reviews and publishes the drafts.

Apply the **update** TAR over **03C.9 / 0.4.9**. The full TAR is for a new, empty folder. Save open forms, commit local source edits and pull any commits made through the CMS before extracting. Keep your saved browser drafts; this update needs no content migration.

From the project root:

```bash
git status --short
git pull --ff-only
tar -xf ~/Downloads/knott-03D-input-weaves-update.tar
git diff --stat
git status --short
git add knott/core/knott.js knott/workbench/loom.js \
  knott/workbench/styles/loom.css knott/publish.mjs \
  knott/tests/input-core.test.js knott/tests/input-weaves.test.js \
  knott/tests/loom.test.js knott/tests/weaves-runtime.test.js \
  fabric/weaves/input.js fabric/weaves/runtime.js fabric/weaves/embed.js \
  fabric/weaves/style.css fabric/weaves/README.md \
  docs/api.md docs/loom.md docs/weave-recipes.md docs/weave-patterns.md \
  docs/decisions.md docs/updates.md docs/verification.md docs/workbench.md \
  README.md CHANGELOG.md package.json release.json
git commit -m "Add input weaves (03D)"
git push
```

Skip pull/push if no remote is configured. Review any local customisations to the listed system files before committing. The update archive does not include `knott.yaml`, data, schemas, saved weave configurations, homepage, public themes or brand assets.

After deployment, hard-refresh Workbench and the page containing your embeds. Existing saved-ID embed HTML continues to work. Create an **Input form** in Loom, choose **Play history → Add knot**, and keep Game, Date and Players. **Check input** in Preview should validate without adding a record. Save and publish the configuration, place its copied embed in your source HTML and commit that HTML edit. A website **Save draft** should then appear in Workbench on the same browser and project URL. See [the recipe](weave-recipes.md#record-a-play).

For local source testing, serve the complete project with `python3 -m http.server 8000`; open `http://localhost:8000/knott/`. Browser saves do not rewrite disk files. Export or publish and pull YAML changes before testing the public embed against local files. To test the generated clean URLs, use Node 24 and run `node knott/publish.mjs --base-url http://localhost:8000/`, then serve `dist/` instead. Keep the same origin and project prefix when moving between a form and Workbench.

Rollback: first export or remove any saved `type: form` configurations, since 0.4.9 does not recognise that type. Revert the update commit and its matching HTML embed changes. Ordinary created/updated records use the existing YAML format and do not need conversion.

## 03C.8 → 03C.9: wordmark baseline

Version **0.4.9** fixes the knot sitting above the text baseline in the Workbench. It retains the approved E drawing and size, standalone wordmarks and favicons. No content migration is needed.

Apply the update TAR over **03C.8 / 0.4.8**, from the project root. Save open forms and commit local source changes first.

```bash
git status --short
git pull --ff-only
tar -xf ~/Downloads/knott-03C.9-wordmark-baseline-update.tar
git diff --stat
git add knott/index.html knott/workbench/styles/brand.css \
  knott/brand/README.md knott/publish.mjs docs/updates.md \
  docs/verification.md docs/workbench.md README.md CHANGELOG.md \
  package.json release.json
git commit -m "Align the Knott mark to the text baseline (03C.9)"
git push
```

Skip the pull if no remote is configured. Hard-refresh the Workbench after deployment. The corrected stylesheet has a new version URL. To roll back, revert this update’s commit; data and browser drafts require no conversion.

## 03C.7 → 03C.8: Knott identity

Version **0.4.8** applies the approved rounded scribble to the wordmark, standalone mark and favicon. The Workbench keeps its existing live type and letter spacing. Reusable wordmark SVGs for light and dark backgrounds are included in `knott/brand/`. No content migration is needed.

Apply the **update** TAR over **03C.7 / 0.4.7**. Use the full TAR for a fresh folder. Save open forms and commit local file edits first, then pull any CMS commits. From the project root:

```bash
git status --short
git pull --ff-only
tar -xf ~/Downloads/knott-03C.8-brand-update.tar
git diff --stat
```

Skip the pull if no remote is configured. Merge the affected brand assets, styles or Workbench HTML if you have customised them. This overlay preserves collection data, schemas, saved weave configurations, homepage and public themes.

For a local check, start the normal static server and reload `/knott/`. Check the larger scribbled o in both light and dark mode, then inspect the browser tab's favicon. The standalone mark and wordmark SVGs can also be opened directly from `knott/brand/`.

```bash
git add knott/index.html knott/brand knott/workbench/styles/brand.css \
  knott/publish.mjs docs README.md CHANGELOG.md package.json release.json
git commit -m "Adopt the Knott scribble wordmark and mark (03C.8)"
git push
```

After deployment, hard-refresh the Workbench. Reopen the tab if the browser still shows the previous favicon. To roll back, revert this code update's commit and push; saved data and browser drafts need no conversion.

## 03C.6 → 03C.7: Workbench polish and identity

Version **0.4.7** adds Fields table headings, a visible Loom disclosure chevron, the knot-o wordmark and favicon, and a configurable Report an issue link. [Weave patterns](weave-patterns.md) explains the existing data/API capabilities for inputs, logging and navigation. No content migration or new built-in weave type is introduced.

Apply the **update** TAR over **03C.6 / 0.4.6**. The full TAR is for a fresh folder. Save open forms and commit local file edits before updating; retain saved browser drafts. Pull any CMS commits, then extract from the project root:

```bash
git status --short
git pull --ff-only
tar -xf ~/Downloads/knott-03C.7-workbench-polish-update.tar
git diff --stat
```

Skip the pull if no remote is configured. Merge changed Workbench files if you customised them. The overlay preserves collection data, schemas, saved weave configurations, homepage and public themes.

For a local check, use the normal static server and reload `/knott/`. Open Fields: Field, Type and Key should remain aligned above the rows. At a narrow width, the table should scroll. Open Loom and toggle Selection and labels: the trailing chevron should change from right to down. The knot-o wordmark and favicon belong to the Workbench; public themes retain their identity.

The project menu's **Report an issue** points to the URL configured in `knott/project.js`, currently the Knott development repository. It stays unchanged when connecting a different content repository. A fork maintainer may change that one setting or set it to `null` to hide the link. Keep custom values when applying a future patch that changes this file.

```bash
node --test knott/tests/*.test.js
git add knott/index.html knott/project.js knott/brand \
  knott/workbench/workbench.js knott/workbench/loom.js \
  knott/workbench/styles knott/workbench/icons/chevron-right.svg \
  knott/workbench/icons/README.md knott/tests/workbench.test.js \
  knott/tests/loom.test.js knott/publish.mjs docs \
  README.md CHANGELOG.md package.json release.json
git commit -m "Polish Workbench tables, disclosure and identity (03C.7)"
git push
```

After deployment, hard-refresh the Workbench. A browser may retain the previous favicon until its tab is reopened. Revert the code update commit and push to roll back; saved data and weave settings need no conversion.

## 03C.5 → 03C.6: choose knots and result labels

Version **0.4.6** adds optional **Selection and labels** controls in Loom. They edit existing `selectedIds` and `display` settings through a searchable checklist and field selector. No data migration or new embedding code is required.

Apply the **update** TAR over **03C.5 / 0.4.5**. Use the full TAR for a fresh folder. Save open browser forms before refreshing and keep saved drafts in place. Commit existing local file edits, then pull any CMS commits before extracting:

```bash
git status --short
git pull --ff-only
tar -xf ~/Downloads/knott-03C.6-loom-selections-update.tar
git diff --stat
```

Skip `git pull` if there is no remote. Merge changed application or guide files if you customised them. This overlay preserves collection data, schemas, saved configurations, homepage, themes and the repository continuity fixes from 03C.5.

For a local check, use the normal static server and hard-refresh `/knott/?view=loom`. Open an existing Randomiser, expand **Selection and labels**, set **Knots → Choose knots**, and select two records. Existing conditions still apply. Change **Result label**, try the preview, then switch Type to Filtered list or Counter. The shortlist remains in place, and returning from Counter restores the label choice. Save and reopen to check persistence.

```bash
node --test knott/tests/*.test.js
git add knott/workbench/loom.js knott/workbench/styles/loom.css \
  knott/tests/loom.test.js knott/tests/weaves-runtime.test.js \
  knott/publish.mjs docs fabric/weaves/README.md \
  README.md CHANGELOG.md package.json release.json
git commit -m "Choose knots and result labels in Loom (03C.6)"
git push
```

After deployment, hard-refresh the hosted Workbench. Existing connections and saved drafts remain available. **Save → Publish** updates a placed saved-ID embed; no HTML recopy is needed. New weave IDs still need their first embed placed as described in [Loom](loom.md#place-it-in-html).

To roll back the interface, revert the update commit and push. The previous runtime already supports the saved selections and labels, so they remain readable. Reverting the code does not undo browser drafts or later content commits.

## 03C.4 → 03C.5: repository continuity and recovery

Version **0.4.5** keeps verified connections across refreshes, adds an optional remembered device, lets publish review include selected files, and provides a browser review for files changed in GitHub. It also corrects stale publication receipts and recognises already-applied drafts.

Apply the **update** TAR over **03C.4 / 0.4.4**. The full TAR is a starter for an empty folder. Save open forms and export pending drafts before updating. Keep those drafts in the browser: applying the code update does not require discarding them. Commit local file edits, then pull any CMS commits before extracting the update:

```bash
git status --short
git pull --ff-only
tar -xf ~/Downloads/knott-03C.5-repository-recovery-update.tar
git diff --stat
```

Skip `git pull` if there is no remote. Merge affected application or guide files if you customised them. Collection data, schemas, saved weave configurations, homepage and themes are preserved by the update.

```bash
node --test knott/tests/*.test.js
git add knott/core/github.js knott/core/knott.js \
  knott/core/repository-session.js knott/workbench/workbench.js \
  knott/workbench/styles/workbench.css knott/tests \
  knott/publish.mjs docs README.md CHANGELOG.md package.json release.json
git commit -m "Keep repository connections and review GitHub conflicts (03C.5)"
git push
```

After deployment, hard-refresh the workbench. Enter the token once to establish the new saved connection. Refreshing that tab should reconnect automatically. To keep the connection after closing the browser, select **Remember on this device** before connecting; if already connected, change the checkbox and choose **Reconnect** to apply it. Token fields remain blank when the dialog reopens. Disconnect forgets the saved connection while keeping drafts.

For an existing conflict, open publish review and choose **Check GitHub**, or use **Repository → Review GitHub changes**. Compare the remote and proposed sources, choose an explicit resolution for each conflicting file, then **Apply resolutions** and review the resulting publication. Applying a resolution is local and does not push. To publish a weave while reviewing an unrelated Games draft, uncheck the Games file; it remains pending. See [Publishing](publishing.md#review-a-file-changed-in-github).

To roll back, revert this code update's commit and push. Export drafts first if you have unresolved work. If you enabled a remembered connection, Disconnect before reverting because the older interface has no control to remove the newer credential storage. Reverting the code does not undo resolutions in browser drafts. Published resolutions and later content commits can be reverted separately through Git.

## 03C.3 → 03C.4: choose a weave type

Version **0.4.4** lets Loom create **Randomisers**, **Filtered lists** and **Counters** through a Type dropdown at the top of the configuration panel. It uses the current runtime and saved weave format. Apply the **update** TAR over **03C.3 / 0.4.3**. The full TAR is a starter for an empty folder.

Save open browser forms before refreshing. Commit local edits first, and pull any commits made through the CMS before applying the update. From your project folder:

```bash
git status --short
git pull --ff-only
tar -xf ~/Downloads/knott-03C.4-loom-types-update.tar
git diff --stat
```

Skip `git pull` if there is no remote. Merge affected application or guide files if you customised them. The update preserves collection data, schemas, saved weave configurations, homepage and themes.

For a local check, start the normal static server and hard-refresh `/knott/?view=loom`. Choose **New weave**, enter a name and select **Filtered list**. Set a String and conditions, then change Type to **Counter**: the preview should count the same matches. Switch to **Randomiser** to pick from them. Name, conditions and selection remain in place; Button text appears only for the Randomiser.

```bash
node --test knott/tests/loom.test.js knott/tests/weaves-runtime.test.js
git add knott/workbench/loom.js knott/workbench/styles/loom.css \
  knott/tests/loom.test.js knott/tests/weaves-runtime.test.js \
  knott/publish.mjs docs fabric/weaves/README.md \
  README.md CHANGELOG.md package.json release.json
git commit -m "Add weave type selection in Loom (03C.4)"
git push
```

After deployment, hard-refresh the hosted workbench once. Changing a saved weave's type is a normal draft: **Save**, then **Publish**. Its ID stays the same, so an existing saved-ID embed uses the new output after deployment and reload. The older copied-configuration snippets remain snapshots and need to be regenerated if their copied settings change.

To roll back the code update, revert its commit and push. All three saved types were already supported by the previous runtime, so their configurations remain readable. Any separate configuration edits made afterward have their own Git history.

## 03C.2 → 03C.3: weave recipes

Version **0.4.3** adds [Weave recipes](weave-recipes.md), links from the existing guides and updated release metadata. Apply the **update** TAR over **03C.2 / 0.4.2**. The full TAR is a starter for an empty folder. The update contains no replacement data, schema, saved weave configuration, homepage, theme or workbench interface files.

Commit existing local edits first. If you have published changes from the browser, pull those commits before applying the patch. From the project folder:

```bash
git status --short
git pull --ff-only
tar -xf ~/Downloads/knott-03C.3-weave-recipes-update.tar
git diff --stat
```

Skip `git pull` if there is no remote. Merge changed guides if you have customised them. Open `docs/weave-recipes.md` in your editor's Markdown preview or on GitHub after pushing. Existing embeds continue to work; there is nothing to recopy for this update.

```bash
git add README.md CHANGELOG.md docs fabric/weaves/README.md \
  package.json release.json knott/publish.mjs
git commit -m "Add weave recipes and placement examples (03C.3)"
git push
```

Each recipe is opt-in: the update does not append configurations to your weave file or add widgets to your pages. The guide gives the YAML or JavaScript to copy and explains placement. No build is needed to read it. To roll back this documentation increment, revert its commit and push the revert.

## 03C or 03C.1 → 03C.2: working theme embeds

Version **0.4.2** fixes the generated embed's relative imports when theme templates publish at different URL depths. This is a cumulative **update** for either **03C / 0.4.0** or **03C.1 / 0.4.1**, including the 03C.1 label/help refinements. It contains no replacement homepage, theme templates, collection data, schemas, manifest or saved weaves. The **full** TAR is a fresh starter for an empty folder.

Save browser forms and commit local changes first. From the project folder:

```bash
git status --short
git pull --ff-only
git tag before-knott-03C.2
tar -xf ~/Downloads/knott-03C.2-theme-embeds-update.tar
node --test knott/tests/*.test.js
git diff --stat
```

Skip `git pull` if there is no remote. Merge changed application files if you customised them. Start the local server and hard-refresh `/knott/` so Copy embed uses the updated generator.

### Replace the old embed in your HTML

The update cannot rewrite a block you pasted into a customised theme file. In Loom, select the existing weave, open **View code**, and set the path for the HTML **source file**:

| Source file | Path | Result |
| --- | --- | --- |
| Root `index.html` | `./` | Main homepage |
| `fabric/themes/index/index.html` | `../../../` | Index preview and published collection pages |
| `fabric/themes/index/knot.html` | `../../../` | Individual record pages |

Use **Copy embed** and replace the complete old block, including its stylesheet and inline module script. The new block points to `fabric/weaves/embed.js`. Keep the weave's existing ID. In an index template, place it before `<!--knott:content-->`, outside that generated region. In a knot template, place it outside `{{content}}`.

Commit your edited HTML with the update, using the file you actually changed:

```bash
git add knott fabric/weaves/runtime.js fabric/weaves/embed.js fabric/weaves/README.md docs README.md CHANGELOG.md package.json release.json
git add fabric/themes/index/index.html
git commit -m "Fix weave embeds in theme templates (03C.2)"
git tag v0.4.2
git push
git push origin v0.4.2
```

If the embed belongs on the homepage, stage root `index.html` instead of the theme file. The root homepage does not use the theme's index HTML. Once the updated workbench is available, save and publish the weave configuration if it is still only a browser draft. After deployment, hard-refresh the page you changed. To test generated pages locally, export drafts into the project first, then build and serve:

```bash
node knott/publish.mjs --base-url http://localhost:8001/
python3 -m http.server 8001 --directory dist
```

The Index template appears at `/fabric/themes/index/` for preview and `/games/` for the sample collection, while the homepage stays at `/`. Configured collection paths may differ.

For rollback, revert the update commit and push the revert. New blocks need the external loader included in this update; restore the corresponding old HTML when reverting. Existing ordinary-page inline embeds remain supported in the new release.

## 03C → 03C.1: Loom labels and help

Version **0.4.1** aligns the Weave selector with the Workbench String selector, keeps icons on actions and help controls, and makes Preview/Conditions help open underneath a stable heading row. The guides now explain first-time HTML placement and which changes appear in the CMS review.

Apply the **update** TAR to **03C / 0.4.0**. It includes the Loom interface, one adjusted existing test assertion, guides and release metadata. It contains no replacement data, schemas, manifest, saved weaves, homepage, themes or weave runtime. The **full** TAR is a separate starter for an empty folder.

Save open browser forms and commit local file changes first. From the project folder:

```bash
git status --short
git pull --ff-only
git tag before-knott-03C.1
tar -xf ~/Downloads/knott-03C.1-loom-refinement-update.tar
node --test knott/tests/loom.test.js knott/tests/workbench.test.js
git diff --stat
```

Skip `git pull` if there is no remote. Merge affected files if you customised the Loom. Start your usual local server, then hard-refresh `/knott/` once. Check the Weave label and open Preview/Conditions help: the text should appear below while the heading and question control stay in place.

```bash
git add knott/workbench/loom.js knott/workbench/styles/loom.css knott/workbench/icons/README.md knott/tests/loom.test.js docs README.md CHANGELOG.md package.json release.json
git commit -m "Refine Loom labels and help layout (03C.1)"
git tag v0.4.1
git push
git push origin v0.4.1
```

Wait for Pages deployment and hard-refresh the hosted workbench. If serving generated files locally, rebuild first with `node knott/publish.mjs --base-url http://localhost:8000/`. Roll back with `git revert` on the update commit, then push the revert; data and embed formats are unchanged.

## 03B.3.1 → 03C: standalone Loom

Version **0.4.0** adds a standalone Loom view, labelled workspace icons, a compact Randomiser editor, shared preview/runtime and saved-ID website embeds. Apply the **update** TAR to **03B.3.1 / 0.3.8**. The **full** TAR is a fresh starter for an empty folder.

The update contains changed system files, local icons, the weave runtime and optional stylesheet, a new small website example, tests and guides. It contains no replacement collection data, schemas, manifest, saved weaves, homepage or existing theme files. If you customised affected code, merge those files instead of extracting over them.

Save your browser forms, export drafts as a recovery copy if needed, and commit any local file changes first. From the project folder:

```bash
git status --short
git pull --ff-only
git tag before-knott-03C
tar -xf ~/Downloads/knott-03C-loom-update.tar
node --test knott/tests/*.test.js
git diff --stat
python3 -m http.server 8000
```

Skip `git pull` if no remote is configured. If it reports divergent branches, reconcile the CMS and local commits before applying the update; do not force-push over them. After installation, hard-refresh `/knott/` once so the shell, Loom script and new styles load together.

### Try the new view

1. Open a record, enter an unfinished note, then select **Loom** in the header.
2. Open the saved Game picker or choose **New weave**. Edit a name or condition, then switch back to Workbench. The unfinished record and weave forms remain in place.
3. Save the record before testing its new data in Loom. The preview reads saved local data drafts; the weave form itself previews before Save.
4. Save the weave, inspect **View code**, and use **Copy embed**. Repository settings and Publish review remain available in either view.
5. Open `/fabric/examples/weaves/` for a simple example using published files. Browser drafts appear there only after being exported into the local project or published.

New weaves are Randomisers. Existing saved Filter and Counter configurations are preserved and can be edited. No page is automatically modified to insert a widget; paste its generated HTML into the chosen theme or page once. Renaming the weave retains its ID, so future configuration edits need only Save and Publish.

### Test a published build

Browser drafts do not change the local files used by Node. Export them into the project, or commit and pull them, before building. Then run:

```bash
node knott/publish.mjs --base-url http://localhost:8001/
python3 -m http.server 8001 --directory dist
```

Open `/fabric/examples/weaves/` on that server. Its first saved Randomiser appears above the source collection list. Normal results open their clean page URLs; entry-only results remain plain text. If you serve from a GitHub Pages project prefix, use the normal Pages deployment or a matching prefixed local server.

### Commit and rollback

Review the diff, then commit the update:

```bash
git add knott/index.html knott/workbench knott/tests fabric/weaves/runtime.js fabric/weaves/style.css fabric/weaves/README.md fabric/examples/weaves docs README.md CHANGELOG.md package.json release.json
git commit -m "Add standalone Loom and saved weave embeds (03C)"
git tag v0.4.0
git push
git push origin v0.4.0
```

Wait for the Pages deployment and hard-refresh the hosted workbench. Revert this update commit with `git revert` to roll back, then push the revert. A rollback keeps the saved YAML, but the older runtime cannot render new saved-ID embeds; remove those sections or retain the current runtime if needed. Older inline snippets still work in this release.

## 03B.3 → 03B.3.1: clearer controls

Version **0.3.8** gives the view selector a current Table/List label and matching icon, separates Presentation/Appearance/Publishing symbols, replaces the light-mode symbol with a clear sun, and renames Open fabric to Open website in the app. Apply the **update** TAR to **03B.3 / 0.3.7**. The **full** TAR is a fresh starter for an empty folder.

The update contains workbench code and local icon assets, tests, release metadata and guides. It does not contain your data, schemas, manifest, saved weaves or frontend themes. Commit local changes first, and merge the affected workbench files if you customised them.

```bash
git status --short
git pull --ff-only
git tag before-knott-03B.3.1
tar -xf ~/Downloads/knott-03B.3.1-controls-update.tar
node --test knott/tests/*.test.js
git diff --stat
```

Skip `git pull` if there is no remote. Serve the source with `python3 -m http.server 8000`, then hard-refresh `/knott/`. Check both view choices, light/dark mode and the project menu. If serving `dist/`, rebuild before refreshing:

```bash
node knott/publish.mjs --base-url http://localhost:8000/
```

After reviewing the changes:

```bash
git add knott/index.html knott/workbench knott/tests/workbench.test.js knott/publish.mjs docs/workbench.md docs/updates.md docs/verification.md README.md CHANGELOG.md package.json release.json
git commit -m "Clarify Knott view labels and action icons (03B.3.1)"
git tag v0.3.8
git push
git push origin v0.3.8
```

Wait for Pages deployment and hard-refresh the hosted workbench so its new CSS and SVGs load together. Saved browser drafts remain available. To roll back, `git revert` the update commit and push the revert.

## 03B.2.1 → 03B.3: entry-only knots

Version **0.3.7** adds the Entry only record toggle and anchors String actions beneath its own button. Apply the **update** TAR to **03B.2.1 / 0.3.6**. It includes system code and the shared `fabric/app.js` renderer, tests and guides. It contains no collection YAML, schemas, manifest, saved weaves or theme templates/styles. The **full** TAR is a starter for a separate empty folder.

Commit local changes first. If you customised the workbench or `fabric/app.js`, merge those files with this increment. Custom renderers should use `knotHref()` and respect `entryOnly`; the compact example is in [API](api.md). No existing record is switched to entry-only by the update.

```bash
git status --short
git pull --ff-only
git tag before-knott-03B.3
tar -xf ~/Downloads/knott-03B.3-entry-only-update.tar
node --test knott/tests/*.test.js
git diff --stat
```

Skip `git pull` if there is no remote. Serve the source with `python3 -m http.server 8000`, hard-refresh `/knott/`, open a record and switch Entry only on. Save locally; the source homepage keeps the label but removes its link/preview. Open the record in the workbench to switch it back. A whole string with Pages disabled also has plain labels in source previews.

To test generated pages, export browser drafts into the project, or commit and pull them first. Browser drafts do not change local source files. Then build and serve:

```bash
node knott/publish.mjs --base-url http://localhost:8000/
python3 -m http.server 8000 --directory dist
```

Entry-only records stay in lists and raw YAML. Their detail pages and sitemap entries are omitted; a successful rebuild removes any earlier generated route. Re-enabling uses the saved slug or stable ID and checks for conflicts. No redirects are created.

After reviewing the diff:

```bash
git add knott/core knott/workbench knott/tests knott/publish.mjs fabric/app.js docs README.md CHANGELOG.md package.json release.json
git commit -m "Add entry-only knots and anchor String actions (03B.3)"
git tag v0.3.7
git push
git push origin v0.3.7
```

Wait for the Pages deployment and hard-refresh the workbench and source previews. For a rollback, revert the update commit and push the revert. Older versions do not understand `entryOnly`, so their next build can recreate pages for those records; retain this increment if that distinction is needed.

## 03B.2 → 03B.2.1: workbench refinements

Version **0.3.6** brightens status colours, moves the toast to the bottom centre, aligns menus and preserves horizontally scrollable tables on mobile. Apply the **update** TAR to **03B.2 / 0.3.5**. It contains system files, tests, metadata and guides; your manifest, data, schemas, saved weaves and frontend themes are not included. The **full** TAR is a separate starter for an empty folder.

Save and commit local changes first. Merge the affected workbench files if you have customised them. From the project folder:

```bash
git status --short
git pull --ff-only
git tag before-knott-03B.2.1
tar -xf ~/Downloads/knott-03B.2.1-workbench-update.tar
node --test knott/tests/*.test.js
git diff --stat
```

Skip `git pull` if there is no remote. Serve the source with `python3 -m http.server 8000` and hard-refresh `http://localhost:8000/knott/`. Check the bottom-centred toast, left-aligned menus and horizontal Table scrolling at phone width. List should remain a separate view.

If serving `dist/`, rebuild before testing:

```bash
node knott/publish.mjs --base-url http://localhost:8000/
python3 -m http.server 8000 --directory dist
```

After reviewing the diff:

```bash
git add knott/workbench/styles/workbench.css knott/workbench/themes/default.css knott/workbench/workbench.js knott/tests/workbench.test.js knott/publish.mjs README.md CHANGELOG.md docs/workbench.md docs/updates.md docs/verification.md package.json release.json
git commit -m "Refine Knott mobile tables and feedback (03B.2.1)"
git tag v0.3.6
git push
git push origin v0.3.6
```

Wait for Pages deployment, then hard-refresh the hosted workbench. Saved browser drafts are preserved. To roll back, revert the update commit with `git revert <commit-sha>` and push that revert.

## 03B.1.1 → 03B.2: workbench clarity

Version **0.3.5** updates navigation, notifications, connection state and form spacing, and adds string removal. Apply the **update** TAR to **03B.1.1 / 0.3.4**. It contains changed system code, tests and documentation only; it does not contain your manifest, data, schemas, saved weaves or frontend themes. No folder migration is needed. The **full** TAR is a fresh starter with sample data; extract it into a separate empty folder.

Save and commit local code changes first. If you customised files in `knott/workbench/`, compare the archive in a temporary folder and merge those changes before replacing them. The overlay preserves browser drafts and appearance preferences.

From the existing project folder:

```bash
git status --short
git pull --ff-only
git tag before-knott-03B.2
tar -xf ~/Downloads/knott-03B.2-workbench-update.tar
node --test knott/tests/*.test.js
git diff --stat
```

Skip `git pull` if there is no remote. Serve the source project for testing:

```bash
python3 -m http.server 8000
```

Open `/knott/` and hard-refresh. Check String → Knots/Fields, Presentation, the connection label, and a notification's hover pause and close button. Removal is saved as a local manifest draft; it retains the string's YAML and checks incoming references and saved weaves. It is not committed by installing this update.

If serving `dist/` instead, rebuild it before refreshing:

```bash
node knott/publish.mjs --base-url http://localhost:8000/
```

After checking the diff:

```bash
git add knott/index.html knott/core/knott.js knott/workbench knott/tests/fields.test.js knott/tests/strings.test.js knott/tests/toasts.test.js knott/tests/workbench.test.js knott/publish.mjs docs README.md CHANGELOG.md package.json release.json
git commit -m "Simplify Knott workbench controls and notifications (03B.2)"
git tag v0.3.5
git push
git push origin v0.3.5
```

Wait for the Pages deployment, then hard-refresh the hosted workbench. Re-enter the token to connect this page session; saved drafts remain in browser storage. This update retains the browser fetch fix from 03B.1.1.

To undo a committed code update, `git revert` the update commit and push the revert. A later string removal is a separate content/configuration change: restore its manifest entry to register the retained files again.

## 03B.1 → 03B.1.1: browser fetch fix

Version **0.3.4** fixes the Window-interface error when connecting a repository. Apply this overlay to **03B.1 / 0.3.3**. The update contains the adapter fix, two regression tests, release metadata and documentation. It does not contain your data, schemas, manifest, themes or workflows. No migration script is needed.

Save/commit local code changes before applying. If you edited the GitHub adapter yourself, merge the single constructor-default change: `fetcher = globalThis.fetch.bind(globalThis)`.

```bash
git status --short
git pull --ff-only
git tag before-knott-03B.1.1
tar -xf ~/Downloads/knott-03B.1.1-fetch-fix-update.tar
node --test knott/tests/*.test.js
git diff --stat
```

Skip `git pull` if you have no remote. When serving the source, hard-refresh `/knott/` and reconnect. When serving `dist/`, rebuild it first:

```bash
node knott/publish.mjs --base-url http://localhost:8000/
```

After checking the changes, publish this code fix through your local Git client:

```bash
git add knott/core/github.js knott/tests/git.test.js knott/publish.mjs CHANGELOG.md README.md package.json release.json docs/updates.md docs/verification.md
git commit -m "Fix browser fetch binding in Knott (03B.1.1)"
git tag v0.3.4
git push
git push origin v0.3.4
```

The existing Pages workflow rebuilds the hosted copy. Wait for deployment, then hard-refresh the hosted `/knott/` and reconnect. A page refresh requires entering the token again because Knott keeps it in page memory. Your saved drafts remain in browser storage.

To roll back a committed patch, `git revert` the patch commit and push the revert. The previous browser connection bug will return with that version.


## 03B → 03B.1

This increment moves the project into `knott/`, `data/`, `fabric/` and `docs/`, adds individual pages and connects publishing to GitHub Actions. Version: **0.3.3**. Apply it to **03B / 0.3.2**.

Use the **update** TAR for an existing project. The **full** TAR is a separate starter with sample data; extract that into an empty folder.

### Before the move

Save your current work and commit any local changes you want to keep in Git. In the old workbench, export saved browser drafts as an extra recovery copy. Close old workbench tabs and file editors while applying the update.

The updater preserves the contents of your strings, schemas and saved weaves. It edits manifest paths, preserving manifest comments and other settings. It stops before replacing customised code or an existing destination. Edited documentation is retained; the supplied replacement remains in the update payload. Extra custom files move unchanged, so check their relative imports afterwards.

### Apply

From your existing project folder, with Node 24 installed:

```bash
git status --short
git pull --ff-only
git tag before-knott-03B.1
tar -xf ~/Downloads/knott-03B.1-pages-update.tar
node knott-update-03B.1/apply.mjs --check
node knott-update-03B.1/apply.mjs --apply
git diff --stat
git status --short
```

Skip `git pull` if you have no remote. If the check reports customised code, use a manual migration/merge against `knott-update-03B.1/payload/`, or keep a committed copy of your custom work, return the affected old file to the 03B version, install, and reapply your changes at its new path. The automatic installer accepts the known old file or the exact supplied replacement; an arbitrary merged file still needs manual review. There is no force-overwrite option.

The installer creates a recovery copy under `.knott-backups/`. Its temporary update folder and recovery copies are ignored by Git. Keep them until you have verified the update. The original folders are removed only once their files have been successfully migrated and those folders are empty.

### Test

```bash
node --test knott/tests/*.test.js
node knott/publish.mjs --base-url http://localhost:8000/
python3 -m http.server 8000 --directory dist
```

Open `http://localhost:8000/`, select a game, refresh its `/games/azul/` page, then visit `http://localhost:8000/knott/`.

To test browser drafts and source previews, stop that server and serve the source project instead:

```bash
python3 -m http.server 8000
```

Save a note in `/knott/`, then open the same knot from the source homepage. Source previews show saved browser drafts. A generated `dist/` page represents the files used in its last build. Export drafts into your project, or publish them to Git and pull, before expecting a local build to include them.

Browser draft migration uses the same site origin and project path. It moves old draft paths and retains an untouched recovery copy in browser storage. It cannot transfer drafts between a local server and a hosted site, or between different ports. If an old pending manifest conflicts with independently changed configuration, the workbench keeps the drafts and asks you to reconcile them.

### Enable browser publishing

Before pushing this update, open GitHub **Settings → Pages → Build and deployment → Source → GitHub Actions**. The shipped workflow reads the publishing branch from `knott.yaml` (default `main`).

After local checks:

```bash
git add -A
git commit -m "Add Knott pages and workbench publishing (03B.1)"
git tag v0.3.3
git push
git push origin v0.3.3
```

For the next content edit, use the browser: **Save → Publish → review → Publish to GitHub**. Node runs in GitHub Actions. See [Publishing](publishing.md) for the one-time token permissions and status meanings.

### Recovery

If an installer check fails, it has not changed project files. If writing fails, it restores the files it changed where their contents still match this update; concurrent edits are left intact and the recovery location is reported. Close editors before installation.

If you have committed this update and need to undo it, use `git revert` on the update commit, then push the revert. This records the rollback in history. Review later content edits before reverting the folder migration. The recovery copy contains the original files independently of Git.

## Later increments

Keep your Git history and actual data. Read each update's base version and migration notes before applying it. Knott system code lives in `knott/`; content belongs in `data/`; themes and application code belong in `fabric/`. A system update should not replace your content with sample files.
