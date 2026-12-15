# Boardgames theme

**01.10.1 · Knott 04.12.3 · 2026-12-14**

The website theme for **Boardgame Shelf**: a compact cover shelf and table, a game picker, play logging and light/dark appearance. Knott supplies the collections, browser drafts and reusable weaves.

Use the [walkthrough](docs/WALKTHROUGH.md) to connect your collection and Loom weaves. Use [Knott’s theming guide](../../../docs/fabric.md) to understand or adapt the theme. Changes are recorded in the [theme changelog](docs/CHANGELOG.md).

## Contextual play logging (01.10.1)

Keep the existing Played Button or enable a Players form through Loom. See [Play logging](docs/PLAY-LOGGING.md) for setup, optional field mapping, validation and recent play history. Existing Play history records need no migration.

## Connected catalogue (01.10)

The catalogue, optional Filter Weave, picker and connected extra Weaves share a named Thread. See the [Connected catalogue guide](docs/CONNECTED-WEAVES.md) for setup, duration role mapping, sorting and multiple random results. The update preserves the existing homepage, settings and data.

## Theme performance (01.9)

The shelf renders its essential data before optional picker and Played controls finish. The stable loader retains the original stylesheet while release-specific CSS and JavaScript load together. See [performance testing](docs/PERFORMANCE.md). Keep your existing homepage and settings.

## Native expansion lists (01.6)

After installing Knott 04.7 and Boardgames 01.6, add a Relation field in Games, using Games as the source and your Base game Reference as the incoming field. Choose Title, filter Expansion is Yes, and optionally set Visibility to Expansion is not Yes. If using explicit Page fields, include the Relation. The detail renderer reads this relation automatically, including entry-only knots, without changing the theme settings or adding an embed. Remove any duplicate manually placed list weave. The optional per-knot presentation checkbox only hides the list; it does not break the relationship.

## Folder map

| Location | What belongs here |
| --- | --- |
| `index.html`, `knot.html` | Collection and individual-game templates required by Knott |
| `style.css` | The website’s typography, layout and colour |
| `settings.js` | Your title, String names, field mappings and saved weave IDs |
| `boot.js`, `app.js`, `release.json` | Stable loading entry points and the release version |
| `assets/` | The page controller, data interpretation, layout, icons and appearance code |
| `examples/` | A root-homepage starter, weave recipes and repository-document starters |
| `docs/` | The setup walkthrough and theme changelog |

Only `index.html`, `knot.html` and `style.css` are required by Knott. The rest is this theme’s organisation. The root `app.js` is a small entry module: keeping its URL lets the existing loader reach the reorganised code, including browsers with the 01.3 loader cached.

## Update from theme 01.3

From your project root containing `knott.yaml` and `package.json`, review any source edits and extract the update:

```sh
git status --short
tar -xf ~/Downloads/knott-boardgames-01.4-update.tar
node knott/migrations/boardgames-01.4.mjs
node knott/migrations/boardgames-01.4.mjs --apply
npm run check
```

Use your actual download path. The first migration command previews the cleanup; `--apply` removes the old copies of the relocated files. TAR extraction alone cannot remove them. The command checks the installed destinations and the original files before removing anything, and is safe to run again.

If it reports an edited old file, it leaves the old files in place. Compare that file with its new location, carry across wanted edits and remove the reviewed old copy yourself. Rerun the command to finish. Review edits to files replaced by the archive before extraction, as with earlier updates.

**Keep your existing homepage and asset references.** The 01.3 `boot.js` and stylesheet paths still work; there is no new HTML version edit. Your root README, contribution guide, changelog, settings, schemas, records and saved weaves are not replaced. Browser drafts retain the same project URL and storage keys.

Reload your usual page. Local testing does not require Publish. For a hosted site, commit and deploy the changed source files through your normal workflow.

## First installation

Install theme 01 into Knott 04.3, apply the updates through 01.4 in order, then run the cleanup above. The collection preview is at `fabric/themes/boardgames/` under your project URL.

For a dedicated homepage, copy the starter **once**, from the project root:

```sh
cp fabric/themes/boardgames/examples/home.html index.html
```

This intentionally replaces the homepage. The starter’s paths are written for its destination at the project root; it is not a nested preview. Do not copy the theme’s collection `index.html` to the project root. Existing Boardgames homepages do not need this step.

In **Appearance → Website → Add theme**, register `boardgames`, then Save. In Publishing, choose the Games String and enable its pages. Hosted Workbench can register the folder only after the theme files have been deployed. See the [walkthrough](docs/WALKTHROUGH.md#1-install-in-your-fork) for the full sequence.

## Connect your collection

Keep your configuration in `settings.js`. The archive deliberately leaves this file in place. The usual title is `The boardgame shelf`; `games` and `plays` select the two Strings, and `recentPlays: 5` marks a game as neglected when it is absent from the latest five play events.

| Setting | Saved weave |
| --- | --- |
| `weaves.filters` | Optional Filter using Games and the theme Thread (`shelf` by default) |
| `weaves.picker` | A Randomiser using Games |
| `weaves.played` | Input → Button → Add entry, or Form → Add knot with Players only |

Copy the saved IDs from Loom’s embed code. For Played, bind the Game reference to a named Page value and Date to Today. The theme supplies the current game using that saved page-value name. Choosing a game does not write a play; pressing its Played input does.

### Map your own fields

These are the default roles, shown as an optional `fields` member inside the settings object:

```js
fields: {
  games: {
    title: 'title',
    minPlayers: 'min_players',
    maxPlayers: 'max_players',
    categories: 'categories',
    available: 'available',
    image: 'image',
    duration: 'playing_time',
    minDuration: 'min_time',
    maxDuration: 'max_time'
  },
  plays: { game: 'game_id', date: 'date', players: 'players' }
}
```

Override only the roles you need. Mapping chooses existing fields; it does not rename your records or schemas. For example, `fields: { plays: { game: 'game', date: 'played_on' } }` uses those fields in your Play history String. Configure the Input against the same fields. `game_id` is the starter’s reference-field name, not a reserved Knott key.

## Repository documents

The files in `examples/project/` are written for the **Boardgame Shelf repository**, with Knott credited as its CMS. Their relative links assume that they are copied to the repository root.

When you are ready to replace the Knott starter’s front-page documents:

```sh
cp fabric/themes/boardgames/examples/project/README.md README.md
cp fabric/themes/boardgames/examples/project/CONTRIBUTING.md CONTRIBUTING.md
cp fabric/themes/boardgames/examples/project/CHANGELOG.md CHANGELOG.md
```

Review these replacements alongside your existing prose. Keep the existing `LICENSE` and `THIRD_PARTY_NOTICES.md`: their attribution remains applicable. The theme’s own README stays here as its technical entry guide.

## Save, test and publish

Save in Workbench or Loom to keep a browser draft. Export drafts to put changed YAML on local disk; Publish commits reviewed YAML to GitHub. HTML, CSS, JavaScript and these documentation changes are ordinary Git changes. The walkthrough covers local and hosted testing, extra weave placements and troubleshooting.

Run the focused theme checks with:

```sh
node --test knott/tests/boardgames-*.test.js
```

Use `npm run check` for the full isolated check. It does not overwrite your collection or existing build output. Inspect the page in your browser as well: shelf/table views, narrow widths, both colour modes, appearance persistence and one Played action.

To commit the reorganisation, including removal of the old files:

```sh
git diff --stat
git add -A -- fabric/themes/boardgames/ knott/migrations/boardgames-01.4.mjs knott/tests/boardgames-*.js docs/fabric.md docs/README.md
git diff --cached --stat
git commit -m "Organise the boardgame theme and document theming"
git push
```

If you copied the repository documents, also stage `README.md`, `CONTRIBUTING.md` and `CHANGELOG.md` before committing. Pull any separate CMS commits before pushing; retain local edits when reconciling them. Reverting this update’s commit restores the old structure without changing your collection or browser drafts.

## Owned expansions (01.5, requires Knott 04.4)

In Games add optional checkbox Expansion (example key `expansion`) and Reference Base game (example `base_game`) targeting Games. Choose Title, condition Expansion is not Yes, and Exclude current knot. For each expansion select its base game, check Expansion, and enable Entry only. Save drafts. In Loom add Expansion is not Yes to your picker (so expansions never skew the draw).

Make a **Filtered list** named Owned expansions, String Games, result label Title. Add Expansion is Yes and Base game is Page value `knotId` (choose Value source → Page value); enable Hide when no results. In Preview values enter a core game ID and Save. Copy the actual saved ID from the embed. Inside `fabric/themes/boardgames/knot.html`, add only the section inside the existing `data-bg-extra-weaves` container, outside generated content:

```html
<section class="knott-weave bg-related-list" data-knott-weave="owned-expansions"></section>
```

Replace the example ID if Loom generated a different one. No extra script or stylesheet is needed. Boardgames supplies `knotId` and `stringId` for the resolved game, including previews with `?game=...` and published custom slugs. The list uses the same draft-aware client as the shelf. No inverse list is stored, and entry-only expansions render as plain labels. A game without expansions hides the list. If the reference fields or String names differ, select your actual fields in Loom rather than changing theme code. No schema or saved weave is automatically installed.


## Direct Push (01.7)

Requires Knott 04.9. In Workbench, connect your repository and enable **Allow direct Push from this website** under Repository. Return to the site in the same tab, or use a remembered connection on this trusted browser. After Played saves an isolated play, select Push to commit that change. The new default Knott toast follows the shelf’s light/dark appearance. Missing credentials, conflicting drafts or a failed request leave your play in browser drafts. Review in Workbench if Push is unavailable or an outcome is uncertain. No new weave, settings change, homepage edit or data migration is required.

### 01.8 interface refinement

The Workbench link is an icon-only wrench with an accessible name. The Push cloud icon is self-contained in the theme CSS. A render-blocking initial theme stylesheet remains active until the release-specific stylesheet loads; the application starts afterward. Existing root homepages retain their stable paths; refresh once after installing. Check that your root `#theme-style` points at `fabric/themes/boardgames/style.css`, not the Index theme.

## Theme configuration (01.11.1)

With Knott 04.13, select Boardgame Shelf in Appearance → Website. Theme settings and Field roles are optional project overrides. Existing settings.js remains authoritative where no override exists. Save and refresh the source preview, then Publish. The catalogue Thread appears in Loom for the configured Games String. See [Theme configuration](docs/THEME-CONTRACT.md).
