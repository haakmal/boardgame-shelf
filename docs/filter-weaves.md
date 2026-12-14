# Filter Weaves

Since Knott 04.12.1, **Filter** creates interactive controls contributing to a named Thread. It is not the existing **Filtered list**, which still displays matching Knots using its saved conditions. The stored type for Filter is `filter-controls`; the old `filter` type is unchanged. See [Threads](threads.md) and the [terminology](terminology.md).

## Make a filter

1. In Loom choose **New weave**, give it a Name, choose Type **Filter**, then choose the source String.
2. Give its Thread a name such as `shelf`. The Thread is local to the page and shares one String. Use the same name and source for Filters that should act together. A name using another String on that page is an error.
3. Under **Controls**, choose **Add control**. Select a control kind, label and compatible field(s). Add other controls, reorder using Move up/Move down, or remove them. Labels are editable and independent of field keys.
4. Add optional **Fixed conditions**. They remain active when a visitor clears the controls. Existing Page value conditions also work when the page supplies their values; use Preview values to test them.
5. Try the generated controls in Preview, inspect the matching count and the first 20 matching Knots, then clear filters. The preview never writes Knots or persists visitor values. Save stores the configuration as a browser draft, not the preview selection.
6. Use Copy embed or View code and place the saved-ID embed outside the generated content slot of your HTML. Publish the configuration and commit any HTML edits normally. The standard embed loader creates a page-local Thread registry for the Filters it mounts together. Refresh your browser after updating Knott so that the stable embed loader and stylesheet are current.

The same widget is used in the preview and on the public page. Public Filter Weaves show controls and a matching count, not a second list. Since 04.12.2, other read Weaves and the standard Fabric renderer can explicitly consume the same Thread. See [Connected Weaves and Fabric](connected-weaves.md). The Boardgame Shelf toolbar and custom picker remain independent until 01.10.

## Controls

| Control | Eligible field types | Behaviour |
| --- | --- | --- |
| Search | Text, Text area, Markdown | Case-insensitive substring match on one field |
| Single selection | Text, Select, List, Reference | One exact value; List uses whole-item matching |
| Multiple selection | Text, Select, List, Reference | Any selected value in this control |
| Exact number | Number | Equal to the entered number |
| Minimum value | Number | Greater than or equal to the entered number |
| Maximum value | Number | Less than or equal to the entered number |
| Numeric range | Number | Inclusive From and To; either may be empty |
| Value within range | Two distinct Number fields | Minimum field <= entered value <= maximum field |
| Date range | Date | Inclusive From and To; either may be empty |
| Toggle | Boolean | Checked restricts to Yes or No as configured; unchecked imposes no restriction |

Selection options come from the unfiltered source snapshot, not the currently matching subset, so visitors can change combinations without losing choices. Select options use schema labels where present; reference options currently show stored IDs. Values no longer present after a source change remain visible as unavailable selections until cleared. List option duplicates differing only by case are merged, consistently with existing whole-item matching. Inverse relation fields are excluded; no cross-String aggregate controls are added. Numeric controls accept typed numbers rather than assuming units; put the unit in the label when needed (e.g. Time available (min)).

Active controls combine with AND, including fixed conditions. Multiple selected categories within one control use OR. Blank inputs and unchecked toggles impose no restriction. Missing values do not qualify under active comparisons. Zero and false retain their types. A reversed range or invalid number leaves the last valid filters applied and shows explicit feedback. Zero matches is a valid empty result, never a fallback to all Knots. Clear filters affects only that Filter Weave's visitor controls, preserving its fixed conditions and other Filters on the same Thread.

## Example: choose a game

| Label | Control | Field(s) |
| --- | --- | --- |
| Players | Value within range | Minimum players / Maximum players |
| Type | Multiple selection | Categories |
| Time available (min) | Maximum value | A numeric maximum or single playing-time field |

Choose the actual field names in your Games schema. If your duration is stored as text, a numeric maximum cannot interpret it safely; configure a numeric field first rather than silently converting text. For games with separate numeric minimum/maximum durations, choose the maximum duration for a conservative time budget. You may also include Available as a fixed condition or an optional Toggle.

Illustrative saved YAML (keep existing saved Weaves; use your actual field keys):

```yaml
- id: game-filters
  name: Game filters
  type: filter-controls
  source: games
  thread: shelf
  filters:
    - field: available
      operator: eq
      value: true
  controls:
    - id: players
      kind: range-contains
      label: Players
      minField: min_players
      maxField: max_players
    - id: category
      kind: multiselect
      label: Type
      field: categories
    - id: time
      kind: maximum
      label: Time available (min)
      field: play_time
```

Existing configurations need no migration. The Filter’s `thread` and controls stay inactive when switching to old types; a consumer connects separately with `fromThread`. Changing the source String confirms before clearing incompatible settings. A Filter does not use the legacy selected-Knots or result-label settings. These remain available when returning to the prior type.

## Developer use

`knott/core/filter-controls.js` exports `filterKinds`, `filterFields(schema, kind)`, `validateFilterControls(config, schema)`, `filterOptions(control, schema, records)` and `compileFilterControls(config, schema, values, context)`. The compiler returns the existing Thread condition list; it does not implement a separate filtering engine. Values are keyed by control ID: strings for search and single selections, arrays of strings for multiple selections, numbers for numeric controls, `{min, max}` for ranges, and Boolean true/false for checked state. Omitted/blank values are unrestricted. Explicit fixed Page values are resolved before adding the conditions to the Thread.

`mountWeave(root, {knott, config, threads, ...})` accepts an optional explicitly owned registry from `createThreadRegistry({knott})`. If omitted, the individual Filter owns a private registry. `mountWeaves(scope, {knott, threads, ...})` shares a lazily created registry across its Filter mounts, or uses the supplied registry. Keep one mounting owner for a section. Dispose the mount to remove its contribution; dispose the owning registry at page teardown. Pass the same client to registry and mount, respecting published-only versus draft-aware data policy. Since 04.12.2, connected read Weaves also use the same registry. Input remains independent.

The public standard loader continues to read published configuration and data, separate from the Input writer. Loom previews use the same draft-aware client and visibility-aware subscriptions as before. The Thread exposes `sourceSnapshot()` for read-only unfiltered options, avoiding additional requests. Existing `runWeave()` remains the synchronous operation for legacy read types; Filter controls instead contribute to a Thread through their mounting function.

Styling hooks: `.knott-filter-fields`, `.knott-filter-control`, `.knott-filter-range`, `.knott-filter-options`, in addition to the established Weave classes. No new dependencies. Existing themes can override the optional stylesheet. More presentation options are planned for 04.12.3. Declarative Fabric connections are described in [Connected Weaves and Fabric](connected-weaves.md).
