# Boardgames

**Theme 01.3 · for Knott 04.3 · 2026-12-08**

A board-game catalogue with a cover shelf, a compact table, a picker and play logging. A small heading, compact controls and a neutral paper and ink palette leave the colour and space to the game covers.

Start with the [walkthrough](WALKTHROUGH.md). It takes you through installing the theme, making two weaves in Loom and connecting them to the page.

## Update from theme 01.2

From the project root containing `knott.yaml` and `package.json`:

```sh
git status --short
tar -xf ~/Downloads/knott-boardgames-01.3-update.tar
```

The overlay preserves your root homepage and README, `settings.js`, collections and saved weaves. Use the actual download path if it differs.

**Make one final change to the asset references in your root `index.html`.** Replace the old theme script, regardless of its version suffix, with the stable loader. Remove the version query from the theme stylesheet too:

```html
<link id="theme-style" rel="stylesheet" href="fabric/themes/boardgames/style.css">
<script type="module" src="fabric/themes/boardgames/boot.js"></script>
```

Replace the existing lines; do not add a second theme script. Keep your other stylesheets, HTML, title and weave placements. **Do not copy the homepage again for this update.** The supplied theme templates already use these references.

The loader checks the theme's release metadata on each page load and selects the matching script and stylesheet versions. Future theme updates carry that metadata, so the homepage no longer needs a release-number edit. Those old `?v=…` edits changed the asset URL to avoid a browser reusing an earlier cached file; this update makes that step automatic.

Reload in the same browser and project URL that holds your drafts. Use a hard refresh once if the old homepage remains cached. No publishing is required to try the update locally. For a hosted site, commit and deploy the update through your normal workflow.

For the single heading, keep this value in your existing `settings.js` object, retaining its weave IDs and field mappings:

```js
title: 'The boardgame shelf'
```

## Appearance

The compact appearance button beside **Workbench** offers **Automatic**, **Light** and **Dark**. Automatic follows the operating system or browser preference; the theme does not check the time of day. Light and Dark override that preference for the catalogue.

Your choice stays in this browser for this project and applies to its catalogue and game pages. It does not change the Workbench appearance, create a CMS draft or require a Git commit. If browser storage is unavailable, the choice still works for the current page.

## Using the compact layout

Search, **Filters**, **Pick a game**, and the **Shelf / Table** switch share the toolbar. Open Filters for player count, type and Neglected only. A chosen game appears below the toolbar with its Played control; use **Clear selection** to close it.

Shelf cards keep a short name, icon-labelled player and play counts, and a **+** action. The icons have accessible descriptions and tooltips. **+** selects that game for logging; **Played** then saves the play through your connected Input weave. Choosing a game alone does not save anything. Table retains its named columns and horizontal scrolling on small screens.

## First installation

Install theme 01 into Knott **04.3**, then apply the 01.1, 01.2 and 01.3 updates in order. For a dedicated board-game homepage, copy the updated starter from the project root:

```sh
cp fabric/themes/boardgames/home.html index.html
```

This explicit step replaces the homepage in your fork. Review any existing homepage customisations first; retain wanted weave placements in the starter's `data-bg-extra-weaves` area. Copy **`home.html`**, not the theme folder's `index.html`: the latter uses paths for a page three folders below the project root.

Open **Appearance → Website → Add theme**, enter `boardgames`, choose **Add**, then **Save**. In **Publishing**, keep **Games** as the homepage String and enable its pages. Publish the configuration through your usual workflow. On the hosted Workbench, deploy the theme files before registering their folder.

Your existing server works. At `http://localhost/boardgames/`, the theme preview is `/boardgames/fabric/themes/boardgames/` and Workbench is `/boardgames/knott/`. Use your actual folder name and retain the final slash.

## Connect the weaves

`settings.js` connects two saved weave IDs:

| Setting | Loom configuration | Placement |
| --- | --- | --- |
| `weaves.picker` | Randomiser using Games | The main picker, combined with the theme's live filters |
| `weaves.played` | Input → Button → Play history → Add entry | The current game's Played control |

The default picker ID is the starter's `available-game-picker`. The Played ID starts empty so you can create it in Loom. Use the actual IDs from **Copy embed**; weave names and IDs are separate.

For Played, set **Game → Page value** and give it a name such as `gameId`; set **Date → Today**. The theme reads that saved page-value name and supplies the selected game's ID. A fixed Game value or an Update action will be rejected with a specific correction, rather than silently changed.

All theme components use the same browser-draft reader. A Played action immediately updates local counts and recent-play status. Publish those drafts from Workbench on the same site to update other browsers. No token belongs in the theme.

## Save locally or publish

**You do not need to publish to test on localhost.** Save in Loom or Workbench, then use the theme in the same browser and project folder.

| Action | Result |
| --- | --- |
| Preview in Loom | Checks or simulates the action; does not write a record |
| Save in Loom or Workbench | Keeps a draft in this browser for this project |
| Repository → Export drafts | Downloads the changed YAML files; inspect and extract the TAR to update local files |
| Publish | Commits the reviewed drafts to the connected GitHub repository |

A weave can appear in Loom while `fabric/weaves/saved.yaml` on disk still contains the older version. Export drafts to inspect its current YAML. **View code** shows its embed reference, not the full configuration. Localhost, a hosted site and differently named project folders each have separate browser drafts.

## Data

The starter's Games and Play history schemas are sufficient. Games use `title`, `min_players`, `max_players`, `categories`, `available` and `notes`; Play history uses `game_id` and `date`. An optional Games **Image** field with key `image` supplies a cover URL. Missing or failed images show the game's title.

Games and Play history are **Strings**; each game or play record is a **knot**. The starter's `game_id` is simply the stored key of a reference field on a play record. Its Input page value, `gameId`, is a separate name supplied by the page. Neither name is reserved by Knott.

### Map your own fields

The board-game interpretation belongs to this theme. `settings.games` and `settings.plays` choose the Strings; optional `settings.fields` maps their fields to the roles the theme needs. These are the defaults:

```js
fields: {
  games: {
    title: 'title',
    minPlayers: 'min_players',
    maxPlayers: 'max_players',
    categories: 'categories',
    available: 'available',
    image: 'image'
  },
  plays: { game: 'game_id', date: 'date' }
}
```

Add only the mappings you want to change inside the existing settings object; omitted roles keep their defaults. For example, `fields: { plays: { game: 'game', date: 'played_on' } }` uses those fields in your Play history schema. The fields must already exist with suitable types: Game is a reference to your Games String and Date is a date field. Mapping selects existing fields; it does not rename schemas or records. Configure the weave against those same fields. The [walkthrough](WALKTHROUGH.md#4-make-the-played-button) shows the matching Input values.

Play counts come from Play history. **Neglected** means absent from the latest five recorded plays; never-played games are eligible too. Records are ordered by date, with later array positions first when dates match. Change `recentPlays` in `settings.js` if you want a different window. No separate play-count field is required.

## Files

| File | Purpose |
| --- | --- |
| `home.html` | Starter to copy to the root homepage |
| `index.html` | Theme preview and generated collection template |
| `knot.html` | Generated game detail template |
| `style.css` | Theme typography, colours, layout and weave styling |
| `settings.js` | Title, String keys, optional field mappings, recent-play window and saved weave IDs |
| `boot.js`, `release.json` | Stable entry point and the asset version supplied by each release |
| `app.js`, `model.js`, `fields.js` | Page interactions, derived catalogue data and field mappings |
| `appearance.js` | Browser-local Automatic, Light and Dark choices |
| `layout.js`, `icons.js` | Compact homepage layout and small local outline icons |
| `recipes.yaml` | Reference configurations; nothing is installed automatically |
| `WALKTHROUGH.md` | Loom, placement, testing and publishing steps |

The theme uses Knott's existing data, routes and weave runtime. The publisher supports an opted-in `<title data-knott-title>` element, keeping source titles readable and generated game titles specific to each page. Existing title slots remain supported. This update leaves the Workbench and data format unchanged.

The root homepage is still a separate source file; selecting a theme supplies collection/detail templates and website styles without replacing that homepage HTML.

See [Knott's theme guide](../../../docs/fabric.md) and [Loom](../../../docs/loom.md) for the underlying contracts. The project's [MIT licence](../../../LICENSE) applies.

## Verification

The 01.3 release passes 387 automated checks and an isolated eight-page publication build.

`npm run check` runs the project tests and its isolated publication build. The theme's focused checks cover appearance preferences, release-based asset loading, the five-play rule, accessible compact controls, earlier-homepage adaptation, filters, safe covers/details, source and published titles, actual Input draft writes and repeat protection, saved page-value names, field mappings, setup diagnostics, optional shared-reader weaves, clean routes, Entry only records and project-relative assets.

To run just the theme checks from the project root:

```sh
node --test knott/tests/boardgames-*.test.js
```

Controller checks use a DOM harness; image load/error events are simulated. Full browser layout, native touch/keyboard behaviour and a live GitHub deployment still need the local walkthrough check. Published pages retain their generated list/details when JavaScript is unavailable.

## Commit this update

After completing the one-time homepage change and checking the page:

```sh
npm run check
git diff --stat
git add index.html fabric/themes/boardgames/ knott/tests/boardgames-*.js
git diff --cached --stat
git commit -m "Add boardgame appearance choices and automatic asset versions"
git push
```

Review the staged changes before committing. HTML, CSS and JavaScript updates follow Git; the Workbench's Publish action reviews YAML drafts. Future theme updates keep the same homepage loader reference.
