# Boardgame Shelf 01.10 — Connected catalogue

Requires Knott 04.12.3. The catalogue, picker and extra Weaves can now share a Thread. Existing sites work without adding a new saved Weave. No data migration or core changes are required. See the [design charter](../../../../docs/principles.md) and [Connected Weaves guide](../../../../docs/connected-weaves.md).

## Use the catalogue

Search remains above the shelf. Filters expands the controls, including the existing Neglected condition, Unplayed only and optional availability and time restrictions. Active restrictions remain visible outside the panel. Clear filters resets the controls in the panel but not the search text, fixed saved conditions or filters in separately placed Weaves. Clear the search box separately. Sorting and Shelf/Table selection affect presentation, not Thread membership or draw probability. Unknown durations sort last in either direction.

The standard fallback keeps the original Players and single Type controls. The optional Filter Weave can provide multiple selection and any other schema-aware controls. The built-in search and play-history filters always remain available. Neglected still means absent from the latest `recentPlays` events; Unplayed means no recorded plays. Both may be active together. Unavailable games remain in the catalogue unless a filter excludes them. The picker applies its own saved conditions as well.

The picker displays the eligible count. Draw count defaults to the saved Randomiser's Results per draw (one when omitted). You can choose 1, 3, 5 or the saved count for this visit. A one-game draw opens the existing selection and Played action. Larger draws create a shortlist of distinct games, capped by the eligible pool. Choose opens that game's existing actions; neither drawing nor choosing writes a play. Filters invalidate a shortlist. Recording a play refreshes the history contribution and keeps the existing selected-game Input and its feedback. Actual player-count recording is available in 01.10.1; see [Play logging](PLAY-LOGGING.md).

## Map your existing duration fields

Open Workbench, select Games and inspect Fields. Find the **keys** of the existing numeric duration field(s), not just their labels. All durations are positive numbers in minutes. The optional default roles are `duration: 'playing_time'`, `minDuration: 'min_time'`, `maxDuration: 'max_time'`. If these match your schema, do nothing. Otherwise merge the relevant roles into the existing `fields.games` mapping in `fabric/themes/boardgames/settings.js`. For example:

```js
// A property inside the existing settings object; retain other field mappings.
fields: {
  games: { duration: 'minutes' }
}
```

Or, for a numeric range:

```js
fields: {
  games: { minDuration: 'minimum_minutes', maxDuration: 'maximum_minutes' }
}
```

Use your own keys in place of these examples. Do not create duplicate `fields` or `games` properties. Numeric range values take precedence over the single duration when present. The maximum duration determines whether a game fits a time budget. A minimum-only duration displays as `30m+` but does not qualify for a maximum-time filter. Reversed ranges and nonnumeric values are unknown. When no numeric time is available, duration metadata and its fallback filter are omitted; time sorts are unavailable. Text such as `30–60 min` is not silently parsed. There is no need to modify old play records.

## Connect a Filter Weave

1. In Loom create **Filter**, choose Games, and set Thread to `shelf`. (The theme's optional `thread` setting defaults to `shelf`; use the same name throughout.)
2. Add **Value within range** labelled Players, with the existing minimum and maximum player fields. Add **Multiple selection** labelled Type, using the existing categories or mechanics field. Add **Maximum value** labelled Time available (min), selecting the numeric duration or maximum duration field. Add any other controls desired, such as difficulty or expansion status. Optional fixed conditions affect all consumers of this Thread, not just the picker. Leave availability out of fixed conditions if unavailable games should remain visible on the shelf.
3. Save. Copy the actual saved ID from View code or Copy embed. Publish, or use the same browser's local drafts for a source preview.
4. Merge the optional `filters` ID into the existing `weaves` object in `fabric/themes/boardgames/settings.js`. Do not replace the actual picker or Played IDs. Example:

```js
thread: 'shelf',
weaves: {
  filters: 'game-filters',
  picker: 'YOUR-EXISTING-PICKER-ID',
  played: 'YOUR-EXISTING-PLAYED-ID'
}
```

5. Refresh the theme. It places the Filter inside its existing panel in Compact presentation. The old Players, Type, Time and Availability controls are hidden while a valid saved Filter is connected. Search, history, sorting and the view toggle are retained. Add more controls in Loom without editing the theme. The theme displays the active values and retains the common Clear filters action. An invalid or missing configured Filter displays a diagnostic and uses the built-in controls. During initial Filter loading, the picker waits for that configuration. If a Thread cannot be evaluated, the picker is disabled; when only the built-in catalogue is in use and its schema read fails, the theme explicitly falls back to that catalogue.

## Connect the picker and other Weaves

The existing picker remains valid. In Loom, open its Randomiser, choose Games and optionally set Thread to `shelf`. The theme connects its own picker to its catalogue Thread even if this setting is blank. A different explicitly named Thread is rejected with a setup message rather than silently changed. Keep existing saved conditions and selection; Availability is Yes or Expansion is not Yes can remain local to the Randomiser. Set Results per draw to your preferred default. Save/publish; no HTML change is required.

For an additional Counter or Filtered list, set String to Games and Thread to `shelf` in Loom. Place the saved embed section inside the existing `data-bg-extra-weaves` area of the authored homepage, outside the publisher's content slot. The theme mounts this area with its own shared client and Thread registry. Do not add a second independent loader for those same sections. Existing independent extra Weaves remain independent; a Filter placed there using `shelf` now contributes to the catalogue. Other Strings and Threads remain separate. Use unique placements to avoid duplicate controls. See [Weave presentation](../../../../docs/weave-presentation.md) for styling and placement options.

## Verification and rollback

Run `npm run check` using Node 24. In the source preview and deployed page, check player count, multiple categories, mapped time budget, clearing, empty results, a connected Counter, one and multiple draws, changing sort, both views, narrow widths, appearance, details, expansions, Played and Direct Push. Check that visitor filtering never adds a pending draft. Saved Weave edits still follow the normal Save and Publish workflow. The theme uses one page-local registry; changing filters performs no additional collection/schema reads in the controller test. The existing search and play-history semantics are expressed as ID conditions using the Thread evaluator, not as a second stored collection. The theme's ID groups may require more CPU on very large collections; this is not a browser-latency benchmark.

No change is made to your authored homepage, settings, schemas, records, saved Weaves or storage. To roll back, revert the 01.10 update commit and remove any new duration role mappings you manually added to settings (older theme versions reject those roles). The optional `filters`/`thread` settings can also be removed. Core 04.12.3 continues supporting your saved Filters. Do not clear storage or delete unrelated drafts.
