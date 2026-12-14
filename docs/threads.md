# Threads

A Thread is a named, page-local, derived view of one String. It enables Filter Weaves, consuming Weaves and Fabric views to share filtered data. It never duplicates source YAML or writes records. This guide covers the foundation and 04.12.1 Filter controls. See [Filter Weaves](filter-weaves.md) for Loom and embedding. See [Connected Weaves and Fabric](connected-weaves.md) for the 04.12.2 connections.

## Use the foundation from JavaScript

Import the new module from ordinary HTML/JavaScript. The following assumes a module in `fabric/`; adjust import paths to its location. Use the existing client identity; its asset version remains 04.11 because its implementation is unchanged in 04.12.

```js
import { knott } from '../knott/core/knott.js?v=0.6.0-rc.5&patch=04.11';
import { createThreadRegistry } from '../knott/core/threads.js?v=0.6.0-rc.5&patch=04.12.1';

const threads = createThreadRegistry({ knott });
const shelf = threads.open('shelf', 'games');
const unsubscribe = shelf.subscribe(snapshot => {
  if (snapshot.status === 'ready') {
    console.log(snapshot.records, snapshot.matchingCount);
  } else if (snapshot.status === 'error') {
    console.error(snapshot.error);
  }
});

await shelf.ready();
shelf.setFilters('players', [
  {field: 'min_players', operator: 'lte', value: 4},
  {field: 'max_players', operator: 'gte', value: 4}
]);
shelf.setFilters('category', [
  {field: 'categories', operator: 'contains', value: 'Strategy'}
]);
shelf.clearFilters('players'); // retains category

// At page/controller teardown:
unsubscribe();
threads.dispose();
```

The singleton shown above is draft-aware as in Workbench. For published-only pages, use `createKnott({storage: null})` instead, or reuse the theme's existing published-only client. A registry never substitutes a draft-aware client for a published-only client. Explicitly share one registry between the components on a page. It has no global state, browser persistence or implicit mounting.

## API contract

| Operation | Result |
| --- | --- |
| `createThreadRegistry({knott, onError?})` | New registry bound to exactly one existing client; optional subscriber error handler. |
| `registry.open(name, source)` | Immediately returns a Thread handle and starts its first source read. Reopening the same name/source returns the same handle; another source under that name is an error. |
| `thread.sourceSnapshot()` | Immutable unfiltered records and schema, or null before loading or after a failed source read. No extra request. Used for automatic Filter options. |
| `thread.snapshot()` | Most recent immutable snapshot. During an asynchronous source refresh this is the last completed view until the replacement is ready. |
| `await thread.ready()` | Waits for outstanding source reads, then returns the latest snapshot. Inspect `status` for errors; a closed handle rejects. |
| `thread.subscribe(callback, {immediate: true})` | Delivers current and subsequent snapshots; returns a disposer. Set `immediate: false` to skip the initial delivery. Each subscription is separate. |
| `thread.setFilters(contributor, filters)` | Atomically replaces only this named contribution. Returns the new snapshot; an unchanged contribution is a no-op. Invalid conditions throw before replacement when the schema is known. |
| `thread.clearFilters(contributor)` | Removes only that contribution. An unknown contribution is a no-op. |
| `await registry.refresh(source)` | Re-reads through the same client cache; does not force network freshness. Use the existing `knott.refresh(source)` for explicit fresh YAML. |
| `registry.close(name)` | Closes a Thread for all consumers, removing its filters and listeners; returns whether it existed. |
| `registry.dispose()` | Idempotently closes all Threads and detaches the core subscription. A disposed registry cannot reopen. |

Thread names and contribution IDs use letters, digits, underscores or hyphens, starting with an alphanumeric character; reserved prototype names are rejected. The source must be a registered String. The page owner controls the registry lifetime. Individual consumers unsubscribe rather than close a shared Thread; contributors should also clear their own filters on teardown. Closing the last Thread of a source releases its retained snapshot. Closing the last Thread detaches the registry's core listener. In-flight reads may finish but cannot publish into a closed Thread.

## Conditions

Use existing field names and operators, with typed fixed values. All contributions and ordinary clauses combine with AND. An explicit nonempty `any` group combines its clauses with OR; for example:

```js
shelf.setFilters('categories', [{any: [
  {field: 'categories', operator: 'contains', value: 'Engine building'},
  {field: 'categories', operator: 'contains', value: 'Strategy'}
]}]);
```

Groups are one level only. A zero-length contribution clears that contributor. Empty OR groups, unknown properties, named Page values and functions are rejected. Filter Weaves compile visitor controls into concrete values as of 04.12.1. Ordered comparisons are inclusive when using `lte` or `gte`. Missing/empty fields do not qualify under active comparisons, including `neq`; explicit `empty` and `filled` preserve their ordinary meanings. A Boolean false and numeric zero are actual values. Schema changes that invalidate saved-in-memory conditions produce an error snapshot with zero matches until corrected. If filters are set before initial loading, validation against the actual schema occurs when it arrives. The existing independent Weave condition semantics do not change.

A Thread with no matches remains empty; consumers must never substitute the unfiltered String. A consumer can apply its own existing conditions to the Thread's records without contributing them to the Thread. Input Weaves must never infer saved field values from active filters.

## Snapshots, refresh and lifecycle

A snapshot has `name`, `source`, `status` (`loading`, `ready`, `error`), `revision` (per Thread, starts at zero), `records`, `totalCount`, `matchingCount`, `contributionCount` and `error` (message or null). `records` and nested values are frozen. Copy a record before modifying it; use the existing client to write actual data. The same snapshot is delivered to all subscribers. `ready()` is a read barrier after a known source notification, not a network refresh. During a relevant refresh a consumer requiring the latest result should await `ready()` before an action; initial and error snapshots are empty. A failed read is recoverable through `refresh` or the next source notification.

All Threads using a source within a registry share one read of its records and schema per refresh batch. A source notification triggers a re-read; unrelated String notifications are ignored, and wildcard notifications recheck open sources. An unchanged source does not notify Thread consumers. Concurrent notifications are coalesced before the read starts; a read made obsolete during flight is discarded and retried. Each affected Thread evaluates its own combined conditions once per accepted source or contribution change. Listeners receive changes in order; a throwing listener cannot block other listeners. No polling, write operations, extra discovery requests or persistent filter state are introduced. The same data client continues to choose YAML, compiled data or draft sources.

## Integration boundaries

04.12.1 adds contributing Filter Weaves. 04.12.2 adds opt-in consuming Randomisers, Counters, Filtered lists (`fromThread`) and standard Fabric views (`data-knott-thread`). Input remains independent. The standard loader shares one published-only registry. See [Connected Weaves and Fabric](connected-weaves.md) for full placement and API examples. 04.12.3 establishes [presentation conventions](weave-presentation.md), including headless consuming Weaves. Boardgame Shelf adopts Threads in 01.10, then player-count logging in 01.10.1. No cross-String or chained Threads.

See [terminology](terminology.md), [design charter](principles.md), [capability baseline](capability-baseline.md) and [Data API](api.md).

## Discoverable declarations

From 04.13 Loom discovers Thread names and sources from optional theme contracts and saved Weaves. This is authoring metadata only; runtime Threads remain page-local, isolated and non-persistent. See [Theme contracts](theme-contracts.md).
