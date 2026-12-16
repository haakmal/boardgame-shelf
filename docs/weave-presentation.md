# Weave presentation

Knott 04.12.3 separates a Weave's appearance from its operation. Loom configures behaviour; Fabric and its theme determine appearance. A Weave is still the same saved object. No Widget manager, schema change, dependency or new workspace is required. The [design charter](principles.md) and [capability baseline](capability-baseline.md) remain in force.

## Choose a presentation in Loom

Open an existing Weave, or create one. Under **Presentation**, choose:

| Mode | Use |
| --- | --- |
| Block | Original bordered, vertical component. Default for every existing Weave. |
| Inline | Borderless, wrapping row for toolbars, filter groups and actions. |
| Compact | Borderless vertical component with reduced spacing and smaller read results. |

Preview, Save and Publish as before. The saved configuration follows its existing ID, so ordinary placed embeds need not be replaced. A change to presentation is not a change to the String, conditions, Thread, input values or result count. `presentation: inline` and `presentation: compact` are optional YAML properties; the default Block selection can be omitted. All six Weave types support the three visual modes. Titles, field labels, validation, feedback, links and keyboard controls remain available. A large form may still need its own space, even Inline.

The Loom preview remounts when its author edits the configuration, as it did before. On a mounted website, a presentation-only saved configuration update does not remount Input or Filter controls, or connected consumers; unfinished input and active visitor filters stay intact. Existing source-refresh behaviour still applies (including clearing a previous random draw when data or configuration is refreshed).

## Override one placement

The theme can override the saved visual mode for a particular occurrence without altering YAML or creating a draft. Use the same saved ID in two places with different layouts:

```html
<link rel="stylesheet" href="./fabric/weaves/style.css">
<section class="knott-weave" data-knott-weave="game-count"
  data-knott-presentation="inline"></section>
<section class="knott-weave" data-knott-weave="game-count"
  data-knott-presentation="compact"></section>
<script type="module" src="./fabric/weaves/embed.js"></script>
```

`data-knott-presentation="block"` explicitly selects the original layout. Without this attribute the placement follows the saved mode. `generateEmbed(id, {presentation: 'inline'})` can generate an override; ordinary Copy embed from Loom follows the saved mode. The existing path and publishing conventions still apply. Load the stylesheet once, before theme overrides, and use one mounting owner. For programmatic mounts use `mountWeave(root, {...options, presentation: 'inline'})`. This API option has priority over saved mode. `mountWeaves` reads placement attributes and passes them as configuration overrides. No override can change behaviour or grant write access. Invalid modes report a clear error.

## Theme CSS

The runtime sets `data-knott-presentation-resolved` on a mounted root for Inline and Compact, and removes it for Block and on disposal. The authored `data-knott-presentation` attribute is not changed. The original `.knott-weave` and descendant class hooks remain available. Modes use the theme's existing neutral colour and type tokens; no new palette or assets are required.

```css
.catalogue-toolbar .knott-weave[data-knott-presentation-resolved="inline"] {
  flex: 1 1 auto;
  gap: .75rem;
}
.catalogue-toolbar .knott-weave-count {
  font-variant-numeric: tabular-nums;
}
```

Style the title, result, filter fields, action and status with the documented [runtime hooks](../fabric/weaves/README.md). Keep form labels, keyboard focus, disabled state, validation messages and save feedback visible; do not clip overflow on essential controls. Test narrow screens, system colour mode and long category labels. The layout deliberately does not invent new filtering controls or change the saved configuration.

## Headless read Weaves

Headless is a developer integration, not a saved visual mode. It is available for Randomiser, Counter, Filtered list and [Reference matcher](reference-matcher.md). Filter and Input still need their existing controls and validation lifecycle; a theme can contribute its own filter conditions directly to a Thread, or use existing Input controls for writes. A headless read has no HTML output, no hidden form, no automatic draw and no implicit writes. The theme owns its output, error handling, action and accessible status. The saved configuration is supplied explicitly: `loadWeaves` loads it, and the caller owns remounting when that configuration or context changes. It is not automatically mounted by `data-knott-weave`.

Example for a theme controller in `fabric/`, with an existing client and registry shared by its Filter and other consumers:

```js
import {loadWeaves, mountHeadlessWeave} from './weaves/runtime.js?v=0.6.0-rc.5&patch=04.12.3';

const config = (await loadWeaves(knott)).find(w => w.id === 'game-picker');
const button = document.querySelector('#pick');
const message = document.querySelector('#picker-status'); // role="status"
const results = document.querySelector('#picker-results');
button.disabled = true;
const stop = await mountHeadlessWeave({
  knott, threads, config,
  onStatus(state) {
    if (state.status !== 'ready') {
      button.disabled = true;
      results.replaceChildren();
      message.textContent = state.error || 'Loading…';
    }
  },
  onResult({matchingCount, result}) {
    button.disabled = matchingCount === 0;
    message.textContent = `${matchingCount} matching games`;
    const picks = Array.isArray(result) ? result : result ? [result] : [];
    results.replaceChildren(...picks.map(game => {
      const item = document.createElement('article');
      const title = document.createElement('h3');
      title.textContent = game.title ?? game.id;
      const meta = document.createElement('p');
      meta.textContent = `${game.min_players ?? '—'}–${game.max_players ?? '—'} players`;
      item.append(title, meta);
      return item;
    }));
  }
});
const draw = () => stop.draw();
button.addEventListener('click', draw);
// On teardown: button.removeEventListener('click', draw); stop();
// The registry owner disposes threads after all consumers stop.
```

Use the same registry and client as the page's Filter Weaves and Fabric collection, and set `fromThread` in the Randomiser's configuration. With no `fromThread`, the read is independent. The read's own conditions and selected IDs still apply. Pass `context` for existing page-value conditions. An initial or refreshed Randomiser result is null, even with multiple results configured; `stop.draw()` performs a draw explicitly. It returns the usual result object (or undefined after disposal, supersession or an error). One-result draws remain Knot-or-null; multiple draws return an array. Filtered lists return the matching array, Counters return a number, and Reference matchers return ranked rows with derived coverage metadata. `onResult` receives `{inputCount, matchingCount, matches, result}`. `onStatus` receives `{status: 'loading' | 'ready' | 'error', error?: string}`. Both callbacks are required and should be synchronous. A failed read does not deliver an unrestricted fallback; clear stale content and disable actions in the status callback. Dispose unsubscribes and prevents obsolete results. A shared registry belongs to its caller; a privately created registry is disposed with the mount. The supplied config is not automatically reloaded when saved YAML changes; remount after changing its settings. A source or manifest refresh can rerun the supplied configuration and clear a previous selection.

`mountHeadlessWeave` does not need a DOM or a manifest read for presentation. It uses the same validation, selection, subscription and draw lifecycle as visible read Weaves. No new data requests are needed for a visitor change to an already-loaded Thread. For custom views that need no saved Weave-specific operation, a direct Thread subscription is still simpler. For individual Fields, use the returned record objects and safe text/media rendering as described in [Connected Weaves and Fabric](connected-weaves.md#design-with-individual-fields). This is not network field projection or a new template language.

Boardgame Shelf 01.9.4 retains the established catalogue, single-result built-in picker and Played workflow. Extra placed Weaves can use the new modes. The theme's own connected catalogue and playing-time controls remain the next theme increment, 01.10; player-count logging remains 01.10.1.
