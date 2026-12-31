# Aggregate Weaves — reference

**Knott 1.2.0.** Read-only statistical calculations, saved Aggregate Weaves and lightweight visualisations. Existing Counters are unchanged.

## Calculation

`knott/core/aggregate.js` exports `validateAggregate(config, schema)`, `aggregateKnots(config, knots, options)` and `runAggregate(knott, config, options)`. The latter uses an existing Knott client to read the source and resolve reference labels. No writes, persistence, subscriptions or DOM are involved. The pure evaluator accepts a supplied collection, so the Weave adapter can use a Thread snapshot without fetching the full String again.

```js
import {runAggregate} from './knott/core/aggregate.js';
const result = await runAggregate(knott, {
  source: 'plays', operation: 'count', groupBy: 'game_id',
  order: 'value-desc'
});
```

Use actual String IDs and Field names. `knott` above is an existing client. Operations:

- `count`: count matching records (no measure field).
- `distinct`: count distinct nonempty scalar values (`field` required).
- `sum`, `mean`, `median`, `min`, `max`: numeric Field (`field` required).

Optional `groupBy` accepts text, select, number, boolean, date, reference or list Fields. Without grouping there is one total row. Date grouping defaults to exact ISO dates. Optional `interval` is `day`, `week`, `month`, `quarter` or `year` and requires a Date grouping Field. Optional `order` is `group-asc` (default), `group-desc`, `value-asc` or `value-desc`. Ties use the group key. Null results sort last for value ordering. Existing `filters`, `selectedIds` and page-value `context` follow Knott's condition semantics. For pure evaluation supply `{schema, context, referenceLabels}`; referenceLabels is a Map keyed by Knot ID. `runAggregate` resolves labels using the Reference Field's display property, falling back to the target schema's primary Field and finally ID. Unresolved references remain identified by ID, not discarded or merged.

## Result contract

The result includes `operation`, `field`, `groupBy`, `groupType`, `inputCount`, `matchingCount`, `excludedGroupCount`, `missingMeasureCount`, `membershipCount`, `overlappingGroups` and `rows`. Date groups also include the effective `interval`. Each row contains `key`, `label`, `value`, `recordCount`, `validCount`, `missingCount`.

- A zero is a valid value; false is a valid group. Missing grouping values are excluded and counted. Missing measure values do not contribute to numeric or distinct calculations. `missingMeasureCount` describes the matched population before grouping, whereas row counts describe group membership.
- Empty ungrouped counts, distinct counts and sums are zero; empty mean, median, min and max are null. Empty grouped populations produce no rows. Inspect `validCount` to distinguish a genuine zero sum from no measurements.
- Invalid nonempty group or measure values are rejected rather than silently coerced. Floating-point arithmetic has normal JavaScript precision limits. Overflow is rejected.
- List grouping counts a record once per distinct nonempty category, so membership totals can exceed record totals. `overlappingGroups` warns downstream renderers that these are not exclusive parts of a whole. Reference grouping uses stable IDs even if labels coincide.
- No implicit cross-String join, stored calculated Fields or Aggregate Chain stages are introduced. Relational calculations use declared inverse Relation Fields, as described below.

## Local test

From the repository root, `node knott/tests/aggregate-demo.mjs` reads only the existing isolated Games and Play history fixtures and displays grouped counts, averages, distinct count, exact dates and category frequency. Run `node --test knott/tests/aggregate.test.js` for focused tests, or `npm run check` for the full suite and isolated publication build. Neither modifies project data.

## Author an Aggregate Weave

In Loom, choose **New weave → Aggregate**. Name it, select a String, choose the operation, and select a measure Field if required. Grouping is optional. Without a group, use Value or Table. With grouping, choose Bar, Table, or another compatible visualisation. Use the existing Conditions and Selection controls to restrict the population. Preview uses the same runtime as a saved embed and never writes records.

A saved definition keeps the calculation separate from the chart:

```yaml
- id: plays-by-game
  name: Plays by game
  type: aggregate
  source: plays
  aggregate:
    operation: count
    groupBy: game_id
    order: value-desc
  chart: bar
```

Field names come from your own schema. Select the saved Weave in a Fabric Composed Page, or copy its ordinary embed from Loom. The published runtime loads its own result; the static Page contains the placement, not a baked chart. Save drafts and publish normally. Changing chart presentation does not change the source collection or calculation (choosing Line explicitly sets ascending group order).

### Visualisations

- Value: one total, including an explicit dash for unavailable numeric summaries.
- Table: full results, contributing record counts, valid and missing values.
- Bar: grouped comparison, including negative values and a zero baseline.
- Line: ascending numeric or calendar groups, positioned proportionately along the x axis. Missing measurements break a segment; missing dates are not automatically inserted or zero-filled.
- Donut: additive counts or sums with exclusive groups. For 1–6 nonnegative groups and a positive total. Otherwise show the full table and a reason. Overlapping lists and non-additive averages are excluded from the donut selector.

Charts include a Data table disclosure. Chart labels distinguish duplicate reference display names by ID. All charts show the full table instead of silently clipping results if there are more than 200 groups. Visual number labels use up to seven significant digits; the table retains the numerical result. The renderer uses SVG, HTML and existing CSS; no chart library, remote assets or telemetry. Themes may override `--knott-chart-ink` and `--knott-chart-series-1` through `--knott-chart-series-6` in their stylesheet.

### Headless results

`mountHeadlessWeave({knott, config, onResult, onStatus})` from `fabric/weaves/runtime.js` accepts the same saved Aggregate configuration. The `onResult` callback receives the usual Weave envelope; its `result` property is the aggregate result above. Call the returned disposer when finished. Standalone aggregates refresh when the client reports changes. Pass the same `threads` registry as other connected components for a reactive Aggregate. Chain-stage ports remain deferred. The same API supports relational results.


## Calendar intervals

Select a Date Field in Group by, then choose Interval. The calculation uses calendar dates, never local-time timestamps. Weeks begin Monday, quarters begin January, April, July and October, and years begin January 1. Keys are the ISO date at the start of the period; labels are readable period names (for example `2026-12` or `2026 Q4`). Dates from different years are not combined. Existing definitions without an interval retain exact-day grouping. Weeks beginning before the supported four-digit calendar range are rejected. Periods without matching records are omitted, not silently zero-filled; choose Table or Bar to inspect observed periods individually. Line charts use actual elapsed time on the horizontal axis.

```yaml
- id: monthly-plays
  name: Monthly plays
  type: aggregate
  source: plays
  fromThread: history
  aggregate:
    operation: count
    groupBy: date
    interval: month
    order: group-asc
  chart: line
```

## Connected statistics

In Fabric, create a saved Thread for the source String (it may have no fixed conditions). Create a Composed Page with that Page Thread. Place a Filter Weave configured for the same String, one or more Aggregates, and optionally a Counter. Enable **Use Page Thread** for each placement. This supplies the Page's Thread ID without changing the saved Weave. Alternatively select the named Thread directly in each Weave in Loom. Use an existing Date range, Exact number or compatible selection Filter control. Filter changes update connected visualisations; local Aggregate conditions and selected Knot IDs narrow the Thread further. An independent Aggregate ignores those visitor filters.

The shared registry owns the source collection and subscriptions. Clearing visitor filters restores the saved baseline, not records excluded by it. Each page has its own runtime state; saved Thread conditions are not access restrictions. Custom headless themes must provide the same registry, including the saved Thread definition when applicable. The established rule for legacy mounts remains: saved baselines are active on authored Pages selecting the saved Thread or in explicitly configured registries. The read-only `runAggregate` calculation API itself does not subscribe; use `mountHeadlessWeave` for live updates.

## Relational aggregation

Use an existing inverse **Relation** Field on the source String. For example Games has a Relation called `play_records` pointing to Play history's `game_id` Reference, which references Games. In Workbench, create this Relation if it does not already exist. Relation fields are computed rather than stored in record YAML. Their own fixed conditions determine which related records participate.

In Loom select an Aggregate, choose Games as Source String and choose the Relation in **Calculate from**. Two grouping modes are available:

- **Each source Knot**: one row per selected Game, including Games with no matching plays. Count and Sum can be zero; Mean, Median, Minimum and Maximum are null if no valid measurements exist. Distinct count uses a scalar Field from the related schema. Count counts related records, not owners. Numeric operations use a Number Field from the related schema. Sorting by value uses the calculated result; group ordering uses stable source IDs.
- **With / without related records**: two exclusive groups counting source Knots with at least one matching child and those without. Count is the only operation in this mode. Bar, Donut and Table are available; the usual donut safeguards apply.

Example saved Weave (replace names with actual schema identifiers):

```yaml
- id: games-by-plays
  name: Play count per game
  type: aggregate
  source: games
  aggregate:
    relation: play_records
    operation: count
    order: value-desc
  chart: bar
- id: collection-coverage
  name: Collection coverage
  type: aggregate
  source: games
  aggregate:
    relation: play_records
    relationMode: coverage
    operation: count
  chart: donut
```

Source Conditions, Selection and Page Threads restrict the **owner** String. Relation conditions restrict the **related** String. A visitor filtering Games does not also filter Play history independently; a shared Play history Thread is not a substitute for a Games Thread. Orphaned or excluded related records do not contribute to the selected owners. Missing related data/schema or incompatible reference definitions fail explicitly. A displayed Relation's per-Knot visibility override does not change the calculated population.

For a read-only custom theme, `runAggregate(knott, config)` supports the above calculation with the `source`, `relation`, `operation`, `field` (when needed) and optional `relationMode` properties at the top level. `aggregateRelatedKnots(config, owners, {schema, relatedSchema, relatedKnots, context})` provides the pure evaluator. The result retains the ordinary Aggregate contract plus `relation`, `relatedString`, `relationMode`, and `relatedCount`. `matchingCount` counts selected owners; per-owner row `recordCount`, `validCount`, `missingCount` describe child records, whereas coverage row counts describe owners. A per-owner result can be converted to a Map of calculated values with `relatedValues(result)` for a theme to sort or filter a collection, without storing a copy in YAML.

```js
import {runAggregate, relatedValues} from './knott/core/aggregate.js';
const result = await runAggregate(knott, {
  source: 'games', relation: 'play_records', operation: 'count'
});
const playCounts = relatedValues(result);
const unplayed = (await knott.get('games')).filter(knot => playCounts.get(knot.id) === 0);
```

For reactive charts or headless consumers use `mountHeadlessWeave` with the saved configuration. Connected owner Threads retain their baseline; related record changes recalculate the result. A single join builds a map in one pass through the selected owners and matching child records. No arbitrary joins, recursive calculations, date-valued min/max, independent related-Thread filters, calculated schema Fields or automatic filtering of Workbench records by derived values are implemented yet. No changes to a project's source records are needed beyond defining an inverse Relation if one is absent.

## Participation through multiple Reference paths (1.5.0-alpha.2)

A Relation can use `reference: expansions_used.game` (Structured List item Reference) or an ordinary Reference. `additionalReferences` is an optional list of distinct paths in the same related String pointing to the same owner String. In Workbench choose Reference field and Also match. Each incoming Knot belongs to an owner once even when repeated in a list or matched by several paths. Conditions apply to the incoming Knot once. In per-owner Aggregates the `relatedCount` counts distinct incoming Knots in the selected owner population; `relatedMembershipCount` counts owner/child pairs. Overlapping groups cannot be added to obtain a session total and donut presentation falls back to a table. Coverage groups remain exclusive. For session totals use a Counter or Count Aggregate on the session String itself. A Page Thread on the owner String still filters owners, not the related String. No historical inference or data rewrite occurs.
