# Weaves with inputs and navigation

Loom configures Randomisers, Filtered lists, Counters and Input controls. Use [Input](loom.md#input-forms) to add or update browser drafts through a form, button, number entry, text area or toggle without writing JavaScript. This guide covers custom interactions and a navigation component using ordinary HTML and the same data API.

## What is already possible

| Use | Existing route |
| --- | --- |
| Play history | Add records to **Play history** in Workbench. Each links a game, date and player count. |
| One game's play count | Make a Counter from Play history, with Game **is** that game. |
| Counts and last-played dates across the collection | Read Games and Play history together in JavaScript. The board-game example already does this. |
| Favour fewer recorded plays | Use the [less-played recipe](weave-recipes.md#favour-less-played-games), which passes a weight function to `randomPick`. |
| Favour games not played recently | The earlier board-game example weights candidates by time since their last recorded play. |
| Player-count/category inputs | The board-game example already has these controls. The [player-count recipe](weave-recipes.md#choose-the-player-count) shows a smaller published-only component. |
| Record a play | Create an **Input → Form → Add knot** on Play history, or use a [Played button](weave-recipes.md#played-button) with the game's ID supplied by the page. Both stage a local draft. Publish it from Workbench. |
| Adjust or enter a number | Use an Input Button with **Adjust number** and Step `1` or `-1`, or a Number control for explicit entry. See [number recipes](weave-recipes.md#number-adjustment-buttons). |
| Edit notes or a true/false field | Use a Text area or Toggle with a fixed entry, chooser or page value. See [compact controls](weave-recipes.md#compact-notes-and-availability). |
| Navbar | Store link records in a String and render their explicit URLs with a small module, as below. |

Open `/fabric/examples/boardgames/` to inspect the earlier application. It retains its earlier visual design. The current CMS can supply the same data and operations to a different theme.

Two input behaviours matter: a filter changes what the page shows; a write action stages data. Standard Randomiser, Filtered list and Counter embeds read published files. Input controls and the custom editing example below stage drafts for their current browser. A custom page can use [one draft-aware client](api.md#input-controls-and-related-counts) for an Input and related counts when immediate local feedback is needed. Arbitrary public submissions to a shared repository are not provided by this setup.

## A navbar from a String

If every navigation item is a published knot page, an existing Filtered list can supply those links inside a `nav` element, with the theme styling the component. The following pattern covers a general menu with Home, collection pages and external destinations.

Use **Navigation** as a collection of link records. The navbar reads each record's `url`; a built-in Filtered list instead links to each knot's own page. Changing a saved weave's result label to a URL field does not change that distinction.

Create a String with the ID `navigation`, or add this definition under the existing `strings` mapping in `knott.yaml`. Keep the other String definitions:

```yaml
strings:
  navigation:
    label: Navigation
    publish:
      enabled: false
    schema: data/schemas/navigation.yaml
    data: data/strings/navigation.yaml
```

Save this schema as `data/schemas/navigation.yaml`:

```yaml
presentation:
  primary: label
  secondary: [url, order]
fields:
  - name: label
    label: Label
    type: text
    required: true
  - name: url
    label: URL
    type: url
    required: true
  - name: order
    label: Order
    type: number
    default: 0
  - name: enabled
    label: Enabled
    type: boolean
    default: true
```

Save the records as `data/strings/navigation.yaml`:

```yaml
- id: home
  label: Home
  url: index.html
  order: 10
  enabled: true
  entryOnly: true
- id: games
  label: Games
  url: games/
  order: 20
  enabled: true
  entryOnly: true
- id: example
  label: Elsewhere
  url: https://example.org/
  order: 30
  enabled: true
  entryOnly: true
```

These records need no pages of their own. Pages is disabled for the String, and Entry only also protects each record if Pages is later enabled. Their explicit destination URLs still work. Use `index.html` for Home and project-relative paths such as `games/` for local destinations; the module adds the site's project prefix. Navigation follows Order, keeping source order for ties.

Place this HTML in the source homepage, outside the generated content region:

```html
<nav id="site-navigation" aria-label="Main"></nav>
<script type="module" src="./fabric/site-navigation.js"></script>
```

Create `fabric/site-navigation.js`:

```js
import { createKnott } from '../knott/core/knott.js';
import { resolveContentURL } from '../knott/core/content.js';

const knott = createKnott({ storage: null });
const nav = document.getElementById('site-navigation');
const basePath = new URL('../', import.meta.url).pathname;
const pagePath = path => path.replace(/index\.html$/, '').replace(/\/$/, '') || '/';
const position = item => Number.isFinite(item.order) ? item.order : 0;

try {
  const records = await knott.get('navigation');
  const links = [];
  for (const item of records.filter(item => item.enabled !== false)
    .sort((a, b) => position(a) - position(b))) {
    const href = resolveContentURL(item.url, { basePath });
    if (!href || typeof item.label !== 'string' || !item.label.trim()) continue;
    const target = new URL(href, location.href);
    if (!['http:', 'https:'].includes(target.protocol)) continue;
    const link = document.createElement('a');
    link.textContent = item.label;
    link.href = href;
    if (target.origin === location.origin && !target.search && !target.hash
      && pagePath(target.pathname) === pagePath(location.pathname)) {
      link.setAttribute('aria-current', 'page');
    }
    links.push(link);
  }
  nav.replaceChildren(...links);
} catch {
  nav.textContent = 'Navigation unavailable.';
}
```

Add a small rule to your theme stylesheet; adjust it as needed:

```css
#site-navigation { display:flex; flex-wrap:wrap; gap:1rem; padding-block:.75rem; border-bottom:1px solid currentColor; }
#site-navigation a { color:inherit; text-underline-offset:3px; }
#site-navigation a[aria-current="page"] { font-weight:700; }
```

For a theme template inside `fabric/themes/index/`, use `../../../fabric/site-navigation.js` in the HTML. The imports stay unchanged because the module stays in `fabric/`. Publishing rebases the script's source path. The module derives the site root from its own location, so `/collection/games/` works on a project site as well as `/games/` on a domain root.

Commit the schema, data, module and HTML through Git for the initial setup. After that, edit the link records in Workbench and **Save → Publish**. This example reads published data once per page load, ignores browser drafts, and marks exact matching pages with `aria-current`. It does not automatically mark parent sections when visiting a child page. HTTP(S) and safe project-relative destinations are supported; labels are inserted as text. The navbar is rendered in the browser; the publisher copies this module without pre-rendering its links. No token belongs in this module.

## An owner form that records a play

The supplied board-game example already offers this action. The following smaller form shows the same write API with explicit game, date and player inputs. Place it on a page you use for editing your collection, served from the same project URL as Workbench:

```html
<form id="play-form">
  <label for="play-game">Game</label>
  <select id="play-game" required></select>
  <label for="play-date">Date</label>
  <input id="play-date" type="date" required>
  <label for="play-players">Players</label>
  <input id="play-players" type="number" min="1" step="1" value="2" required>
  <button id="play-save" type="submit" disabled>Record a play</button>
  <p id="play-status" role="status"></p>
</form>
<script type="module" src="./fabric/log-play.js"></script>
```

Create `fabric/log-play.js`:

```js
import { knott } from '../knott/core/knott.js';

const form = document.getElementById('play-form');
const game = document.getElementById('play-game');
const date = document.getElementById('play-date');
const players = document.getElementById('play-players');
const save = document.getElementById('play-save');
const status = document.getElementById('play-status');
let busy = false, recorded = false, ready = false;

const today = new Date();
date.value = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

try {
  const games = await knott.get('games');
  for (const item of games) {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = item.title ?? item.id;
    game.append(option);
  }
  ready = games.length > 0 && knott.status().storageAvailable;
  save.disabled = !ready;
  if (!knott.status().storageAvailable) status.textContent = 'Browser draft storage is unavailable. Record this play in Workbench instead.';
  else if (!games.length) status.textContent = 'Add a game in Workbench first.';
} catch {
  status.textContent = 'Unable to load games.';
}

form.addEventListener('input', () => {
  if (!busy) { recorded = false; save.disabled = !ready; }
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!ready || busy || recorded || !form.reportValidity()) return;
  const count = Number(players.value);
  if (!Number.isSafeInteger(count) || count < 1) {
    status.textContent = 'Use a whole player count of at least one.';
    return;
  }
  const controls = [game, date, players];
  busy = true; save.disabled = true;
  controls.forEach(control => { control.disabled = true; });
  try {
    await knott.add('plays', { game_id: game.value, date: date.value, players: count });
    recorded = true;
    status.textContent = 'Play saved as a browser draft. Publish it from Workbench.';
  } catch (error) {
    status.textContent = `Could not record the play: ${error.message}`;
  } finally {
    busy = false;
    controls.forEach(control => { control.disabled = false; });
    save.disabled = recorded || !ready;
  }
});
```

The initial date uses the browser's local calendar date. The form checks required inputs and a whole positive player count; the core validates the date and game reference again before staging a change. After a successful save, changing an input enables another record. Choosing a game in a randomiser still does not itself mean that game has been played.

Open Workbench from the **same browser and project URL**, review the Play history draft, then Publish. A local server and the hosted site have separate browser drafts. This small form requires working browser draft storage so its saved record can reach Workbench. If storage is unavailable, use the normal Play history editor, which has export and publishing controls within the same page.

There is no automatic Git write in this example. A visitor using the same public form would create a draft only in their own browser; they do not gain your repository connection or publish into your collection. Shared public submissions would need a separate submission mechanism. For an editing page used by you, the existing draft-and-publish workflow is sufficient.
