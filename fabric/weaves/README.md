# Weaves

The [Loom](../../docs/loom.md) configures Randomisers, Filtered lists, Counters and Input controls, and renders the same components as the website. Type chooses the interaction; Conditions choose eligible records. Optional **Selection and labels** controls edit `selectedIds` and `display`. These operations are also ordinary JavaScript.

Start with [Weave recipes](../../docs/weave-recipes.md) for copyable configurations, a visitor-controlled player filter and a picker that favours fewer recorded plays. The examples use the current runtime and explain where each file belongs.

```js
import { knott } from './knott/core/knott.js';
import { randomPick } from './fabric/weaves/runtime.js';
const games = await knott.get('games');
const choice = randomPick(games.filter(game => game.available));
```

`randomPick([])` returns `null`; optional `{random, weight}` settings support deterministic tests and manual weighting. `filterKnots`, `select`, `counter` and `runWeave` return data without writing to the CMS. Conditions use AND; absent or empty `selectedIds` permits all matches.

## Saved configurations

Configurations are an array in the manifest's `weaves` path, defaulting to `fabric/weaves/saved.yaml`. Each has a stable unique `id`, `type` and source String. YAML type values are `randomiser`, `filter`, `counter` and `form`. Loom calls the last type Input; its default `control: form` preserves existing configurations and embeds. Loom's Type control preserves the saved ID and other settings when switching between them. `loadWeaves(knott)` reads that list; `validateWeave(config, schema?)` checks its structure and optional schema-specific settings.

```js
import { loadWeaves, generateEmbed } from './fabric/weaves/runtime.js';
const saved = await loadWeaves(knott);
const html = generateEmbed(saved[0].id, { basePath: './' });
```

`generateEmbed()` supplies a `data-knott-weave="saved-id"` section, optional `style.css` and external `embed.js` module. The loader uses `createKnott({storage:null})` for published configuration and read-only results, with a separate shared draft client for Input controls. Configuration changes reach the placed widget after Save, Publish and a page reload. Changing its name or type keeps the ID and existing embed. Deleted IDs report a missing configuration.

Its `basePath` starts at the HTML **source file**: `./` for root `index.html`, or `../../../` for `fabric/themes/index/index.html`. The publisher rebases the script `src` and stylesheet `href`. The loader's own imports resolve from its stable module location, so template previews and generated pages use the same snippet even at different URL depths.

## Rendering

```js
import { mountWeave, mountWeaves } from './fabric/weaves/runtime.js';
const dispose = await mountWeave(element, { knott, config });
// Or mount all data-knott-weave sections in a page:
const disposePage = await mountWeaves(document, { knott });
```

Both return cleanup functions. Pass a draft-aware `knott` client and `preview: true` for previews, or `createKnott({storage:null})` for public reads. Live Input controls additionally require an explicit `writer`; see below. The mount functions accept `basePath` for clean route links, `context` for named page values and `linkTarget: '_blank'` for previews. The default base path comes from the runtime module's site-root location, including a GitHub Pages project prefix. `mountWeave` also accepts `onResult` and `observe: false` for read-only subscription management.

Display defaults to the source schema's primary field. An explicit `display` key selects another field for Randomiser and Filtered list labels; Counter retains it without displaying a record label. A non-empty `selectedIds` list restricts the source records before conditions are applied. In Loom, choosing specific knots requires at least one ID before Save; saved empty lists retain the existing unrestricted behavior. Eligible results use the shared clean-URL helper; entry-only records and Strings without pages remain plain text. Multiple sections mount once and can be cleaned up and remounted. `style.css` is optional; ordinary theme CSS can override its component classes.

## Input forms

Input uses one write path with five presentations. The saved `type` remains `form` for compatibility:

| `control` | Effect | Website save gesture |
| --- | --- | --- |
| `form` (default) | Create or update selected fields | Save |
| `button` | Create a record from supplied values, or adjust one number | Click |
| `number` | Update one numeric field | Save or Enter |
| `textarea` | Update one text, textarea or Markdown field | Save |
| `toggle` | Update one Boolean field | Change |

```js
const config = {
  type: 'form', name: 'Edit game notes', source: 'games',
  mode: 'update', fields: ['notes', 'available'], targetId: 'azul'
};
const dispose = await mountWeave(element, {
  knott: published, writer: drafts, config
});
```

| Setting | Meaning |
| --- | --- |
| `mode` | `create` or `update`; form/button default to create, other controls to update |
| `fields` | Form field keys; omitted means all. Compact updates require exactly one compatible field. Ignored by create buttons. |
| `targetId` | Fixed update target; mutually exclusive with `targetContext` |
| `targetContext` | Named page value supplying an update ID; omit both target settings for an eligible-knot selector |
| `values` | Creation presets: schema field names mapped to literals, `{context: name}` or `{preset: today}` |
| `step` | Nonzero finite number for an adjustment button, default `1`; negative values decrease |
| `buttonLabel` | Optional compact Input button/submit label; full forms retain Save draft / Check input |
| `selectedIds`, `filters` | Limit update targets; inactive for creating a new knot |
| `display` | Label field for the update selector; defaults to the String's primary field |

Create forms must include required fields unless usable schema defaults or supplied Values provide them. Visible preset values can be edited; omitted fields retain their resolved values. Create buttons have no visible fields, so all required values must be supplied. Core applies defaults and generates the record ID and any automatic slug. Text/number/form updates patch only edited fields and use `update(..., {expected})` to reject intervening edits. Toggles update one Boolean; adjustment buttons read the latest number and apply Step with the same guard. Other fields and page metadata remain intact. All paths validate complete resulting records, including references, limits and cross-field rules.

A numeric adjustment needs a current numeric value or a declared numeric default. An absent value is not silently treated as zero. Busy controls prevent overlapping saves; values remain available when a save fails.

### Supplied values and context

```js
const played = {
  type: 'form', control: 'button', source: 'plays', mode: 'create',
  name: 'Record a play', buttonLabel: 'Played',
  values: {game_id: {context: 'gameId'}, date: {preset: 'today'}}
};
const dispose = await mountWeave(element, {
  knott: published, writer: drafts, config: played,
  context: {gameId: 'azul'}
});
```

Literals use the field's actual data type, including numbers, booleans and lists. Today applies only to date fields and uses the local calendar date. Schema defaults are resolved first, then configured Values. Context keys are simple names such as `gameId`; values are plain data, without functions or expressions. Creation values target schema fields, not record IDs or page metadata.

For saved embeds, add `data-knott-context='{"gameId":"azul"}'` to the section, or use `generateEmbed('played', {context: {gameId: 'azul'}})`. Keep its stylesheet and loader. `mountWeaves(scope, {knott, writer, context})` accepts scope values; section attributes override matching keys. The same optional context can be included in `generateSnippet()`.

Context is a snapshot for the mount. Dispose/remount when the surrounding record changes. Missing names are errors, not an instruction to infer data from the URL. Loom can use temporary Preview values without saving them to the weave or copying them into an embed.

`writer` is a draft-aware client or a function returning one. It must share Workbench's project root and storage key; use a single writer across a page. Live Inputs refuse to save without persistent browser draft storage. The separate published reader continues to show published records. No GitHub adapter or token is involved in an Input save.

Use `preview: true` to read through `knott` and validate or simulate an action without calling `add()` or `update()`. Preview adjustment/toggle values are temporary. A live creation disables repeat submission until **New entry**. Updates retain typed values on errors; **Reload entry** deliberately replaces them with current saved values. **Refresh choices**, where needed, updates reference/target options without replacing input or its original comparison baseline. Unrelated data events do not rebuild an open form. Compact controls can refresh clean values from the shared writer while preserving unfinished text/number input.

`runWeave()` remains a read-only data helper; mount an Input for its interactive write lifecycle. Result notifications keep `{mode, preview, result}`. A standard Counter remains published-only. To reflect local edits immediately, mount related reads with the same draft-aware client; see [Input controls and related counts](../../docs/api.md#input-controls-and-related-counts).

Optional styling uses the outer `.knott-weave`, shared `.knott-weave-form`, `.knott-weave-action` and `.knott-weave-status` classes in `style.css`. Compact controls add `.knott-weave-input` and `.knott-weave-input-button`, `.knott-weave-input-number`, `.knott-weave-input-textarea` or `.knott-weave-input-toggle`. Adjustment numbers use `.knott-weave-value`; Boolean labels use `.knott-weave-toggle`. Controls are ordinary labelled HTML elements, so a theme can override their appearance without implementing writes. Compact controls keep explanatory text out of the layout and offer a Workbench link after saving; retain their labels, focus and status feedback in a custom theme.

## Earlier inline snippets

`generateSnippet(config, {basePath:'./'})` keeps the original copied-configuration format. Its `data-knott-config` JSON is a snapshot: later saved configuration edits do not update it. Named and inline sections may share a page. That legacy generator's inline imports resolve from the served page; use the external `generateEmbed()` loader for generated templates instead.

Saved-ID snippets copied before 03C.2 also contained inline imports. Working snippets on ordinary pages can remain. Replace the complete old block with newly generated code when using a template that publishes at a different URL depth.

## Presentation (04.12.3)

Optional `presentation: inline` or `presentation: compact` changes layout only; Block remains the default. `data-knott-presentation` overrides a saved mode per placement. `mountHeadlessWeave` shares the read lifecycle without DOM output and supports explicit status/result callbacks, disposal and Randomiser `draw()`. See [Weave presentation](../../docs/weave-presentation.md) for the complete API and examples.

## Reference matcher

`reference-matcher` is a read-only Weave. See [Reference matcher Weaves](../../docs/reference-matcher.md) for saved configuration, score semantics, standard output and headless `setReferences` / `setMatchMode` methods. The standard view exposes `.knott-weave-match-controls`, `.knott-weave-match-selected`, `.knott-weave-match-list` and `.knott-weave-match-summary` for theme CSS.

## Chains (04.20–04.20.1)

`createWeaveChain` creates one temporary execution context. It does not mount controls or persist configuration. Inputs, reads and create-button Actions are connected through named, typed ports. Existing saved Weaves, embeds and Threads are unchanged.

```js
import { createWeaveChain } from './fabric/weaves/chain.js?v=04.20';
const chain = await createWeaveChain({ knott, writer, stages: [
  {id:'players', kind:'input', outputs:{value:{type:'number'}}},
  {id:'day', kind:'input', outputs:{value:{type:'date'}}},
  {id:'game', kind:'input', outputs:{value:{type:'reference',source:'games'}}},
  {id:'eligible', kind:'read', weave:{type:'filter',source:'games',filters:[
    {field:'min_players',operator:'lte',context:'players'},
    {field:'max_players',operator:'gte',context:'players'}
  ]},connections:{players:{stage:'players',port:'value'}}},
  {id:'count',kind:'read',weave:{type:'counter',source:'games'},
    connections:{collection:{stage:'eligible',port:'records'}}},
  {id:'save',kind:'action',weave:{type:'form',control:'button',mode:'create',source:'plays',
    values:{game_id:{context:'game'},date:{context:'day'},players:{context:'players'}}},
    connections:{game:{stage:'game',port:'value'},day:{stage:'day',port:'value'},players:{stage:'players',port:'value'}}}
]});
chain.setInput('players',{value:3});
chain.setInput('day',{value:'2026-12-26'});
const {records} = await chain.run('eligible');
await chain.run('count');
// Your UI supplies a selected record ID from records, if the user chooses one:
// chain.setInput('game',{value:selectedID});
// Only after explicit user confirmation: await chain.execute('save');
```

Adapt field names to your Strings. The example's game input is independent; 04.20 does not enforce membership in a shortlist. An Action validates the target schema and references, then stages a local draft change using an explicitly provided durable writer, never publishes it. Only create-button Actions and scalar bindings are supported in this adapter. No automatic read or write occurs. An already completed Action cannot repeat until its upstream values change or it is invalidated/reset. Reset/dispose do not undo a staged Knot. Changes to an input invalidate dependent outputs; unrelated values survive. `snapshot()` reports states, outputs and readiness; `subscribe(fn)` returns an unsubscribe function. `invalidate(id)` and `reset()` clear state; `dispose()` releases the instance. For outside changes, explicitly invalidate and rerun; Thread-backed reads (`fromThread` with the supplied page registry) consume a snapshot on each run, not a live subscription. A read can consume another read's `records` port via `collection`. Scoped reference and collection ports require matching Strings. Graph validation rejects cycles, missing ports and type mismatches and warns when a stage depends on a later displayed stage. `knott/core/chains.js` also exposes `validateChain` and `createChainContext` for trusted local handlers. Loom authoring and saved Chain definitions are available in 04.20.1; Randomiser and Selection adapters are future checkpoints.

### Author a Chain in Loom (04.20.1)

Open Loom → **Chains**. Create a Chain, add typed Input stages, and choose compatible saved Weaves (Filtered list, Counter, or explicit create-button Action). A saved Weave is copied into an independent stage, not linked to its original embed. Select a stage to edit its configuration in the normal Weave editor; **Apply stage** copies those settings into the current Chain form. In the Chain panel, connect named Inputs to compatible Outputs; enable **Connect collection output** for a read consuming a preceding read's `records` port. Stage order is presentation, not execution order. Use the up/down buttons; later-stage dependencies warn and cycles block saving. The preview remains the individual stage preview, never a live Chain writer. Stage settings and a Chain form must be saved explicitly.

**Save Chain** stages the project-owned `fabric/weaves/chains.yaml` file in the same publication queue as other managed files. It is optional and created only on first save; core releases never replace it. Delete or discard through the panel. Save/publish as normal. Closing the panel or switching workspaces preserves unapplied Chain form values in memory; unsaved settings do not persist across reload. Saving a Chain never runs an Action. Existing published Weaves, Threads, themes and data remain unchanged.

A theme or developer can load a definition and create an isolated runtime explicitly:

```js
import { loadSavedChains, createWeaveChain } from './fabric/weaves/chain.js?v=04.20.1';
const definitions = await loadSavedChains(knott);
const definition = definitions.find(c => c.id === 'chain'); // choose the actual ID
const context = await createWeaveChain({ knott, stages: definition.stages });
// Supply named input values, then run reads. No writer is supplied in this example.
```

Runtime values are not stored in YAML. Full Chain preview/run UI, page embeds, Randomiser/Selection stages and automated Thread subscriptions are not included yet. If a schema changes, reopen and revalidate the Chain; mappings are not silently rewritten. Bulk Field removal checks Chain snapshots along with saved Weaves, but arbitrary schema edits and theme code still require review.
