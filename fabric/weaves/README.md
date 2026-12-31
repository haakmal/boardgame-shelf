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

## Chains (04.20.7)

`createWeaveChain` creates an isolated, temporary execution context from named typed ports. It does not persist execution values or automatically run any stage. Saved standalone Weaves and their embeds remain independent.

### Author and test a Chain in Loom

1. Open **Chains** to the left of the Weave selector. Create a Chain, then add independent Input stages. Choose Text, Number, Boolean, Date or a String-scoped Reference.
2. Add a saved Filtered list, Counter, Randomiser or create-button Action. Each stage copies its Weave configuration; **Apply stage** updates only that copy. For any context-based condition or Action value, connect the matching named input to an upstream output. Enable **Connect collection output** on a read to consume another read's `records` port. On Randomisers, **Connect draw quantity** optionally overrides the configured result count with a Number port (a whole number from 1 to 100). Reserve `collection` and `quantity` for those ports.
3. Add a Selection stage, choose its String, and connect its `collection` input to a compatible `records` output. Selection emits the chosen `record` and its Reference `id`. It never chooses automatically, even for a single result. Re-running the preceding draw invalidates the choice and dependent Action.
4. Save the Chain definition, or test the valid applied form before saving. Select **Preview Chain**. Enter independent values, explicitly Run reads, Draw a Randomiser and Choose a record. The default **Test without saving** mode validates an Action and shows its values without staging anything. The separate **Stage records** session resets execution values, and an Action requires confirmation before staging a real record. The ordinary **Weave preview** remains non-writing and is accessible from the Chain preview. Editing a Chain definition closes its preview. Resetting or closing a session does not undo a previously staged record. Use Workbench's publication queue to inspect or remove staged changes before publishing.
5. `fabric/weaves/chains.yaml` is optional project-owned data created on first Save Chain; no core release distributes it. Save/publish through the normal workflow. Unsaved forms remain in memory when switching workspaces, not across reload.

In a Chain preview, Thread-backed reads use an isolated registry (not the website's current interactive state). A read takes a snapshot on each execution; rerun or reset after external changes. Published pages can mount saved Chains independently; see below. The preview shows the first 30 records from a read; a Selection can choose from the entire connected collection. The authoring UI creates one `value` output for each Input. Dry-run Actions simulate a record and ID for inspection, not a persisted foreign-key target; a later Action referencing that simulated ID may fail validation.

### Example: Record a play

```js
import { createWeaveChain } from './fabric/weaves/chain.js?v=04.20.2';
const connection = (stage, port='value') => ({stage,port});
const chain = await createWeaveChain({knott, dryRun:true, stages:[
  {id:'players',kind:'input',outputs:{value:{type:'number'}}},
  {id:'day',kind:'input',outputs:{value:{type:'date'}}},
  {id:'eligible',kind:'read',weave:{type:'filter',source:'games',filters:[
    {field:'min_players',operator:'lte',context:'players'},
    {field:'max_players',operator:'gte',context:'players'}
  ]},connections:{players:connection('players')}},
  {id:'draw',kind:'read',weave:{type:'randomiser',source:'games',resultCount:3},
    connections:{collection:connection('eligible','records')}},
  {id:'choose',kind:'selection',weave:{type:'selection',source:'games'},
    connections:{collection:connection('draw','records')}},
  {id:'save',kind:'action',weave:{type:'form',control:'button',mode:'create',source:'plays',
    values:{game_id:{context:'game'},date:{context:'day'},players:{context:'players'}}},
    connections:{game:connection('choose','id'),day:connection('day'),players:connection('players')}}
]});
chain.setInput('players',{value:3});
chain.setInput('day',{value:'2026-12-26'});
await chain.run('eligible');
const {records}=await chain.run('draw');
// On explicit user selection, use one ID from records:
// chain.choose('choose',selectedID);
// On explicit user action, await chain.execute('save'); // validates only in this dry run
```

Adapt field names and add all required values from your actual schema. For real staging, construct the context with `writer: drafts` and `dryRun:false` (the default); the writer must have persistent draft storage. Only explicit create-button Actions and scalar bindings are supported. Randomiser results are unique records drawn without replacement, at most the requested count; an empty shortlist has no valid selection. Read stages return `records` and `count` for Filtered list/Randomiser, or `count` for Counter. `choose` verifies membership of the current connected collection. `snapshot()` and `subscribe(fn)` report readiness and output values. `invalidate(id)` and `reset()` clear dependent state. `dispose()` releases it; it cannot undo a staged record. Scoped ports must match Strings. Stage order is presentation; graph validation rejects cycles, missing ports and incompatible types. A completed Action cannot repeat unless its upstream context is changed or explicitly reset. The trusted local API `createChainContext` also supports custom read and Action handlers.

Use `loadSavedChains(knott)` to load project definitions before constructing a runtime. Schema edits may invalidate mappings; reopen the Chain and review them. Standalone Weaves, their embeds and existing publication remain unchanged.

### Published Chain placements (04.20.7)

In Loom, save and publish the Chain definition, then copy its stable ID/HTML from **Embed Chain**. Include the Fabric embed module once per page using the appropriate project-relative path:

```html
<section data-knott-chain="chain"></section>
<script type="module" src="./fabric/weaves/embed.js?v=04.20.7"></script>
```

Published placements use the Standard presentation: named stages, ordinary inputs, explicit read/draw/choose/record controls, results, and concise feedback. Test/stage selection, port types and Action diagnostic mappings belong to Loom preview only. Each placement owns its temporary context. A supplied draft writer enables explicit record staging after confirmation; without one the Action is disabled (not simulated). No automatic writes or publication. Review staged records in Workbench in the same browser/profile and project URL.

For a custom theme call `mountSavedChain(host,{knott,writer,threads,basePath,id,validate})` from `chain-embed.js?v=04.20.7`. The optional `validate(chain)` may reject incompatible definitions. Await the disposer. Legacy `initialMode:'test'` is treated as a read-only placement rather than permitting writes. Preview is kept in Loom via `mountChainPreview`. The publisher rebases local URLs; saved definitions must be published first.

### Headless Chain sessions

`openSavedChainSession` from `fabric/weaves/chain-session.js?v=04.20.7` mounts no interface. It reads a published definition by stable Chain ID, validates the complete dependency graph and opens an independent session. Its frozen `graph` describes typed ports and connections, and `stages` lists stable IDs and display names. Themes can validate their expected stage/port contract via `validate(chain)` before opening the session. Use actual stage IDs listed in Loom’s Embed Chain disclosure under Headless integration, not the display labels.

For a direct play-logging Chain with independent game, players and date Input stages connected to one create Action, trusted theme code can do the following (IDs below are examples):

```js
import {openSavedChainSession} from './fabric/weaves/chain-session.js?v=04.20.7';
const session = await openSavedChainSession({knott, id: 'record-play', mode: 'stage', writer: draftClient});
session.setInput('game', {value: selectedGameId});
session.setInput('players', {value: playerCount});
session.setInput('day', {value: localDate});
// Only inside an explicit confirmed record action in the theme UI:
const receipt = await session.execute('save');
session.dispose();
```

Use `mode:'read'` (the default) for read-only operations; `execute()` rejects in that mode. No writer factory is called in read mode. `mode:'stage'` requires an explicit durable draft writer from the same project. Headless code must present confirmation, validation errors, busy state and staging feedback as appropriate; it must not execute an Action on mount or input change. `run(id)` executes a read stage; `choose(id,recordId)` selects from the connected collection. `snapshot()` and `subscribe(listener)` expose state; changes invalidate dependent outputs. `reset()` clears session state, not persisted records. A completed Action cannot be executed twice without changing context or resetting. Dispose only after in-flight Actions finish; disposal rejects while an Action is writing. A supplied Thread registry is borrowed, otherwise the session owns and disposes its registry. There is no automatic Thread subscription or publishing, nor an authoring UI for mapping theme-specific controls to ports in this release.

Boardgame Shelf 01.14 uses the Standard renderer via its existing optional panel. Clear the connection to hide it while using the standalone contextual Played Weave. A separate theme update will connect its native controls to the headless API; merely changing core cannot change the theme's placement or supply the necessary port mapping.

### Consequential Chains

An explicitly enabled Watcher is a separate execution entry point, not a headless manual Chain session. See [Record events and Watchers](../../docs/record-events.md#consequential-chains) for `startWatcherSession`, `testWatcherChain`, typed outputs, local lifecycle, limits and teardown. A placed `data-knott-chain` with a Watcher shows Enable/Stop; use the same durable client for the recording Input and Watcher. No auto-publication or persistent background jobs.
