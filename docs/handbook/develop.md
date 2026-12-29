# Extend and maintain

Knott's public API is available when declarative HTML and configured Weaves are not sufficient. Boardgame Shelf is an example of a more specialised controller: it derives play counts and recency from sessions, shares a Thread between its catalogue and picker, and uses Input for explicit play logging.

## Read the data in JavaScript

From a script at the project root, import the data client and access individual Fields:

```js
import { knott } from './knott/core/knott.js';
const game = await knott.get('games', 'azul');
const sessions = await knott.get('plays');
const count = sessions.filter(play => play.game_id === game?.id).length;
document.querySelector('#game-title').textContent = game?.title ?? '';
document.querySelector('#play-count').textContent = String(count);
```

The API returns ordinary data copies. It can also read schemas and the manifest, subscribe to changes and validate writes. `add`, `update` and `remove` stage drafts rather than silently publishing. A custom controller should preserve expected-field checks, handle errors, and dispose subscriptions when unmounted. Use the same client and registry as other mounted components; do not start duplicate read engines.

## Reuse existing interaction logic

Use configured Weaves rather than recreating random selection or filtering. Headless read Weaves provide results to a controller with no generated markup; the controller owns rendering, status and explicit draw actions. A Thread has one source String and a page-local lifetime. Filtering does not create drafts. Related session data can inform theme conditions without turning a Thread into another data store. For a customised Boardgame Shelf, keep play history derived and retain the explicit Played Input workflow.

See [Data API](../api.md), [Thread API](../threads.md), [headless read Weaves](../weave-presentation.md#headless-read-weaves), [runtime hooks](../../fabric/weaves/README.md) and [custom patterns](../weave-patterns.md) for exact signatures, ownership and versioned module paths.

## Keep the design coherent

Use the standing [design charter](../principles.md) and [protected capability baseline](../capability-baseline.md). Preserve shared UI tokens, action hierarchy, native controls, hints, keyboard focus and density. Accents and accessibility preferences apply to authoring; Fabric retains its own design. For a collapsible settings section, the shared native disclosure component uses a clickable heading, caret, border, divided content and inset spacing. Use it for sections, not for menu popovers or field help. Fabric retains the theme's own visual identity.

The designer can write HTML and CSS directly; a simple site should not acquire dependencies because a more elaborate theme needs them. Keep generated artifacts disposable and public configuration free of secrets. A theme is trusted code, not a security sandbox.

## Update an existing project

Knott's checked overlays list exact paths and before/after hashes. Use the package matching the installed release, extract outside the repository, preview, apply, run `npm run check`, review the diff and commit only the manifest paths. Do not replace the whole customised repository. Stop on a mismatch: compare the actual file with its intended changes, especially authored theme templates and embeds. Reconcile rather than bypass checks.

For example, the final 04.13.2 reconciliation preserved the authored `available-game-picker` embed in an Index template. A later maintenance package should not change that template merely to update documentation. Content, schemas, settings, root homepage and saved Weaves belong to the project. Keep independent backups of unfinished browser work.

## Release and verify

The stable product uses major.minor.patch. See [release policy](../stable-releases.md).

Run the complete isolated tests and prefix build; inspect actual browser rendering, narrow screens, keyboard interaction, Light/Dark and deployment. A DOM harness is not a visual browser test. Verify the installed release and successful GitHub Check and Publish before treating it as accepted. Revert an update commit to roll back code; preserve unrelated content commits and drafts.

The 04.14 consolidation introduces no data migration or new theme requirement. Existing guides remain in the reference navigation for detailed recipes, APIs and release history. The handbook is the current reading path; version-labelled historical passages document earlier decisions rather than prescribing a new installation.

**Reference:** [Updates](../updating-knott.md), [verification history](../verification.md), [contributing](../../CONTRIBUTING.md), [release history](../updates.md), [04.14 release notes](../../knott/updates/04.14.md).
