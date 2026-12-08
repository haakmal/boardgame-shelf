# Weave recipes

Create a recipe in Loom, choose its source and settings, then place its embed in your HTML. The YAML examples show the same configurations and can also be copied into a file. These examples use the supplied Games and Play history data. Picking or filtering reads records; Input controls create or update browser drafts.

For owner play logging and navigation from a String, see [Weave patterns](weave-patterns.md). It also distinguishes visitor controls from the fixed conditions configured in Loom.

| Use | Recipe |
| --- | --- |
| Show a matching list | [Four-player strategy games](#four-player-strategy-games) |
| Show a total | [Count available games](#count-available-games) |
| Pick from selected records | [Choose from a shortlist](#choose-from-a-shortlist) |
| Find incomplete entries | [Games without notes](#games-without-notes) |
| Select a date range | [Plays in a month](#plays-in-a-month) |
| Log a play from the website | [Record a play](#record-a-play) |
| Record a play with a contextual button | [Played button](#played-button) |
| Update selected fields | [Edit notes and availability](#edit-notes-and-availability) |
| Increase or decrease a numeric field | [Number adjustment buttons](#number-adjustment-buttons) |
| Edit one number directly | [Number entry](#number-entry) |
| Edit notes or availability as separate controls | [Compact notes and availability](#compact-notes-and-availability) |
| Let a visitor change the filter | [Choose the player count](#choose-the-player-count) |
| Use play history in a picker | [Favour less-played games](#favour-less-played-games) |

## Use a saved recipe

The list, count, shortlist and Input recipes are saved configurations. Their settings remain fixed until you edit the weave; named page values can supply a different entry at each placement. A **Filtered list** displays matching records; it does not add search boxes or dropdowns to the website. The player-count recipe below shows how to add those controls.

1. In Loom, choose **New weave**, give it a **Name**, choose its **Type**, and select its **String**.
2. Add the recipe's **Conditions**, using the field labels shown by that String.
3. Try the preview, then **Save**. Use **Copy embed**, place the complete block in your source HTML, and commit the HTML.
4. **Publish** the saved configuration. Reload the website after deployment.

| Recipe YAML | Loom control |
| --- | --- |
| `name` | Name |
| `type: randomiser` / `filter` / `counter` / `form` | Type: Randomiser / Filtered list / Counter / Input |
| `source` | String |
| `filters` | Conditions: field, comparison and value |
| `buttonLabel` | Button text for Randomisers or compact Input controls; full forms keep their standard labels |
| `selectedIds` | Selection and labels → Knots → Choose knots |
| `display` | Selection and labels → Result label |
| `control` | Input → Control: Form, Button, Number, Text area or Toggle |
| `mode: create` / `update` | Form → Add knot / Update knot; Button → Add entry / Adjust number |
| `fields` | Form → Fields, or one compatible Field for a compact update |
| `targetId` | Fixed knot for an update; omit to offer a choice |
| `targetContext` | Use a page value → Page value name for the update ID |
| `values` | Values supplied when adding an entry |
| `step` | Button → Adjust number → Step, such as `1` or `-1` |

Type selects the output; Conditions select the records. **Selection and labels** optionally narrows those records to a shortlist and changes their displayed field. Switching Type retains the other settings and saved ID. Save and Publish the change to update an existing embed without replacing its HTML. YAML remains an optional way to edit the same configuration.

### Optional YAML

Publish or export any existing browser draft of the weave file before editing it elsewhere. If you publish from the browser, pull that Git commit before making local edits.

1. Open the file named by `weaves` in `knott.yaml`, normally `fabric/weaves/saved.yaml`.
2. Append a recipe as a new list item, keeping the existing items. Give it a unique `id`. If the file is only `[]`, replace that empty list with the recipe.
3. Commit the YAML and let the site deploy. Reload Loom, choose the saved weave, and preview it.
4. Use **Copy embed**, place the complete block in your source HTML, then commit the HTML.

### Place the weave

The path in **View code** is relative to the HTML source file:

| Where you paste it | Path to site root |
| --- | --- |
| Root `index.html` | `./` |
| `fabric/themes/index/index.html` | `../../../` |
| `fabric/themes/index/knot.html` | `../../../` |

The root file is the homepage. The theme files supply the Index preview and generated collection or entry pages when Index is the selected theme. Keep embeds outside `<!--knott:content-->…<!--/knott:content-->`, or outside `{{content}}` in an entry template. See [Loom](loom.md#place-it-in-html) for placement and publishing.

For example, this complete block places the first YAML recipe on the root homepage. For a weave created in Loom, use its copied embed so the ID matches the one Loom assigned:

```html
<link rel="stylesheet" href="./fabric/weaves/style.css">
<section class="knott-weave" data-knott-weave="four-player-strategy"></section>
<script type="module" src="./fabric/weaves/embed.js"></script>
```

Change both asset prefixes to `../../../` for the Index theme template. Several saved sections can share one stylesheet and one loader on a page. Save and Publish later configuration changes from Loom; the website reads published YAML, while Loom can preview saved browser drafts. HTML edits are ordinary Git changes and do not appear in the CMS's pending YAML review.

## Four-player strategy games

**Result:** a list of available Strategy games whose player range includes four. The supplied data returns Azul and Root. Remove the last condition to list all six games that support four players.

In Loom, choose **Filtered list** and **Games**. Add Available **is** Yes, Minimum players **is at most** 4, Maximum players **is at least** 4, and Categories **contains** Strategy.

```yaml
- id: four-player-strategy
  name: Strategy games for four
  type: filter
  source: games
  filters:
    - field: available
      operator: eq
      value: true
    - field: min_players
      operator: lte
      value: 4
    - field: max_players
      operator: gte
      value: 4
    - field: categories
      operator: contains
      value: Strategy
```

Every condition must match. In YAML, use the field keys from the schema, such as `min_players`, rather than their labels. To support a different group size, change both numeric values. `contains` matches a whole category, ignoring case.

## Count available games

**Result:** the number of matching records: six in the supplied data. A counter counts records; it does not add up a numeric field.

In Loom, choose **Counter** and **Games**, then add Available **is** Yes.

```yaml
- id: available-total
  name: Available games
  type: counter
  source: games
  filters:
    - field: available
      operator: eq
      value: true
```

Use the same conditions as a filtered list if the count should describe that list. With `filters: []`, it counts every record in the source.

## Choose from a shortlist

**Result:** a button that picks Azul or Root with equal probability, provided the selected game is available.

In Loom, choose **Randomiser** and **Games**, then add Available **is** Yes. Open **Selection and labels**, set **Knots → Choose knots**, and check Azul and Root. Search can help find them without changing the checklist's existing selections. Set the Button text to **Pick a game**, try the preview and Save.

```yaml
- id: shortlist-picker
  name: Tonight's shortlist
  type: randomiser
  source: games
  selectedIds:
    - azul
    - root
  filters:
    - field: available
      operator: eq
      value: true
  buttonLabel: Pick a game
```

The YAML stores stable record IDs, not titles or page slugs. `selectedIds` and conditions apply together. Missing or empty `selectedIds` permits every matching record; an empty list does not mean “show none”. Loom requires at least one choice in **Choose knots** mode. **Clear selection** or **All matching knots** removes the shortlist while retaining conditions. Each click is an independent pick, so repeats are possible. Picking does not record a play.

## Games without notes

**Result:** a list of records needing notes. All six supplied games initially match.

In Loom, choose **Filtered list** and **Games**, then add Notes **is empty**.

```yaml
- id: games-without-notes
  name: Games without notes
  type: filter
  source: games
  filters:
    - field: notes
      operator: empty
```

`empty` needs no `value`. It matches a missing field, `null`, an empty string or an empty list. Zero, `false` and whitespace-only text are not empty. Change it to `filled` to show records that have a value. This is a useful Loom preview or personal page; publishing it makes the list visible to visitors too.

## Plays in a month

**Result:** Play history entries in December 2026. The sample data returns one record. Choose **Counter** instead for a monthly total.

In Loom, choose **Filtered list** and **Play history**. Add Date **is at least** 2026-12-01 and Date **is less than** 2027-01-01. Open **Selection and labels** and choose **Date** as the Result label. The YAML below expresses the same override as `display: date`. Choose **String default** to follow the String's primary field instead.

```yaml
- id: december-plays
  name: Plays in December
  type: filter
  source: plays
  display: date
  filters:
    - field: date
      operator: gte
      value: "2026-12-01"
    - field: date
      operator: lt
      value: "2027-01-01"
```

Use quoted `YYYY-MM-DD` dates. This is a fixed date window; it does not advance automatically each month. For another collection, change `source` and use its actual date field.

## Record a play

**Result:** a form with Game, Date and Players. Saving creates one Play history draft.

In Loom, choose **Input**, **Play history**, **Control → Form**, then **Add knot**. Keep Game, Date and Players selected. Try **Check input** in Preview; it validates without recording a play.

```yaml
- id: log-a-play
  name: Log a play
  type: form
  source: plays
  mode: create
  fields:
    - game_id
    - date
    - players
```

The Game reference shows game titles while storing their stable IDs. Date is a calendar date and Players is a number. The form respects required fields and numeric limits from your Play history schema. It does not record a play merely because someone clicks a Randomiser.

Save and publish the weave configuration, then place its copied embed in your HTML. On the website, fill out the form and choose **Save draft**. Open Workbench on the same browser and project URL to see the new Play history record, review the draft and Publish. Choose **New entry** to log another play. Published Counters and pickers include the new record after publication and reload.

This is a local editing form. A visitor's draft stays in that visitor's browser; it is not sent to your repository. The embed contains no repository credentials.

## Played button

**Result:** a button creates one Play history entry for the game supplied by the surrounding page, using today's local date.

In Loom, choose **Input → Button**, **Play history** and **Add entry**. Set Button text to Played. In **Values**, select Field **Game**, choose **Add value**, then set its Value source to **Page value** with name `gameId`. Add Date the same way and choose **Today**. Players is optional in the sample schema; add a fixed number or a second page value if the page provides it.

```yaml
- id: played
  name: Record a play
  type: form
  control: button
  source: plays
  mode: create
  buttonLabel: Played
  values:
    game_id: {context: gameId}
    date: {preset: today}
```

Enter `azul` for `gameId` in **Preview values** to try it. Preview creates no play. Those values are temporary and do not become part of the copied embed.

For a fixed Azul placement on the root homepage, use the following. This assumes the YAML ID `played`; if you created the weave in Loom, keep the ID from **Copy embed** and add the context attribute to its section.

```html
<link rel="stylesheet" href="./fabric/weaves/style.css">
<section class="knott-weave" data-knott-weave="played"
  data-knott-context='{"gameId":"azul"}'></section>
<script type="module" src="./fabric/weaves/embed.js"></script>
```

Use another game's stable ID in another section. A theme rendering game tiles can supply that value in its HTML or pass `context: {gameId: game.id}` to `mountWeave()`. One saved weave serves every placement. Change both asset prefixes when placing the code in a theme template. A copied fixed value stays fixed: the publisher does not infer the current game from a URL or replace a literal `azul` automatically.

On the website, Played adds a browser draft. Use **New entry** for an intentional repeat, or review and publish through Workbench. The count is derived from history; this button does not mutate a separate total. For an immediate local count beside it, use the [shared-reader example](api.md#input-controls-and-related-counts).

## Edit notes and availability

**Result:** choose a game, then edit its Notes and Available fields without exposing the rest of the record.

In Loom, choose **Input**, **Games**, **Control → Form**, then **Update knot**. Leave the target as a choice and select Notes and Available under Fields.

```yaml
- id: edit-a-game
  name: Game notes
  type: form
  source: games
  mode: update
  fields:
    - notes
    - available
```

To always edit Azul instead, select it as the fixed knot in Loom, or add `targetId: azul`. To offer a shortlist, use **Selection and labels → Choose knots**. Conditions also apply to update targets; a fixed target must match them.

Only changed form fields are patched. Title, player limits, IDs, page settings and other fields remain in the record. If the same field changes while your form is open, saving stops and keeps the entered values. Copy anything you need before using **Reload entry**, then review and apply the change again. An unrelated field edit does not prevent the update.

## Number adjustment buttons

**Result:** two buttons adjust the Players field on the sample `play-01` record. This edits that recorded session's player count; it does not record another play.

Choose **Input → Button**, **Play history**, **Adjust number**, Field **Players** and the fixed entry `play-01`. Set Step to `1` for the first weave and `-1` for the second.

```yaml
- id: increase-players
  name: Players
  type: form
  control: button
  source: plays
  mode: update
  targetId: play-01
  fields: [players]
  step: 1
  buttonLabel: Add player
- id: decrease-players
  name: Players
  type: form
  control: button
  source: plays
  mode: update
  targetId: play-01
  fields: [players]
  step: -1
  buttonLabel: Remove player
```

Each activation uses the latest value and the schema's limits. The sample field cannot go below one. A missing value needs a declared numeric default or an explicit value entered first; it is not silently counted from zero. For another application, change the String, field and entry while retaining the same control.

## Number entry

**Result:** edit the same player count directly, then use Save or Enter.

```yaml
- id: edit-players
  name: Players
  type: form
  control: number
  source: plays
  mode: update
  targetId: play-01
  fields: [players]
```

In Loom, choose **Input → Number**, then its String, numeric Field and Entry. The control uses the field's limits and reports a conflicting edit without discarding what you typed.

## Compact notes and availability

**Result:** a text area saves Notes explicitly, while a toggle saves Available on change. Both target the game supplied by the page.

```yaml
- id: edit-notes
  name: Notes
  type: form
  control: textarea
  source: games
  mode: update
  targetContext: gameId
  fields: [notes]
- id: game-availability
  name: Available
  type: form
  control: toggle
  source: games
  mode: update
  targetContext: gameId
  fields: [available]
```

In Loom, choose the matching Control and Field, enable **Use a page value**, and set **Page value name** to `gameId`. Supply the ID on each embedded section:

```html
<section class="knott-weave" data-knott-weave="edit-notes"
  data-knott-context='{"gameId":"azul"}'></section>
<section class="knott-weave" data-knott-weave="game-availability"
  data-knott-context='{"gameId":"azul"}'></section>
```

Keep one stylesheet and module loader on the page. To fix either weave to Azul in the saved configuration instead, replace `targetContext` with `targetId: azul` and omit the section context. Other fields remain unchanged. These controls save drafts in this browser; publish from Workbench when ready.

## Choose the player count

**Result:** a visitor enters a player count, presses Apply, and sees matching games. These choices last on the page and do not edit a saved weave or CMS data.

Place this once in the root homepage, outside its generated content region:

```html
<link rel="stylesheet" href="./fabric/weaves/style.css">
<form id="game-filter">
  <label for="game-players">Players</label>
  <input id="game-players" type="number" min="1" step="1" value="4" required>
  <button type="submit">Apply</button>
</form>
<section id="game-results" class="knott-weave" aria-label="Matching games"></section>
<script type="module" src="./fabric/game-filter.js"></script>
```

Create **`fabric/game-filter.js`** with:

```js
import { createKnott } from '../knott/core/knott.js';
import { mountWeave } from './weaves/runtime.js';

const knott = createKnott({ storage: null });
const form = document.getElementById('game-filter');
const input = document.getElementById('game-players');
const button = form.querySelector('button');
const results = document.getElementById('game-results');
let dispose;
let busy = false;

async function render() {
  if (busy || !form.reportValidity()) return;
  const players = Number(input.value);
  if (!Number.isSafeInteger(players) || players < 1) return;
  busy = true;
  button.disabled = true;
  dispose?.();
  try {
    dispose = await mountWeave(results, {
      knott,
      observe: false,
      config: {
        name: `Games for ${players}`,
        type: 'filter',
        source: 'games',
        filters: [
          { field: 'available', operator: 'eq', value: true },
          { field: 'min_players', operator: 'lte', value: players },
          { field: 'max_players', operator: 'gte', value: players }
        ]
      }
    });
  } finally {
    busy = false;
    button.disabled = false;
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  void render();
});
await render();
```

The same renderer supplies result links, the match count, loading errors and the empty state. Its cleanup function removes the preceding render before applying a new filter. It respects Entry only records and Strings with Pages disabled. The example uses published data and loads it for this page visit; reload after publishing data changes.

For the Index theme template, change the HTML stylesheet and script prefixes to `../../../`. Keep the JavaScript imports exactly as shown because the module stays in `fabric/`. Commit the new JS file with the HTML. Do not add the saved-embed loader for this custom section: this module mounts it directly.

## Favour less-played games

**Result:** a picker that gives games with fewer recorded plays more chance. Games do not have a built-in `play_count` field. The sample's `plays` String records each session, and its `game_id` field identifies the game.

Place this once in the root homepage:

```html
<button id="less-played-pick" type="button" disabled>Pick a game</button>
<p id="less-played-result" role="status">Loading games…</p>
<script type="module" src="./fabric/less-played.js"></script>
```

Create **`fabric/less-played.js`** with:

```js
import { createKnott } from '../knott/core/knott.js';
import { randomPick } from './weaves/runtime.js';

const knott = createKnott({ storage: null });
const button = document.getElementById('less-played-pick');
const output = document.getElementById('less-played-result');

try {
  const [games, plays] = await Promise.all([
    knott.get('games'), knott.get('plays')
  ]);
  const counts = new Map();
  for (const play of plays) {
    counts.set(play.game_id, (counts.get(play.game_id) ?? 0) + 1);
  }
  const pool = games.filter(game => game.available === true);

  button.disabled = pool.length === 0;
  output.textContent = pool.length ? 'Ready to pick.' : 'No matching games.';
  button.addEventListener('click', () => {
    const choice = randomPick(pool, {
      weight: game => 1 / (1 + (counts.get(game.id) ?? 0))
    });
    if (!choice) {
      output.textContent = 'No matching games.';
      return;
    }
    const count = counts.get(choice.id) ?? 0;
    output.textContent = `${choice.title ?? choice.id} — ${count} recorded plays`;
  });
} catch (error) {
  output.textContent = `Unable to load games. ${error.message}`;
}
```

For the Index template, use `../../../fabric/less-played.js` in the HTML. The imports remain unchanged. Keep this block outside the generated content region too.

A game with no recorded plays gets weight `1`; one play gets `1/2`; two plays get `1/3`. These are relative chances, not percentages. This favours fewer recorded sessions, not the longest time since a session, and it does not guarantee the least-played game. It reads the history available when the page loads and never records a play.

For a **no recorded plays** picker, replace the `pool` line with:

```js
const pool = games.filter(game =>
  game.available === true && !counts.has(game.id)
);
```

All these candidates have equal weight. With no matches the button is disabled; it does not silently fall back to previously played games. Counts describe recorded history, not every game you have played outside the app.

Weights and combining Strings are custom JavaScript here. Adding a `weight` key to saved YAML does not enable weighting in a mounted weave. The Loom does not currently configure this recipe. This small example displays text; use the [route helper](api.md#entry-only-records) if you add links.

## Adapting a recipe

The schema supplies field names and types. `source: games` can become another String, such as `recipes`, once you have created it. Replace the conditions with fields that exist there. Names describe the component; IDs connect saved components to HTML.

| Operator | Use |
| --- | --- |
| `eq`, `neq` | Exact match or difference; keep numbers and Booleans typed |
| `gt`, `gte`, `lt`, `lte` | Number or date comparisons |
| `contains` | Text substring or whole list item, ignoring case |
| `empty`, `filled` | Missing/empty value or present value; omit `value` |

Use YAML `true` and `4`, not quoted `"true"` and `"4"`, for Boolean and numeric fields. All conditions use AND and results keep their source order. Saved weaves currently have no OR groups, sorting, result limits or nested-field queries; ordinary JavaScript can filter, sort or slice the returned arrays when a page needs that behavior. Use [the API](api.md) and [runtime reference](../fabric/weaves/README.md) for those extensions.

The theme controls placement and appearance. Saved components inherit the primary result field unless `display` selects another field. Entry-only records still participate, with plain labels instead of links. Start with one working recipe, then change its data or presentation.
