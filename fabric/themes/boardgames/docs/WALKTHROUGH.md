# Build your board-game catalogue

Current release: Knott **04.12.3** and **Boardgame Shelf 01.10.1**. See [Play logging](PLAY-LOGGING.md) for optional player counts and recent session history. See [Connected catalogue](CONNECTED-WEAVES.md) for the current Filter, Thread, duration mapping and multi-result picker workflow. The historical installation steps below retain the original starter setup. You will make a game picker and a Played button in Loom, connect their saved IDs, add a cover image and publish a play. The theme update leaves your current data, saved weaves and `settings.js` intact.

## 1. Install in your fork

For a first installation, extract the theme 01 TAR, then the 01.1, 01.2, 01.3 and 01.4 updates in order from the project root containing `knott.yaml` and `package.json`. Review your current changes with `git status --short` and `git diff --stat`. The theme lives in `fabric/themes/boardgames/`.

**Already using theme 01.3?** Extract the overlay, then preview and apply the cleanup:

```sh
tar -xf ~/Downloads/knott-boardgames-01.4-update.tar
node knott/migrations/boardgames-01.4.mjs
node knott/migrations/boardgames-01.4.mjs --apply
```

The cleanup removes only unchanged former copies of the files now under `assets/`, `examples/` and `docs/`. It checks every planned removal first. If an old file has been edited, nothing is deleted; compare the reported old and new paths, carry over wanted edits and remove the reviewed old copy before rerunning. Review local edits to other replaced theme files before extracting the archive.

**There is no homepage-reference change in 01.4.** The existing root `boot.js`, stylesheet and settings paths stay in place. Keep the homepage and its weave placements. The stable loader continues to select release-specific assets automatically.

If you are still using 01.2 or earlier, first apply 01.3 and its one-time loader change. The root homepage should then include these references, replacing the earlier versioned script rather than adding a second script:

```html
<link id="theme-style" rel="stylesheet" href="fabric/themes/boardgames/style.css">
<script type="module" src="fabric/themes/boardgames/boot.js"></script>
```

Keep `title: 'The boardgame shelf'` in your existing `settings.js` object, retaining its weave IDs and field mappings. The theme adapts the earlier homepage layout in the browser while keeping its paths and embeds. **Skip the homepage-copy command below when updating an existing Boardgames homepage.**

The theme's collection preview already works at:

```text
http://localhost/boardgames/fabric/themes/boardgames/
```

For your main board-game homepage, copy its starter:

```sh
cp fabric/themes/boardgames/examples/home.html index.html
```

This replaces the root homepage in your fork. Copy **`home.html`**, not the theme folder’s root `index.html`, whose paths are for the theme folder. Review existing homepage customisations before copying. Keep wanted embeds outside the `knott:content` comment region, using the `data-bg-extra-weaves` area for additional components. Edit source files; generated `dist/` is replaced on each build.

In `settings.js`, use `title: 'The boardgame shelf'` for the catalogue heading. Keep the other settings and connected weave IDs.

Keep using your existing static server. Open Workbench at `http://localhost/boardgames/knott/`. Substitute your actual project folder name throughout these examples and retain the final slash. **Appearance → Website → Add theme** registers `boardgames`; choose **Add**, then **Save**. Under **Publishing**, choose **Games** as the homepage String and leave its **Pages** enabled with path `games`.

These actions save browser drafts. You can test them locally without publishing. The export and publishing steps below explain how they reach files on disk or GitHub. If you use the hosted Workbench, commit and deploy the theme files first so Add theme can read them.

## 2. Check the two Strings

In Workbench, the starter already has:

| String | Key | What it holds |
| --- | --- | --- |
| Games | `games` | One record per game |
| Play history | `plays` | One record per play, referring to a game |

Keep these starter keys for this run-through. You can choose other Strings with `settings.games` and `settings.plays`, and map your own field keys with the optional `settings.fields` described in the [README](../README.md#map-your-own-fields).

Play history is the source of play counts and recency. A new play creates a new record. You do not need a counter field on every game, and you do not need to update two records for one play.

Each game or play record is a knot. In the starter Play history schema, **Game** is a reference field stored as `game_id`; it links the play to a knot in Games. This field key belongs to the example schema, not to Knott's underlying model.

## 3. Make the game picker in Loom

Open **Loom** in the Workbench header and choose **New weave**.

| Control | Value |
| --- | --- |
| Name | `Game picker` |
| Type | **Randomiser** |
| String | **Games** |
| Condition | **Available · is · Yes** |
| Button text | `Pick a game` |
| Selection and labels → Knots | **All matching knots** |

Try the preview. It should pick from available Games. Choosing a result does not log a play. Leave player-number conditions out of this first recipe: the theme's player selector will supply that live restriction.

Choose **Save**, then **View code** or **Copy embed**. Find the value in `data-knott-weave="…"`. Copy that ID into `settings.js`, replacing only the existing picker value:

```js
weaves: {
  picker: 'YOUR-PICKER-ID',
  played: ''
}
```

Use the real ID shown by Loom, including any generated suffix. The example above shows the `weaves` property inside the existing settings object; keep the rest of that file.

The theme already places this picker. For this connection, take the saved ID rather than pasting a second copy of the picker into the HTML. Its custom layout consumes a headless Randomiser through the shared Shelf Thread, using your saved conditions and the current page filters. Later edits in Loom continue to change those saved rules.

## 4. Make the Played button

Choose **New weave** again.

| Control | Value |
| --- | --- |
| Name | `Record a play` |
| Type | **Input** |
| String | **Play history** |
| Control | **Button** |
| Action | **Add entry** |
| Button text | `Played` |

In **Values**, choose **Game**, select **Add value**, set **Value source → Page value**, and enter `gameId` as the page value name. Then add **Date** and choose **Today**. The saved values are:

```yaml
values:
  game_id: {context: gameId}
  date: {preset: today}
```

Here `game_id` is the destination field in the play record; `gameId` is the name of a value supplied by the page. They serve different purposes and do not have to match.

If your existing Play history schema instead uses a reference field named `game` and a date field named `played_on`, add this optional property to your current settings object:

```js
fields: {
  plays: { game: 'game', date: 'played_on' }
}
```

Then configure the Input's values for those fields. For example:

```yaml
values:
  game: {context: selectedGame}
  played_on: {preset: today}
```

The theme reads and writes through the mapped roles and supplies the selected game's ID as `selectedGame`. For this example, use **selectedGame** in Preview values below. The mapping does not create or rename schema fields or existing records. Knott's Strings, knots and generic Input weave remain the same; this theme supplies their board-game purpose.

Players is optional in the starter schema. Keep this recipe for a quick one-click log without counts, or follow [Play logging](PLAY-LOGGING.md) to enable the contextual Players control. The catalogue's player filter never supplies the actual size of a logged session.

In **Preview values**, enter `azul` for `gameId`, then try the button. Preview validates or simulates the action without creating a Play history record. The preview value is temporary and is not saved in the weave.

Choose **Save**, copy this weave's actual ID from its embed, and put it in `settings.js`:

```js
weaves: {
  picker: 'YOUR-PICKER-ID',
  played: 'YOUR-PLAYED-ID'
}
```

The theme mounts the same saved Played weave wherever it needs an action for the current game. With this recipe it supplies `context: {gameId: game.id}` to Knott. If you choose another valid page-value name for Game, the theme uses that name instead. You do not make six weaves or write six fixed game IDs in HTML. Date must still use **Today**, and Action must be **Add entry**.

Reload the theme page after editing `settings.js`. Its data reader includes drafts saved in the same browser and project URL, so a weave saved locally in Loom can be tried locally before publication. Loom's **Save** is separate from testing its preview: preview values and simulated actions are not saved.

## 5. Try the catalogue

Open the appearance button beside **Workbench** and try **Light**, **Dark**, then **Automatic**. Automatic follows your operating system or browser preference, not the clock. The choice is remembered for this browser and project; reloading or opening a game page keeps it. Workbench has its own appearance setting. No Publish action is needed for either testing or remembering the catalogue's appearance. If browser storage is blocked, the selected mode lasts for the current page.

Switch between **Shelf** and **Table**. Shelf uses covers where available, short names, icon-labelled player/play counts and a small **+** action. Full names remain available through accessible labels, tooltips and the detail view. The neutral surfaces leave the game covers to provide colour. Categories and full play statistics stay in Table and the game details. Table retains its named columns on small screens and scrolls horizontally.

Search by name, or open **Filters** to choose players, type, duration (when mapped), availability or play history. For additional controls use a [connected Filter](CONNECTED-WEAVES.md). Then choose **Pick a game** in the toolbar. The picker combines your saved weave's restrictions with the current theme filters; it does not silently widen an empty selection. Picking alone never changes Play history.

**Neglected** means that the game does not appear among the latest five logged plays. These are play records, not five different games or five calendar days. Dates determine their order; a later array position wins a same-date tie. Never-played games are eligible, including when fewer than five plays have been recorded. For example, five recent Azul entries occupy all five positions, so other available games remain eligible.

Choose the **+** button beside a game; its accessible label and tooltip identify it as **Log play**. This selects the game and reveals its Played control without saving anything. You can also open the game’s details. Choose **Played** once to record the play (or **Save draft** in the optional contextual Players form). The Input creates one Play history draft with that game's ID and today's local calendar date. The theme shares its draft reader with the Input, so its visible play count and recent-play status update in this browser. Use **New entry** for an intentional repeat; the Input's completed state prevents a quick second click from accidentally creating the same submission again.

Use **Clear selection** to close the selected-game row when you are finished. Return to **Workbench → Play history** and inspect the new record before publishing. To undo a mistaken play, remove that record through Workbench. The total is derived, so you do not need a decrement button or a second correction to the Games record.

Page links honour Knott's page settings and slugs. The source preview can show a game's detail view before a build; generated pages have clean URLs such as `/games/azul/`. **Entry only** games remain data entries rather than getting their own page.

## 6. Add cover images

In **Workbench → Games → Fields**, add an optional field:

| Control | Value |
| --- | --- |
| Label | `Cover` |
| Field key | `image` |
| Type | **Image** |
| Required | Off |

Save the structure. Switch to **Knots**, open a game and paste a direct image URL into Cover, then Save. You can use the image reference you sourced from BoardGameGeek; use the image's URL, rather than the game's information-page URL.

The theme reads that URL without importing an image into the repository. An absent image or a failed load falls back to the title. The cover keeps its original proportions. A URL stored in a browser draft follows the same publication workflow as other fields.

## 7. Add an ordinary weave to the page

The two mapped weaves are enough for the main experience. To try direct HTML placement, make an optional **Counter** in Loom:

| Control | Value |
| --- | --- |
| Name | `Available games` |
| Type | **Counter** |
| String | **Games** |
| Condition | **Available · is · Yes** |

Save and copy the embed. In the page source, find `data-bg-extra-weaves` and place the copied **section** inside it, using your actual saved ID:

```html
<div data-bg-extra-weaves>
  <section class="knott-weave" data-knott-weave="YOUR-COUNTER-ID"></section>
</div>
```

This theme already loads the weave styles and mounts these sections with its shared draft reader. Omit the additional `embed.js` script from the copied block here; a second loader would give the same section another owner. For an ordinary page outside this theme, use the complete copied embed as described in the [Loom guide](../../../../docs/loom.md).

Edit root `index.html` to place it on the homepage. Edit `fabric/themes/boardgames/index.html` to place it in the source theme preview and generated collection pages. These are separate source files, so change both if you want it in both places. Keep the extra area outside `<!--knott:content-->…<!--/knott:content-->`.

The Counter counts matching game records. It neither increments a field nor counts plays per game. It also retains its own Loom conditions; this extra component does not automatically inherit the catalogue's live controls. A **Filtered list** works the same way: for an optional fixed four-player list, use Available **is** Yes, Minimum players **is at most** 4 and Maximum players **is at least** 4.

## 8. Save, test and publish

Browser Save and filesystem editing are separate. **Publishing is not required for local testing.** The theme includes drafts saved in the same browser and project URL so you can work through the experience before committing. Other browsers receive committed and deployed files.

| Action | What changes |
| --- | --- |
| Preview in Loom | Nothing is saved; inputs are checked or simulated |
| Save in Loom or Workbench | The browser's draft for this project |
| Export drafts, then extract the TAR | Local YAML files on disk |
| Publish | Files in the connected GitHub repository |

Saving a weave does not immediately change `fabric/weaves/saved.yaml` on disk. If it appears only in Loom, **Repository → Export drafts** includes the saved draft version. **View code** contains the embed reference, not the full YAML. Keep the same browser and project URL when comparing Loom and the theme; `/boardgames/` and `/boardgame/` have separate drafts.

### Local development

You can continue testing browser drafts without this step. When you are ready to put saved theme choices, weaves, fields and records into local files, open **Repository → Export drafts**. This downloads `knott-drafts.tar`. Inspect your working tree, then extract it from the project root:

```sh
tar -xf ~/Downloads/knott-drafts.tar
git diff --stat
git diff -- knott.yaml fabric/weaves/saved.yaml data/
npm run check
```

Export does not clear browser drafts. The TAR contains complete changed YAML files, so reconcile any separate edits to those files before extraction. Check that your exported weave IDs match the two values in `settings.js`.

To test real generated detail URLs without changing your existing server, build a separate output and serve it on a spare port:

```sh
npm run publish:site -- --base-url http://localhost:8123/
npm run dev -- --dir dist --port 8123
```

Open `http://localhost:8123/`. This is a separate browser storage location; the build uses files on disk, including the drafts you just exported. Rebuild after source changes. Your normal `http://localhost/boardgames/` server can keep running.

After checking the intended changes:

```sh
git add index.html fabric/themes/boardgames/ knott/tests/boardgames-*.js knott.yaml fabric/weaves/saved.yaml data/
git diff --cached --stat
git commit -m "Add boardgame theme and connect Loom weaves"
git push
```

### Updating only the theme

After applying the 01.4 overlay and cleanup, check the page and commit the changed files and removals. Your existing homepage references remain unchanged:

```sh
npm run check
git diff --stat
git add -A -- fabric/themes/boardgames/ knott/migrations/boardgames-01.4.mjs knott/tests/boardgames-*.js docs/fabric.md docs/README.md
git diff --cached --stat
git commit -m "Organise the boardgame theme and document theming"
git push
```

The source homepage is intentionally preserved by the TAR. Later theme releases supply their asset versions through the included `release.json`. For a Boardgame Shelf repository README, contribution guide and changelog, use the [project document starters](../README.md#repository-documents). Their links are written for the repository root; copy them there when you are ready to replace the Knott starter documents.

### Hosted editing

Commit and deploy theme HTML/CSS/JavaScript through Git. Save and **Publish** configuration, weave and play-history drafts through Workbench on the hosted site. Review its repository and branch as usual. Pull those CMS commits before making your next local source changes; do not force-push over them.

HTML placement and `settings.js` edits are ordinary Git changes. They do not appear in Workbench's YAML draft review. Localhost and the hosted site have separate drafts and connection settings.

## If something is missing

| Symptom | Check |
| --- | --- |
| Played asks for setup | Fill `settings.weaves.played` with the saved Input's actual ID, then reload. |
| A weave cannot be found | Save it in Loom on the same project URL, or publish/export its YAML to the files being served. Keep the manifest's configured weave file. |
| Played reports a configuration problem | Follow the setting named in the message. Use **Input → Button → Add entry**, the mapped Play history String, its Game-reference field from a named **Page value**, and its Date field from **Today**. Check any `settings.fields` overrides against the actual schema. The theme supplies the current game under that saved page-value name. It rejects fixed Game values and Update actions. For the optional contextual Form or Players Page value, see [Play logging](PLAY-LOGGING.md). |
| A weave appears in Loom but not in YAML on disk | It is a browser draft. Save in Loom to test it on this site; export drafts and extract the TAR when you want the local files to change. |
| The browser tab shows `knott:title` markers | Apply the updates in order, use the stable `boot.js` reference above and keep the homepage's plain `<title data-knott-title>` form. |
| Links go to `localhost/fabric/` or `localhost/knott/` | The root homepage must come from **home.html**, not the theme's preview index. Keep its paths relative to the project root and open the project URL with a final slash. |
| Picker has no candidates | Open Filters and check its controls, then check saved Conditions, Availability and any saved shortlist. Clear restrictions you no longer want. |
| Theme registration fails online | Deploy the theme folder before registering it in the hosted Workbench. |
| The old large heading or separate picker remains | Check that the root homepage loads `fabric/themes/boardgames/boot.js` and the updated theme folder includes `release.json`. Hard-refresh the page once. Keep your title in `settings.js`. |
| Appearance has no visible control | Check that the root homepage uses `boot.js`, as introduced in 01.3, and reload. It appears beside Workbench. |
| The theme folder still has the old loose files | Run the 01.4 cleanup after extracting. If it reports edits, reconcile the named files; it will not delete modified copies. |
| A theme update still looks old | Check the served folder and its `fabric/themes/boardgames/release.json`, confirm the homepage loads `boot.js`, then hard-refresh. For a published site, rebuild and deploy the source changes; a host or service worker can have a separate cache. |
| A cover becomes a title | Check the direct image URL and network response. The title is the intended missing-image fallback. |
| Source pages differ from the build | Export or publish drafts, rebuild, and check the correct output URL. `npm run check` uses its own fixtures and does not rebuild your `dist/`. |
| Another browser shows older counts | Publish the play-history draft and allow deployment to finish. A visitor's local Played action stays in their browser. |

[The example recipes](../examples/recipes.yaml) contain the same picker, Played, Counter and four-player list as optional reference configurations. If you use that route, append chosen entries to your existing saved-weave list with unique IDs; do not overwrite other configurations. The Loom route above gives you the full configuration and placement experience.

## Owned expansions (01.5, requires Knott 04.4)

In Games add optional checkbox Expansion (example key `expansion`) and Reference Base game (example `base_game`) targeting Games. Choose Title, condition Expansion is not Yes, and Exclude current knot. For each expansion select its base game, check Expansion, and enable Entry only. Save drafts. In Loom add Expansion is not Yes to your picker (so expansions never skew the draw).

Make a **Filtered list** named Owned expansions, String Games, result label Title. Add Expansion is Yes and Base game is Page value `knotId` (choose Value source → Page value); enable Hide when no results. In Preview values enter a core game ID and Save. Copy the actual saved ID from the embed. Inside `fabric/themes/boardgames/knot.html`, add only the section inside the existing `data-bg-extra-weaves` container, outside generated content:

```html
<section class="knott-weave bg-related-list" data-knott-weave="owned-expansions"></section>
```

Replace the example ID if Loom generated a different one. No extra script or stylesheet is needed. Boardgames supplies `knotId` and `stringId` for the resolved game, including previews with `?game=...` and published custom slugs. The list uses the same draft-aware client as the shelf. No inverse list is stored, and entry-only expansions render as plain labels. A game without expansions hides the list. If the reference fields or String names differ, select your actual fields in Loom rather than changing theme code. No schema or saved weave is automatically installed.


## Native Relations (01.6)

For an intrinsic inverse list such as owned expansions, use the Relation field in Knott 04.7 instead of placing a Filtered list weave. Set Source String to Games, Reference field to Base game, Display field to Title, and optional source condition Expansion is Yes. Use the separate Visibility condition Expansion is not Yes for the current knot. Include the new field in explicitly selected Page fields. Related entry-only knots render as plain text. Remove a duplicate placed weave if you no longer need it. No edits to `settings.js` or `knot.html` are required.


## Direct Push (01.7)

Requires Knott 04.9. In Workbench, connect your repository and enable **Allow direct Push from this website** under Repository. Return to the site in the same tab, or use a remembered connection on this trusted browser. After Played saves an isolated play, select Push to commit that change. The new default Knott toast follows the shelf’s light/dark appearance. Missing credentials, conflicting drafts or a failed request leave your play in browser drafts. Review in Workbench if Push is unavailable or an outcome is uncertain. No new weave, settings change, homepage edit or data migration is required.

# Boardgames 01.8 — Interface refinement

Install Knott 04.9.2 first. Requires Boardgames 01.7. Extract outside the project, preview and apply from its root:

```sh
node ~/Downloads/knott-boardgames-01.8-interface/update.mjs --root "$PWD"
node ~/Downloads/knott-boardgames-01.8-interface/update.mjs --root "$PWD" --apply
npm run check
```

Hard refresh once to replace a cached boot.js. The existing homepage is intentionally preserved. Its head should contain a render-blocking stylesheet link with id `theme-style` pointing to `fabric/themes/boardgames/style.css` and the stable `fabric/themes/boardgames/boot.js` module should remain in the page. If the link points to the old Index theme, correct that single link. Do not copy the starter over authored content. The new loader keeps the existing stylesheet active while the release-specific CSS loads, then starts the application. This avoids replacing the active link before the new sheet has arrived. With a missing/incorrect initial stylesheet, correct styling still depends on the initial link being fixed. No mandatory migration. Native-browser first-paint timing and icons remain local acceptance checks.


## Boardgames 01.9 — Theme performance

Install on Knott 04.10.2 and Boardgames 01.8 using the checked incremental package. Keep your homepage and settings. The shelf may show before the saved picker and Played configuration have finished loading. The prior stylesheet stays applied while the release-specific stylesheet and application load concurrently. See [measuring performance](PERFORMANCE.md) for network and image checks.
