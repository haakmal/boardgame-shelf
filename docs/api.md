# Data API

From a page at the project root:

```js
import { knott } from './knott/core/knott.js';
const games = await knott.get('games');
const pool = games.filter(game => game.available);
```

Adjust nested-page imports. A string is a collection, a knot is one record, and fields describe its typed values. Results are copies of ordinary objects/arrays.

| Method | Result |
| --- | --- |
| `config()` / `schema(name)` | Manifest / structure |
| `get(name, id?)` | All records, or one record / `null` |
| `add(name, data)` | Validated record with stable ID |
| `update(name, id, patch, {expected}?)` | Updated record, with an optional stale-field check |
| `remove(name, id)` | Remove an unreferenced record |
| `removeString(name)` | Unregister a collection; return removal summary |
| `setFabric({theme, themes, string})` | Patch website settings in the manifest; each key is optional |
| `refresh(name)` | Refresh published files, retaining drafts |
| `subscribe(name, fn)` | Subscription; returns unsubscribe function |

These are async except `subscribe`. Use `'*'` for all changes. Writes stage drafts, not commits.

For a form that stays open while other edits happen, include the original values of fields you are changing:

```js
const original = await knott.get('games', 'azul');
await knott.update('games', original.id, { notes: 'Played with four people.' }, {
  expected: { notes: original.notes }
});
```

The expected values are checked inside the write queue before merging. A mismatch rejects with `error.code === 'STALE_KNOT'`; keep the typed input and let the person review the newer record. An own expected key with `undefined` expects an absent field. Fields outside the patch are preserved. Existing three-argument calls retain their behavior.

```js
await knott.createString({ id: 'notes', label: 'Notes',
  fields: [{ name: 'title', type: 'text' }, { name: 'body', type: 'markdown' }]
});
await knott.setStringPublishing('notes', { enabled: true, path: 'notes' });
await knott.setFabric({ theme: 'editorial', string: 'notes' });
await knott.setPublishing({ enabled: true, branch: 'main' });
```

`setPublishing` also accepts `siteUrl` and `workflow` (default `knott-publish.yml`). Status checks require a successful `deploy` job.

`setFabric()` accepts the selected `theme`, an optional registered `themes` array, and the homepage `string`. It preserves unrelated manifest properties and stages the supplied changes together. Theme names are simple folder IDs; registered IDs must be valid and unique. Existing calls with only `theme` or `string` continue to work.

```js
await knott.setFabric({
  theme: 'boardgames',
  themes: ['index', 'editorial', 'table', 'boardgames']
});
```

When `fabric.themes` is absent, Appearance lists the three starter themes. The current theme is always included, even if it is a custom name outside that list. Appearance checks the selected folder's required files before saving. The core setter validates configuration without fetching theme assets, so scripts can prepare a manifest before deployment. See [Themes](fabric.md#add-a-theme) for installation and publishing.

`setSchema(name, schema)` validates existing data without migrating values. `presentation.detail` is an ordered field-key array; see [Fabric](fabric.md).

## Entry-only records

`entryOnly` is optional Boolean record metadata. `true` suppresses that knot's page and preview; absent or `false` keeps normal behavior. It does not filter the record out of `get()`, references or weaves.

```js
import { isEntryOnly, knotHref } from './knott/core/routes.js';

await knott.update('games', 'azul', { entryOnly: true });
const game = await knott.get('games', 'azul');
isEntryOnly(game); // true
knotHref(await knott.config(), 'games', game, { basePath: '/collection/' }); // null

await knott.update('games', 'azul', { entryOnly: false });
```

An existing slug is retained; new entry-only records receive no automatic slug. Changing back applies the normal slug and collision rules, using the stable ID when no slug exists. Re-enabling checks active collection/page routes before saving, including other strings. Publishing also checks collisions with source files before replacing a build. Custom page links and modal triggers should use `knotHref()`; see [Fabric](fabric.md).

## Removing a string

```js
await knott.removeString('notes');
```

Returns `{id, label, files, homepage}` and stages a manifest change. It removes the string from the CMS and future generated pages, keeping data/schema YAML and saved file drafts. Other strings' reference fields block removal even without records; saved weaves must also stop using it. A removed homepage falls back to the first remaining string, or `null` when none remain.

Restore its manifest entry through Git or manual editing with the original data/schema paths. `createString` rejects paths occupied by visible files or drafts; Git also checks remote paths before committing. After removed files stop being served by Pages, a reused key may be rejected at commit instead of creation. Retained files are not overwritten.

## Source and drafts

`readFile(path)` reads source. `stageFile(path, source)` stages managed data, schema or weave YAML; use settings methods for the manifest. `files()` returns managed files. `changes()` returns pending `{path, source, base}` entries; `status()` reports pending count and storage availability.

`resetDrafts()` discards drafts. `acceptChanges(files)` acknowledges committed versions while deployment catches up. These are async except `changes` and `status`.

`reconcileChanges(entries)` applies explicitly reviewed file resolutions as one local transaction. Each entry contains the inspected draft's `path`, `base` and `source`, the GitHub `remoteSource` (text or `null` for a missing file), and the chosen `resolvedSource` text. It checks the expected drafts, validates the combined managed data and uses the inspected remote source as the new base. Choosing the remote text clears only that pending file. It does not commit, force a branch update or discard unrelated drafts. Use the Workbench's GitHub review for normal editing; `acceptChanges()` is for confirmed writes or exactly already-applied source, not bypassing a conflict.

The GitHub adapter's `review(changes)` reads one immutable head and returns per-file `ready`, `already-applied` or `conflict` states. `commit()` skips exact already-applied files, returns their count as `alreadyApplied`, and reports the number of actual writes in `files`. If `files` is zero, no new commit or publishing run was created.

To ignore browser drafts:

```js
import { createKnott } from './knott/core/knott.js';
const published = createKnott({ storage: null });
```

This client ignores saved browser drafts. Its write methods are still in-memory methods; `storage: null` is not a read-only permission. A form that must reach Workbench needs a draft-aware client with `status().storageAvailable`, and must handle a rejected write when storage fails. The standard input-weave loader manages that separate client for you.

## Weaves

```js
import { randomPick } from './fabric/weaves/runtime.js';
const choice = randomPick(pool); // null for an empty pool
```

See [weaves](../fabric/weaves/README.md) for filtering, counting, validation and mounting. The [Loom](loom.md) creates Randomisers, Filtered lists, Counters and Input controls. Their YAML `type` values remain `randomiser`, `filter`, `counter` and `form`. For Input, `control` selects `form`, `button`, `number`, `textarea` or `toggle`; an omitted control retains the existing full form. Optional **Selection and labels** controls edit `selectedIds` and `display`. [Weave recipes](weave-recipes.md) give complete configurations and custom page examples using these APIs.

```js
import { loadWeaves, generateEmbed } from './fabric/weaves/runtime.js';
const saved = await loadWeaves(knott); // honours the manifest's weaves path
const html = generateEmbed(saved[0].id, { basePath: './' });
```

`generateEmbed()` references a saved ID. Its external loader reads published configuration and keeps ordinary read-only results published-only. Input controls share a separate draft-aware client. Changing a saved weave's type in Loom retains that ID; Save and Publish updates the placed component without new HTML. `generateSnippet()` retains the earlier inline configuration format; changing a saved weave does not update an inline snapshot. Both mounting functions return a cleanup function.

For a manual input component, explicitly supply the writer, or set `preview: true` to validate without writing:

```js
import { mountWeave } from './fabric/weaves/runtime.js';
const config = {
  type: 'form', source: 'plays', mode: 'create',
  name: 'Log a play', fields: ['game_id', 'date', 'players']
};
const dispose = await mountWeave(element, {
  knott: published, writer: knott, config
});
// In a preview instead: { knott, config, preview: true }
```

`writer` can also be a function returning a shared client, created only if an Input needs it. Share one writer per page. The standard loader uses the same default project root and storage key as Workbench. Input saves local drafts, not Git commits or submissions to somebody else's browser. See the [input contract](../fabric/weaves/README.md#input-forms) for configuration and lifecycle details.

### Page values for Input

An update can use `targetId` for a fixed entry or `targetContext` to read the ID from a named page value. Omit both to offer an eligible-entry selector. Creation `values` can contain literals, `{context: 'name'}` or `{preset: 'today'}` for a date. Values use existing schema field names; the whole resulting record still passes validation.

```js
const playedConfig = {
  id: 'played', type: 'form', control: 'button',
  name: 'Record a play', source: 'plays', mode: 'create',
  buttonLabel: 'Played',
  values: { game_id: {context: 'gameId'}, date: {preset: 'today'} }
};

const dispose = await mountWeave(element, {
  knott: published, writer: knott, config: playedConfig,
  context: {gameId: 'azul'}
});
```

The page supplies data, not a write callback. This creates a Play history record; it does not adjust a stored total. A numeric adjustment instead uses `control: 'button'`, `mode: 'update'`, one numeric field in `fields`, and a finite nonzero `step` such as `1` or `-1`.

Named HTML embeds accept the same context:

```html
<section class="knott-weave" data-knott-weave="played"
  data-knott-context='{"gameId":"azul"}'></section>
```

Keep the stylesheet and loader from the complete copied embed. `generateEmbed('played', {context: {gameId: 'azul'}})` generates that attribute safely. `mountWeaves(scope, {knott, writer, context})` also accepts shared scope values; explicit section values override matching scope keys. `generateSnippet()` accepts the same context option for older inline configurations.

Context is a validated plain data object, with no expressions or executable values. Missing required names produce an error rather than guessing an entry from the URL. Values are fixed for that mount; dispose and remount the control when the surrounding page entry changes. Today is the browser's local calendar date. Loom's temporary Preview values are not saved or copied into embeds.

### Input controls and related counts

Standard embeds intentionally keep read-only output published-only. To update a count immediately when an Input saves a local draft, mount both components with the same draft-aware reader:

```js
const shared = createKnott();
const disposeInput = await mountWeave(inputRoot, {
  knott: shared, writer: shared, config: playedConfig,
  context: {gameId: 'azul'}
});
const disposeCount = await mountWeave(countRoot, {
  knott: shared,
  config: {
    type: 'counter', name: 'Recorded plays', source: 'plays',
    filters: [{field: 'game_id', operator: 'eq', value: 'azul'}]
  }
});
```

Here `playedConfig` is the button configuration above; `inputRoot` and `countRoot` are separate elements. Retain the returned cleanup functions and call them before removing or remounting components. A page using this reader includes this browser's drafts; publication still determines what other browsers see.

For `generateEmbed()`, `basePath` is relative to the HTML source file. It supplies an external `fabric/weaves/embed.js` script whose asset URL can be rebased during publishing. Use `../../../` when placing the embed in `fabric/themes/index/index.html`; the same markup then works in that theme preview and a generated collection page.

## Contextual conditions and reference choices

`filterKnots(records, filters, {context, schema})` and `select(records, config, {context, schema})` support named page values in conditions. Missing context throws. `mountWeave` and `mountWeaves` pass the supplied context through. `referenceChoices(client, field, {source, id})` in `knott/core/references.js` resolves display labels, literal filters and optional self-exclusion, returning `{value, label}` entries. The selected value is always the record ID. Filters are UI choice constraints rather than destructive data migrations or integrity rules.

## Conditional field visibility (04.5)

An optional `visibleWhen` list on any schema field uses the fixed-value condition syntax from Weaves. Unlike a Reference field's `filters`, it evaluates sibling fields of the knot being edited, not candidate referenced knots. No list, or an empty list, means always visible. For example:

```yaml
- name: base_game
  label: Base game
  type: reference
  string: games
  required: true
  visibleWhen:
    - field: expansion
      operator: eq
      value: true
```

The `expansion` checkbox must exist in the same schema. `knott/core/visibility.js` exports `fieldVisible(field, record, schema)` for editor-like presentation. Core validation uses it for conditional requiredness but continues validating all retained values. Conditions use the current record's data, treat missing checkboxes as false, require all rules to match, and reject circular/self/missing dependencies and contextual page values. Visibility does not remove data, restrict API reads or writes, or change page templates. Older versions do not interpret `visibleWhen`; remove/restore compatible schemas and ensure formerly conditional required fields are valid before rolling back.

### Restricted configuration source (04.6)

`await knott.configurationFiles()` lists `knott.yaml` and an existing settings module for the active theme. `await knott.stageConfiguration(path, source, expectedSource)` validates the permitted source, checks it against the opened version, and stages it through the ordinary draft store. `readFile`, `changes`, draft export and Git reconciliation retain JavaScript bytes. This API cannot create arbitrary source files. JavaScript syntax validation does not execute a module or guarantee its runtime semantics. Existing YAML data APIs are unchanged.

### Native relations (04.7)

A computed schema field has `type: relation`, `string` (source String), `reference` (the source field pointing to the owner String), optional `display`, `filters`, `order: alphabetical|source`, `hideEmpty` (default true), `perKnot` (default false), and `visibleWhen`. `await knott.relations(string, {basePath})` returns a Map of relation field keys to Maps keyed by owner knot IDs, with arrays of `{id,label,href}`. An entry-only or unpublished source knot has `href: null`. Membership is computed from current draft-aware records, not written into the knot. `relationVisibility: {relation_key: false}` hides the result in standard details only when the field permits per-knot visibility. For custom detail renderers, supply the relation map to `renderKnotDetails(schema, record, {relations, ...otherOptions})`, or use the shared `resolveRelations(store, owner, schema, {basePath, config, records})` helper. The publisher and Fabric source preview use the same resolver. Changing or removing the referenced schema field or String is blocked while a relation depends on it. Conditions operate on stored fields only. Existing schemas need no conversion.

### Optional direct publishing and notifications (04.9)

Standard Input weaves offer direct Push after a draft is saved, when a browser-local opt-in is configured in Repository. Custom trusted themes can use the same API:

```js
import { createSitePublisher } from './knott/core/site-publisher.js?v=04.9';
import { toast } from './knott/core/toast.js?v=04.9';

// Use your existing draft-aware Knott client and project-relative import paths.
const publisher = createSitePublisher({ client });
const connection = publisher.connection(); // destination and availability, no access key
// In an explicit Input/save handler, before the mutation:
const start = await publisher.begin('plays');
const record = await client.add('plays', { game_id: 'azul', date: '2026-12-09' });
const receipt = publisher.finish(start, record, 'create');
// Keep the receipt in memory. On a separate explicit Push click:
if (receipt && publisher.preview(receipt).ready) {
  try {
    const result = await publisher.push(receipt, {
      message: 'Record a play',
      onPublication: status => { if (status.state === 'published') toast.show('Published.', {kind:'success'}); }
    });
    toast.show(`Committed to ${result.destination.branch}.`, {kind:'success'});
  } catch (error) { toast.show(error.message, {kind:'error'}); }
}
```

For an update use `finish(start, record, 'update')` with the returned record from `client.update`. `begin` or `finish` can return null when the draft cannot safely be isolated. `preview` performs local checks, not remote verification. `push` checks remote file bases and dependencies at the reviewed head and uses a non-forced branch update. Never automatically retry uncertain outcomes; use Workbench to review them. The receipt is for the current mount and is not persisted. It is not an authentication token. If the page reloads or the control is remounted, use Workbench to publish existing drafts. Themes must never expose repository tokens or execute code from untrusted sources. JavaScript on the same origin can access browser storage; the API is not a security sandbox.

`toast.show(message, {kind: 'info' | 'success' | 'error'})` provides a single bottom-centred notification with a ten-second timer, pause on hover/focus, dismiss control, accessible announcement and reduced-motion support. It lazily installs its default stylesheet. The `.knott-toast` class exposes `--knott-toast-background`, `--knott-toast-color`, `--knott-toast-border`, `--knott-toast-radius`, `--knott-toast-bottom`, `--knott-toast-max-width`, `--knott-toast-font`, `--knott-toast-progress` and `--knott-toast-error`. Use theme custom properties or more specific selectors to override it. `toast.dismiss()` dismisses the current notification.
