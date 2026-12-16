# Reference matcher Weaves

Knott 04.15 introduces a read-only Reference matcher. It measures how many of each candidate Knot's references appear in a visitor's selection. It is useful for recipes, projects that require materials, or records with shared references. It is not a new Field type or a change to Thread snapshots.

## Configure in Loom

Choose **New weave**, enter a name and select **Reference matcher**. Choose the source String and **Match field**. Loom lists direct reference Fields and reference subfields of Structured lists; the target String of that Field provides the selectable Knots. For example, in Recipe Book choose Recipes → Ingredients / Ingredient. You do not enter a separate target String or an arbitrary data path.

Choose the default **Closest matches** or **Complete matches** mode. Optional fixed Conditions, Selection and labels, and an existing From Thread restrict the candidate pool as for other read Weaves. Use the preview to select references, examine the counts and missing labels, and change the mode. Visitor selection is temporary, never stored as `selectedIds` or a draft. Save and publish the Weave configuration in the ordinary way. Use Copy embed for the standard controls and results.

Example saved configuration (adapt IDs to your project):

```yaml
- id: ingredient-finder
  name: Cook with...
  type: reference-matcher
  source: recipes
  matchField: ingredients.ingredient
  matchMode: closest
```

## Matching rules

A candidate's denominator is its distinct nonempty reference IDs in the chosen Field, not the number of Structured list rows or the size of the visitor selection. The same reference used twice counts once. The numerator is the number of those IDs selected by the visitor. The exact score is numerator / denominator, between zero and one; only the visible percentage is rounded. Closest matches excludes zero-overlap records, sorts by descending score and then descending matched count, and retains source order for exact ties. Complete matches additionally excludes any candidate with missing references. No selection and candidates with no references yield no matches. A direct reference can only match completely.

The mounted selector shows target Knot labels (with IDs to distinguish duplicate labels), not free-text ingredient names. Unknown selections are ignored by a mount, and deleted target IDs are removed on refresh. Missing IDs stored on a candidate remain missing. This release does not infer pantry staples, account for quantities or optional ingredients, or track inventory. Matching is not a guarantee that a recipe can be made in the available quantities.

## Headless theme integration

Use the same Knott client and Thread registry already owned by the theme. Load the saved configuration, mount the Weave, and own the theme's input and output DOM. There are no changes to declarative Fabric bindings. The example below uses imaginary `renderChoices`, `renderResults` and `showStatus` functions provided by the theme.

```js
import {loadWeaves, mountHeadlessWeave} from './weaves/runtime.js?v=0.6.0-rc.5&patch=04.15';

const config = (await loadWeaves(knott)).find(w => w.id === 'ingredient-finder');
const stop = await mountHeadlessWeave({
  knott, threads, config,
  referenceIds: [], // optional initial selection
  onStatus(state) { showStatus(state); },
  onResult(value) {
    renderChoices(value.referenceChoices, value.referenceIds);
    renderResults(value.result);
  }
});
// From theme event handlers:
await stop.setReferences(['flour', 'milk']);
await stop.setMatchMode('complete');
// On teardown: stop();
```

`onResult` receives the usual `inputCount`, `matchingCount`, `matches` (ranked Knot array) and `result`. For this type, `result` is an array of `{knot, match}` rows. Each `match` has `total`, `matched`, `missing`, `score`, `matchedIds`, and `missingIds`. A mounted matcher also supplies `referenceString`, `referenceChoices` (`{id,label}` entries), `referenceIds` and `matchMode`. Build percentages, progress indicators and missing labels from those values. Use safe DOM text setters for labels and titles. Render loading and error states, clearing obsolete results on errors. `setReferences` replaces the selection, `setMatchMode` changes the mode for the current mount, and both return a render promise. Neither writes data. Selection changes reuse the loaded pool and choices; a source/Thread refresh re-evaluates them. Dispose before changing the saved configuration. The generic standard embed provides matching counts, a native progress element and missing labels; theme-specific cards are not part of this core release.

For a pure calculation use `runWeave(config, records, {schema, referenceIds})`. It requires the source schema to resolve the match field and has no target lookup; pass valid reference IDs for that target String. Existing read types retain their result shapes.
