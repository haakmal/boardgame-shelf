# Protected capability baseline

This is the non-regression contract for development after the 04.11 archive (Boardgame Shelf 01.9.1). These are behaviours to retain, not a claim that every possible browser or deployment scenario has been verified. The maintainer reported successful 04.12 checks under Node 24 and accepted 04.12.1 functionality. Hosted deployment and custom repository/browser behaviour are not independently verified by the release tooling. Require a clean Node 24 check and successful deployment for each subsequent increment.

| Area | Protected capabilities |
| --- | --- |
| Workbench | String creation/removal/export; Knots/Fields/Presentation; Table/List, search, sorting, ordering, overflow and keyboard controls; inspector, Form/Source; unsaved work and workspace continuity. |
| Schema | Existing typed fields, defaults, required/optional values, reference restrictions, conditional visibility, native/inverse relations, display labels and validation. |
| Knots | Create, duplicate, edit, delete, stable IDs, slugs and Entry only. Entry-only records and Strings with pages disabled remain available as data. |
| Loom | Existing Randomiser, Filtered list, Counter and Input types; conditions, named Page values, selection and labels, live preview, stable saved IDs, legacy inline and saved embeds, save and publish. |
| Input | Form, Button, Number, Text area and Toggle; Add/Update; explicit context and presets; no writes from preview; validation, duplicate submission protection, expected-field conflict detection and unfinished input preservation. |
| Data API | Existing public methods and return contracts, safe record copies, subscriptions, storage keys, reference resolution and local draft precedence. |
| Repository | Connection, review, draft export, reconciliation, non-forced Git commits, publication receipts and credential separation. |
| Publishing | Static pages, stable paths, project prefixes, metadata, route checks, authored HTML and assets, optional compiled data, integrity checks and YAML fallback. |
| Fabric | Three-file minimum theme, existing theme registration/selection, custom templates, existing embeds, shared renderer, source preview and standalone use of the API. |
| Performance | Bounded parsed cache, in-flight deduplication, safe invalidation, selective rendering, cached search, event delegation, deferred hidden workspace work and progressive theme initialisation. |
| Appearance | Existing navigation, controls, keyboard support, responsive layouts and Light/Dark/Automatic. |
| Boardgame Shelf | Shelf/Table, search, filters, sorting where existing, picker and saved restrictions, expansion relations, play counts/recency, Played, Direct Push, theme appearance, homepage and custom field mappings. |

## Acceptance rules

An optional feature must leave existing configurations functioning without edits or migrations. No regression is resolved by removing a capability or by simply changing an expected test result. Update version assertions only when the version changes; keep old behavioural tests. Test both standard and customised reference applications using isolated fixtures, not the user's actual content. Check real-browser layout, keyboard and mobile behaviour before deployment acceptance; passing a DOM harness does not establish real-browser performance.

For Threads, test source isolation and per-client read policy, one shared source read per refresh batch, AND between contributions and OR only in explicit groups, no implicit fallback on zero matches, safe immutable snapshots, unrelated changes, changed data/schema, pending refresh races, failure recovery, cleanup, and no data writes. Existing Weaves without a Thread must remain independent. 04.12.1 adds the separate Filter type: schema-aware controls, shared contributions, typed values, automatic options, clear retaining fixed conditions, live preview without writes, preserved active selections on data updates, and independent legacy Weaves. 04.12.2 protects opt-in connected read Weaves and Fabric, no new reads on visitor filter changes, local conditions, unique multi-result draws and the legacy Knot-or-null contract, static fallback and ordinary published links, Thread isolation, unchanged dormant settings, independent Input and one shared registry per page.

See the [design charter](principles.md) for release gates and [Threads](threads.md) for the current API.

04.12.3 protects the legacy Block default, opt-in presentation and placement overrides, labels/feedback, preservation of active Filter and Input controls across style-only updates, headless read results and explicit random draws, error/status delivery and teardown. No hidden write controls or new data writes.

04.13 protects the three-file theme default, optional validated contracts, existing settings.js, per-theme atomic overrides and reset, compatible Field role selection, draft-aware source previews, active-theme and saved-Weave Thread discovery, manual names, and non-executing metadata inspection. The publisher rejects invalid explicit mappings before replacing the last good build.

04.13.1 protects opt-in static/live authored Field scopes and repeat templates, shared Thread snapshots, fixed-filter initial output, named layouts per theme, bounded partials and the collapsed theme configuration. Existing source templates and saved settings remain valid; binding errors and missing selected layouts stop publication before replacing output.

04.13.2: optional Regions, reference-theme appearance controls, and native disclosure sections must preserve existing layouts, authored content, configuration and Input state. See [Regions](regions.md).

04.14: protect the handbook chapter/outline reader, stable legacy guide IDs and anchors, safe Markdown rendering and opt-in project-scoped remembered Workbench access. Default tab-only login, password-verifier invalidation, sign-out, independent repository credentials and existing drafts remain protected. The 04.13.2 reconciled template is the accepted baseline; retain authored embeds and theme layouts. No new capability cycle is opened by this consolidation.
