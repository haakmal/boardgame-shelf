# Connected Weaves and Fabric

Since Knott 04.12.2, Filters can change the data visible elsewhere in Fabric. A Thread is a page-local view of one String, not another stored collection. A Filter contributes conditions; a Counter, Randomiser, Filtered list or collection view consumes its matching Knots. Independent Weaves, Input controls, YAML and publishing are unchanged.

## Connect in Loom

1. Create or reopen a Filter Weave, choose the source String (e.g. Games), and set its Thread to `shelf`. Add controls and any fixed conditions. See [Filter Weaves](filter-weaves.md).
2. Create or reopen a Randomiser, Counter or Filtered list using **the same String**. Enter `shelf` in its optional **Thread** field. Leave this blank for an independent Weave. A Randomiser also has **Results per draw** (1–100; default 1). Each draw uses distinct Knots and returns at most the eligible pool size; separate draws can repeat.
3. Add optional local conditions and selected Knots to consumers. These intersect their Thread's matching Knots without changing the Thread. For example, an available-only picker does not hide unavailable games in the catalogue unless the contributing Filter also restricts availability.
4. Preview and save each Weave. The individual Loom preview uses the full String with the consumer's local conditions; it does not simulate the other Filter embeds on the same page. Previewing never writes records. Copy the embeds and place them on a page. Publish the saved Weaves and commit the HTML as normal.

A new consuming connection is stored as `fromThread`, distinct from a Filter's `thread`. 04.12.1 preserved dormant Filter settings during type switches, so treating every old `thread` as a read connection would be a behavioural migration. Existing Weaves remain independent unless explicitly connected.

```yaml
- id: game-picker
  name: Game picker
  type: randomiser
  source: games
  fromThread: shelf
  resultCount: 3
  filters:
    - field: available
      operator: eq
      value: true
- id: game-count
  name: Matching games
  type: counter
  source: games
  fromThread: shelf
```

One registry and one read policy must be shared on the page. Standard saved-ID embeds mounted by the same loader automatically share its registry and published-only client. The Input writer remains separate. Empty results stay empty, and a Thread with the same name but another String produces an explicit error. Filtering, clearing controls and choosing results never creates drafts.

## Connect a standard Fabric collection

The existing shared Index/Editorial/Table renderer can consume the same Thread without bespoke JavaScript. The following is a **root homepage** example. Substitute your saved Weave IDs and source String, keep your own page head, styles and surrounding layout. In a theme template use `../../../` instead of `./` for asset paths. Keep **one** embed loader on the page; do not add a second version of it or keep the old standalone `fabric/app.js` script for this connected example. Refresh after deployment to use the current stable loader.

```html
<link rel="stylesheet" href="./fabric/style.css">
<link rel="stylesheet" href="./fabric/weaves/style.css">
<section class="knott-weave" data-knott-weave="game-filters"></section>
<section class="knott-weave" data-knott-weave="game-count"></section>
<section class="knott-weave" data-knott-weave="game-picker"></section>
<main data-string="games" data-view="list" data-knott-thread="shelf">
  <h1 id="title"><!--knott:title-->Games<!--/knott:title--></h1>
  <p id="status" role="status" hidden></p>
  <div id="knots">
    <!--knott:content--><p>Loading…</p><!--/knott:content-->
  </div>
</main>
<script type="module" src="./fabric/weaves/embed.js"></script>
```

The `title`, `status` and `knots` elements must remain outside the replaced content slot. In particular wrap the slot **inside** `#knots`, not the other way around. The publisher inserts the full static collection into that wrapper as a no-JavaScript fallback, including ordinary clean links. When the loader runs, the collection subscribes to the Thread and renders its matching rows. A published link remains a normal link; a source preview retains its record preview interaction. With an empty `data-string` the source preview follows the homepage String, and a built collection route follows its actual String. Prefer an explicit String for specialised pages. Use a different Thread name for separate collections. One standard collection renderer per page is recommended (its element IDs must be unique).

The optional `data-knott-thread` on an individual saved-ID read or Filter embed explicitly overrides its saved connection name for that placement; it does not change the saved YAML. Input ignores the attribute. If mounting custom components programmatically, pass a single registry to all mounts instead of using both the automatic loader and a second controller. `mountConnectedCollections(scope,{knott,threads,basePath})` is also exported from `fabric/app.js`. It returns a disposer; the caller owns the registry.

A connected source preview using the standard embed loader reads published/on-disk data, as other standard read embeds do. Custom draft-aware pages can pass their existing shared client explicitly. When JavaScript is disabled the generated fallback shows the full collection, so visitor filters and fixed Thread conditions are presentation, not access control. Do not publish sensitive YAML.

Boardgame Shelf 01.9.3 keeps its current catalogue controls and single-result theme picker. Its separately placed ordinary Weaves can connect to one another. The shelf's own catalogue and picker adopt Threads in 01.10; player-count logging remains 01.10.1.

## Custom theme controller

Use a shared client and registry. The paths below assume this module is in `fabric/`. Mount only once per section; dispose mounts and subscriptions before disposing the registry. Existing clients can use compiled published data or YAML, and a deliberately draft-aware controller may read its own drafts.

```js
import {createKnott} from '../knott/core/knott.js?v=0.6.0-rc.5&patch=04.11';
import {mountWeaves, createThreadRegistry} from './weaves/runtime.js?v=0.6.0-rc.5&patch=04.12.2';
const knott = createKnott({storage: null});
const threads = createThreadRegistry({knott});
const stopWeaves = await mountWeaves(document, {knott, threads});
const shelf = threads.open('shelf', 'games');
const target = document.querySelector('#my-gallery');
const stopGallery = shelf.subscribe(snapshot => {
  if (snapshot.status !== 'ready') {
    target.textContent = snapshot.error || 'Loading…';
    return;
  }
  target.replaceChildren(...snapshot.records.map(game => {
    const card = document.createElement('article');
    const heading = document.createElement('h2');
    heading.textContent = game.title ?? game.id;
    const meta = document.createElement('p');
    meta.textContent = `${game.min_players ?? '—'}–${game.max_players ?? '—'} players`;
    card.append(heading, meta);
    return card;
  }));
});
// On teardown: stopGallery(); stopWeaves(); threads.dispose();
```

The Thread snapshots are immutable; never modify the records in place. Only source changes cause another source read pair. A filter change evaluates the Thread and delivers the matching snapshot; consumers can apply their own conditions. For an action requiring data after a known pending refresh, await `thread.ready()`. The pure `runWeave(config, records, options)` does not look up a Thread itself: callers supply its records. For Randomisers, absent `resultCount` or `1` retains a Knot-or-null result; counts greater than one return an array (empty if no matches). `randomPicks(records,count,options)` returns an array and respects the existing optional random and weight functions. Distinct draws are within one selection, not across successive clicks.

## Design with individual Fields

Knott is data-first, not template-first. The `get` API returns ordinary record objects. Render the Fields you need in any layout rather than calling the default detail renderer:

```js
const game = await knott.get('games', 'azul');
if (game) {
  document.querySelector('#heading').textContent = game.title ?? game.id;
  document.querySelector('#player-count').textContent =
    `${game.min_players ?? '—'}–${game.max_players ?? '—'}`;
  document.querySelector('#notes').textContent = game.notes ?? '';
}
```

Use the stable Knot ID, not necessarily its published slug. A missing ID returns null. Fields retain their types (numbers, Booleans, lists, strings, references); use `??` rather than `||` when zero and false are valid. References store IDs; resolve the related record when a human-readable label is needed. Inverse relation fields are derived and not ordinary stored values. See [Data API](api.md) for references, relations, safe content URLs and rendering Markdown. Prefer `textContent` for text; use Knott's existing safe content helpers for HTML and media URLs rather than injecting raw YAML into HTML.

To resolve the current published Knot instead of hard-coding an ID, use `pageKnotContext(knott, location.pathname, basePath)` from `knott/core/routes.js`, then `knott.get(context.stringId, context.knotId)` when both exist. Supply the project root path, including its hosting prefix. Source previews and non-record pages require an explicit ID or another context supplied by your theme. A Thread subscriber already receives matching records, so read their Fields directly without additional `get()` calls. Selecting properties in JavaScript is a presentation choice, not network field projection: the collection's underlying YAML or compiled snapshot still loads as a whole. No new templating language, API endpoint or mandatory markup binding is introduced.

See the [design charter](principles.md), [Threads](threads.md), [Filter Weaves](filter-weaves.md) and [capability baseline](capability-baseline.md).

## Presentation and headless consumption

04.12.3 adds optional visual modes and the read-only `mountHeadlessWeave` developer integration. See [Weave presentation](weave-presentation.md) for a custom result layout using individual Fields and shared Threads.
