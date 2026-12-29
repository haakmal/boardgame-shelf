# Verification

## 1.1.0 release verification

The four Fabric development checkpoints consolidate into one checked upgrade from 1.0.0. The automated suite covers independent Page routes, composition, navigation, saved Threads, and existing Workbench and Loom behaviour. Real-browser and live-repository deployment are not certified.

## 1.0.0 release verification

The reconstructed 04.20.11 baseline was upgraded and tested with Node 22.16.0: 623 core tests passed, followed by the isolated eight-page / six-knot publication build under a project URL prefix. The compatibility bridge passed 130 focused tests. Node 24 remains the supported project target. These are automated runtime, controller and build tests, not real-browser visual QA or live authenticated deployment.


## 04.3 website-theme verification

On Node **24.22.3**, `npm run check` passes **331 tests**, none failed or skipped, followed by the isolated **eight-page / six-knot** fixture build. This retains the previous 317 cases and adds seven theme/configuration cases, six Appearance controller cases and one custom-theme publication case.

The **52 Workbench tests** now cover separate browser preferences and website drafts, changing a choice back to its saved value, unsaved-close guards, project-relative Preview links, Ctrl/Cmd+S, unfinished inspector input, pending custom registration, preserving newer registered choices, repeated file checks, recoverable missing files and late checks after a dialog is replaced. Publishing sends only its homepage string and cannot overwrite a newer theme selection from an older snapshot. These are controller/DOM harness checks, not visual browser tests.

The theme helper checks optional starter choices, existing custom choices and explicitly empty lists; rejects invalid/duplicate folder names; reads required files freshly; and leaves drafts intact on missing files or read failures. Selection and registration can be staged together in one manifest write. Legacy theme-only/homepage updates and unrelated configuration remain supported.

The **23 publisher tests** include a registered custom theme with distinct collection/detail templates and stylesheet. A real project-prefix build uses those files while retaining the root homepage's authored HTML and saved weave embed. The theme registry is copied with the project manifest. Publication does not rewrite the source homepage or substitute the collection template for it.

Two cache-model tests follow the complete Workbench module graph under `/Knott/` and a real publication at `/renamed-fork/`. They include Appearance, the theme helper, Getting started and the lazy Loom/Input path. Workbench and the Git adapter resolve one current versioned core client; project roots and draft-storage keys remain stable. Public unversioned API paths are still available. These checks model retained old responses; they do not inspect an actual browser cache.

The complete check also passes in a separate customised copy with existing homepage/template embeds, removed public starter themes, deliberately invalid personal YAML and an existing `dist/` sentinel. All checked site/content/output files retain their exact bytes in both runs. The six updated usage/API guides render, their 29 relative links and anchors resolve, and both theme configuration examples validate. A temporary publication of the packaged source renders all 18 guides and serves its pages, styles and module dependencies under a renamed project prefix.

The update overlay is compared with delivered **04.2 / 0.6.0-rc.3** and **04.2.1 / 0.6.0-rc.4**; both reproduce the full release byte for byte. Collection data, schemas, project manifest, saved weaves, homepage, public themes, media, styles and approved branding remain unchanged. The Git adapter differs only in its core import URL; the publisher differs only in its version label. The supplied README prose is retained exactly, with only this increment's release label changed. No dependency or deletion is introduced.

Full browser layout, native keyboard/touch behaviour and live authenticated GitHub deployment remain unverified here. In your existing browser, open Appearance, preview/select a theme, Save, then review and publish that manifest draft through the usual flow. A hosted custom theme's files must be deployed before the workbench can check them; registering a name does not upload a folder.

## 04.2.1 Loom-loading verification

The user confirmed that a fresh request and private browsing exposed the new Input controls while the regular window displayed the old **Input form** label. This patch addresses the cached Workbench/Loom loading path; it does not assume a different local server, port or project directory.

On Node **24.22.3**, `npm run check` passes **317 tests**, none failed or skipped, followed by the isolated **eight-page / six-knot** fixture build. The previous 315 cases remain intact. Two new regressions model a browser retaining old unversioned modules and styles while loading current Workbench HTML. They follow the entry script, static imports, re-exports and lazy Loom import under both `/Knott/` and an actual publication at `/renamed-fork/`.

Both tests fail against a temporary copy of delivered 04.2 and pass with the patch. They verify current release URLs for Workbench, Loom, the Input runtime/helper and relevant styles, one canonical unversioned `knott/core/knott.js` URL, and unchanged project roots. Existing controller and Input tests exercise the resulting imports and draft behavior. These are URL/cache-model and runtime tests; a real browser cache is not inspected here.

The update is compared with delivered **04.2 / 0.6.0-rc.3**, and applying it reproduces the full source exactly. Production behavior changes are confined to asset-reference queries. Core data/Git modules, browser storage keys, schemas, records, saved weaves, homepage, public themes, styles and approved brand artwork remain unchanged. The Workbench HTML retains its existing markup apart from three asset references. The supplied README prose remains intact, with only the release label updated for this patch. No dependencies or file deletions are introduced.

Reload the updated Workbench HTML once after applying the patch, using a temporary page query or the documented Disable cache option if needed. No site-data reset is required. Existing hand-authored public embed tags and a custom server's cache headers are outside this patch; the verified loading path is Workbench to Loom and its Input dependencies.

## 04.2 Input-controls verification

Tested on Node **24.22.3**. `npm run check` passes **315 tests**, none failed or skipped, and builds **eight pages from six knots** with a repository URL prefix. The suite retains the previous 284 cases and adds 31 focused checks across Input configuration, runtime controls, Loom and publication.

The **31 Input runtime tests** cover the existing full-form behavior and new compact controls: typed creation values, hidden required fields, references, local Today values, zero/false, numeric bounds and defaults, latest-draft adjustments, expected-field races, changing filter eligibility, stale edits, storage failure/recovery, duplicate-create prevention, subscription cleanup and no-write previews. Multiple sections can reuse one saved Button configuration with different page values. Mounted context remains fixed through data refreshes; explicit disposal/remount accepts new values. Malformed context in one section leaves its valid neighbour working.

The **35 Loom tests** cover the five controls, compatible fields, positive/negative steps, optional supplied values, named targets, typed presets, temporary Preview values, source changes, required fields and preserved editing state. Existing saved forms retain their IDs and behavior. Six configuration tests cover safe data-only context, validation and the Today preset when Sydney and UTC have different calendar dates. These are controller/DOM harness tests, not visual browser tests.

The **22 publisher tests** include context values containing quotes, HTML-like text and literal asset-reference text. Publication preserves these values while correctly rebasing the embed stylesheet and loader under `/renamed-fork/`. The published Input dependency is included. Test fixtures remain isolated from custom website HTML and data. The complete check also passes in a separate copy with existing embeds, removed starter themes, deliberately invalid personal YAML and an existing `dist/` sentinel; checked content and output retain their exact bytes.

All **13 recipe configurations** validate and mount against the current sample schemas. The six compact examples simulate Played, increment, decrement, number entry, text area and toggle with zero `add()` or `update()` calls. All 12 documented style hooks are present. The 12 edited guide/changelog documents render, and their **88 relative links and anchors** resolve. A temporary publication renders all **18 guides**, resolves **29 JavaScript modules** including the dynamically loaded Loom, and passes **56 local HTTP checks** for source setup, published pages, guides, styles and modules.

The update overlay is compared with delivered **04.1 / 0.6.0-rc.2** and reproduces the full source byte for byte. Collection data, schemas, manifest, saved weaves, homepage, public themes, media, approved branding and core data/Git modules remain unchanged. The publisher differs only in its version label. Reversing exactly three documented README replacements reproduces the supplied attachment exactly, retaining its wordmark, introduction and Ideology section. There are no file deletions or new dependencies.

Full browser layout, native keyboard/touch behavior and a live authenticated GitHub deployment remain unverified here. Use the existing browser/fork acceptance steps below, adding one live save from each new Input control and checking the resulting draft in Workbench on the same site.

## 04.1 publishing-fixture verification

Reproduced the reported release 04 failure exactly: adding an existing weave to `fabric/themes/index/index.html` makes the old saved-embed test fail with **`4 !== 2`**. The old fixture copied that template, added its own embed and counted both pairs of stylesheet/script references.

The corrected shared fixture uses test-owned page templates and content with real application modules. Targeted publisher checks pass **21/21**. Single- and two-embed cases cover the homepage, collection page and individual record page under a repository URL prefix, retaining exact asset counts, distinct IDs, working paths and unchanged source HTML.

On Node **24.22.3**, `npm run check` passes **284 tests**, none failed or skipped, and builds **eight pages from six knots**. The same command also passes in a separate customised copy with existing embeds in all three page placements, removed public Editorial/Table themes, deliberately invalid personal manifest/data/saved-weave YAML, and an existing output sentinel. The fixture build still succeeds, and all checked website/content/output files retain their exact bytes in both runs.

The update overlay is checked against **04 / 0.6.0-rc.1** and reproduces the full release exactly. All website, theme, content, Workbench, Loom and brand files are unchanged. The publisher differs only in its version label. The new fixtures are under `knott/tests/` and remain excluded from published website output.

This fixes the application's verification setup. A real site build still uses and validates that site's own data and templates; `npm run check` is not a substitute for that build. Browser and live deployment acceptance remain as described below.

## 04 release candidate verification

Tested on Node **24.22.3**. `npm run check` completes with **283 passing tests**, none failed or skipped, followed by an isolated project-prefix build of **eight pages from six knots**. This retains the previous 253 cases and adds 30 focused cases for shared field values, reference rendering, extracted utilities, onboarding, guide rendering, local serving and published documentation.

The existing core, Git reconciliation, Input weave, embed, publisher, Workbench and Loom checks remain in the suite. New reference regressions use two fields pointing to the same collection with different display labels, self-references, zero/false labels and actual generated pages. The field helper tests cover cloned defaults, typed input, missing values and invalid numeric input.

Onboarding checks confirm normal startup remains unchanged, the guide reopens without writing drafts, existing record and weave input survives, repository and publishing actions reuse their existing dialogs, project-editor guards apply, tokens do not appear in the guide, and explicit `?setup=1` links work. The form and appearance extractions retain existing controls, storage keys and theme behaviour. The public TAR helper remains available through its previous import.

The documentation reader's seven tests cover its fixed guide map, project prefixes, source-relative links, headings, tables, literal code, escaped raw HTML, rejected unsafe links and load failures. A fresh temporary publication includes and renders all **18 guides**. Its local links, internal headings, reader assets and module dependencies resolve under a renamed repository prefix. The reader intentionally supports the existing small Markdown renderer with added tables and heading anchors; it is not a complete CommonMark implementation.

The local server's five tests cover files and folder indexes, JavaScript MIME types, HEAD requests, redirects, missing pages, read-only methods, path boundaries, hidden files, symlinks, local host checks and command options. It binds to loopback and only serves files; it does not implement saving or publishing.

`npm run check` leaves all **138 checked source/output files** byte-unchanged. A separate isolated run with deliberately invalid personal collection YAML and an existing `dist/` sentinel also preserves both: the verification build uses its own fixture data. The new workflow has read-only repository permissions; the existing deployment workflow is unchanged. No live workflow run is claimed here.

The update is compared with the delivered **03D / 0.5.0** source. Applying it to that baseline reproduces the full release byte for byte. Collection data, schemas, manifest, saved weave configurations, homepage, public themes and media remain unchanged. All seven brand asset/CSS files, the Workbench wordmark markup and its asset references are unchanged. There are no file deletions, content migrations or new runtime dependencies.

A final smoke check from a temporary copy of the packaged source resolves **27 JavaScript modules** from Workbench, the guide reader, the website and the embed loader. All **61 local HTTP checks** pass, covering source setup/docs, generated clean pages, Workbench, guides and modules. JavaScript responses have the expected MIME type; temporary servers and build copies are removed afterward.

### Browser and fork acceptance

These results cover automated core/DOM/controller checks, source review, local HTTP serving and real publisher builds. Full browser layout, native focus/keyboard behaviour and live authenticated GitHub deployment remain unverified in this environment. Before treating this candidate as the public release, use a fresh fork to check:

1. First deployment and Workbench at the fork's own project URL; Getting started and all guide links open.
2. A record edit survives Save and reload, publishes to the fork, and appears on its clean page URL after deployment.
3. Loom preview, saved embed updates and an Input form draft work together in the same browser/project URL.
4. Workbench and Loom remain comfortable at narrow widths, with keyboard navigation and both colour modes; the approved wordmark stays on its text baseline.

Use a distinct local port when comparing the original and fork. The [setup guide](getting-started.md) explains the full sequence and the difference between browser drafts, committed source and published pages. [Updates](updates.md) covers installation and rollback.

## 03D verification

Tested on Node **24.22.3**. The complete suite has **253 passing tests**, none skipped. The 28 added cases cover core expected-field guards, Input form rendering and writes, Loom configuration, and the actual external embed loader.

The form tests exercise all existing field types, required false booleans, schema defaults, valid references and dates, create/update preview isolation, duplicate-submit prevention, storage failures and recovery, preserved hidden fields, stale-field rejection, fixed/filtered targets, and controls retained across unrelated data events. A cross-form case adds a game and refreshes another form's choices while preserving typed input. A native-select regression checks that a newer reference value has a matching option before it becomes the displayed value.

The external loader test mounts two Input forms and a Counter together. Both forms write through the shared browser draft store; a fresh Workbench client sees both entries, while the Counter and a separate published reader retain published records. No repository adapter or credential is used in these writes. Loom tests check field selection, required-field repair, fixed-target eligibility, source/type changes, inactive condition retention and a preview that makes no data writes.

Seven recipe configurations validate against the supplied schemas. All **63 local documentation links** resolve across 14 checked Markdown files. The publisher builds **eight pages from six knots** under a project URL prefix; the 12 module dependencies reached from the embed loader and Loom, and all six weave icon references, resolve within the published output.

The update is compared with the delivered **03C.9 / 0.4.9** source. Applying it to that baseline reproduces the full release exactly. Data, schemas, manifest, saved weave configurations, homepage, public themes and media, Workbench wordmark placement, and brand assets are byte-unchanged. No content migration or new dependency is introduced.

These are core, DOM/controller, source and publisher checks. Real-browser layout, native keyboard/focus behavior and live authenticated GitHub deployment remain unverified here. Public visitor-to-owner submissions are outside this release; the tested write boundary is the current browser's draft store.

## 03C.9 verification

Source checks confirm that the knot mask has no vertical centring, upward offset or vertical translation. An inline grid shares the normal o’s baseline with a zero-size anchor; the mask’s bottom is attached to that anchor. The approved SVG geometry, mark dimensions, base typography and favicon files are byte-unchanged from 03C.8. Fallback and forced-colour rules explicitly restore the normal o.

A temporary browser fixture covers normal and enlarged type, three font stacks, two line heights, light/dark presentations and the ordinary-o fallback. It measures baseline and letter-position differences when opened, but no passing browser result is claimed here: the local browser remains unavailable, and the cloud browser’s URL policy rejects the self-contained data URL. No browser restrictions were bypassed.

The publisher builds eight pages from six knots and includes the corrected HTML and CSS. The update overlay is compared with the delivered 03C.8 source and full release. There is no data or runtime change. No new permanent tests are added, and the functional suite is not rerun for this presentation-only correction.

## 03C.8 verification

The canonical knot is traced from the approved E sample. A render at the source size retains the same connected outline; changed thresholded edge pixels are no more than one source pixel from the reference. The light mark, both outlined wordmarks and favicon embed the exact canonical knot path. All SVGs parse, and the ICO contains 16, 32 and 48 pixel frames. The SVGs are rendered and visually inspected in light and dark presentations, including the small favicon sizes.

The Workbench keeps the original inline o in normal text flow and overlays the knot without width or margin changes. The original typography stylesheet and wordmark markup are unchanged. Asset references resolve, versioned URLs distinguish the new CSS, mask and favicons from cached versions, and fallback/forced-colour rules retain the ordinary o. These are source checks: actual browser glyph positions and mask placement are not measured here. The available local WebKit browser cannot load a page with its sandbox enabled, so full browser rendering remains unverified.

The publisher builds eight pages from six knots and copies the updated brand assets into the published output. The overlay is checked against the delivered 03C.7 source and the full release. Content, schemas, saved weaves, public themes, core modules and controller logic remain unchanged. No new permanent tests are added for this presentation-only change, and the functional suite is not rerun for this increment. No live authenticated repository write or deployment is performed.

## 03C.7 verification

Tested on Node 24.22.3. The complete suite retains **225 passing tests**, with none skipped. Existing Workbench and Loom assertions now check the Fields table's scoped headings, keyboard editing, empty search state and retained narrow-screen columns; the disclosure chevron follows `aria-expanded`; and the issue destination remains independent of content repository connections. No new permanent test cases were needed for these refinements.

The new patterns guide's copied examples execute in nine temporary scenarios against the existing core and helpers. Three YAML blocks validate, and both complete JavaScript modules run. Coverage includes project-prefix navigation, ordering and enabled state, literal labels, unsafe-link rejection, exact-page selection, published-only reads, local-calendar dates, typed draft writes, input/reference validation, repeated submits, storage failures and shared same-project browser drafts. No live repository writes occur.

The original knot mark and favicon were rendered and inspected in light and dark presentations at 16, 32, 64 and 256 pixels. SVG XML and asset references resolve; the ICO contains 16, 32 and 48 pixel variants. The wordmark retains live typography and falls back to a normal o when masking is unavailable. These are asset inspections, not a browser screenshot of the application.

All 63 local documentation links resolve across 17 checked Markdown files. The project builds eight pages under a project URL prefix, including the new Workbench assets. The update is compared with the delivered 03C.6 source and the full release. Data, schemas, saved configurations, public themes, homepage, core and public weave runtime remain unchanged. Full browser rendering and live authenticated deployment remain unverified here.

## 03C.6 verification

Tested on Node 24.22.3. The complete suite has **225 passing tests**, with none skipped, including 21 Loom controller cases. Eight new cases cover optional controls, absent versus empty saved selections, shortlist/condition intersections, custom result labels, empty-selection guards, missing records and fields, source changes and stale asynchronous reads.

Selection and label changes retain the configured file path, other saved weaves and stable IDs. Checks exercise save/reopen, discard and navigation guards, raw numeric input, focused controls, search text and type changes. Invalid Counter label repairs and removal of a focused missing-record checkbox return focus to a visible control. A same-controller regression edits, adds and removes records while All matching knots is active, then verifies that Choose knots loads the current data.

The public saved-ID embed check retains its published shortlist and result label while local drafts change, then follows those settings after simulated publication. The eleven recipe code blocks remain byte-for-byte unchanged from 03C.5; the guide now explains their new interface controls. All 55 local documentation links resolve across 14 checked Markdown files.

The project builds eight pages under a project URL prefix. The update overlay is compared with the delivered 03C.5 source and the full release. Collection data, schemas, saved weaves, homepage, themes, core, public weave runtime and repository interface remain unchanged. These are controller/runtime and archive checks; full browser rendering and live authenticated deployment remain unverified here.

## 03C.5 verification

Tested on Node 24.22.3. The complete suite has **217 passing tests**, with none skipped, including 42 Workbench controller cases and ten repository-session cases. Credential checks cover refresh restoration, explicit device persistence, Disconnect, denied storage, invalid saved credentials, temporary network failures and newer manual actions taking precedence over a pending reconnect.

Git and draft checks cover selected-file commits, exact already-applied sources, immutable-head review, non-forced branch updates, genuine conflicts and explicit local reconciliation. Resolutions validate the combined managed data, preserve unrelated drafts and reject stale snapshots or invalid YAML without partial changes. Successive acknowledged commits remain available while Pages serves an older or intermediate deployment, including temporary missing-file responses for new files.

Workbench checks exercise edited and remote resolutions, retained commit messages and file selections, refreshed clean inspectors, protection of affected unfinished forms and preservation of unrelated Loom input. A fully already-applied selection clears its local drafts without creating a commit or starting deployment monitoring. These use simulated Git responses and DOM/controller harnesses; live authenticated GitHub writes and full browser rendering remain unverified here.

The project builds eight pages under a project URL prefix. The update overlay is compared with the delivered 03C.4 source and the full release. Collection data, schemas, saved weaves, homepage and themes remain unchanged by the code update.

## 03C.4 verification

The full suite has **187 passing tests**, with none skipped. The Loom controller checks create, save and reopen all three types, preserve typed conditions, names, sources, selected records, explicit display fields and saved IDs, and restore Button text when returning to Randomiser. Switching back without any other edit restores a clean form. Save, discard and Copy embed remain consistent with the existing draft workflow.

The Type control and condition inputs stay mounted. Coverage checks raw numeric input, retained keyboard focus and a delayed preview completing after the user has moved to another control; preview completion does not steal focus. Initial selection and deletion fallback respect the saved file's order.

Runtime integration checks keep public saved-ID embeds on their published type while browser drafts change, then show the changed list or randomiser after a simulated publication and reload. Configuration and ID remain intact. The 11 existing recipe code blocks are byte-for-byte unchanged from the executed 03C.3 examples, and all 51 local documentation links resolve.

The project builds eight pages. The update is compared with the delivered 03C.3 source and the full archive, preserving data, schemas, saved configurations, homepage and themes. Runtime and core data APIs are unchanged. These are controller/runtime, generated-output and archive checks; full browser rendering and live authenticated deployment remain unverified here.

## 03C.3 verification

This increment changes documentation and release metadata. The five complete YAML recipes are parsed with the bundled parser, validated against the actual sample schemas and executed with the existing weave runtime. Their results match the guide: two four-player Strategy games, six available games, two shortlisted candidates, six records without notes and one December play.

Both complete external JavaScript examples are copied from the guide and executed against the current client/runtime in a temporary mocked-fetch and DOM fixture. Eleven scenarios cover initial and changed player counts, invalid inputs, no matches, loading failures, weighted picks, empty or missing play history and the no-recorded-plays variation. Conflicting browser drafts are ignored and the examples make no storage writes. All seven recipe navigation anchors resolve.

All 51 local documentation links resolve across the 14 checked Markdown files, and the project still builds eight pages. The documentation overlay is compared with the delivered 03C.2 source and the full archive. Existing data, schemas, saved weaves, homepage, themes and application behavior are preserved. The publisher's version label is the only change in executable application code. These checks exercise the copied examples; they are not browser layout or live deployment tests.

## 03C.2 verification

The full suite has **186 passing tests**, with none skipped. New regression coverage places generated embeds in root `index.html`, `fabric/themes/index/index.html` and the individual-record template, then publishes under `/shelf/`. Each source embed resolves its assets correctly; published pages retain the correct embed, stylesheet, loader and loader imports at their new URLs. The homepage and theme templates remain distinct, and publishing leaves source files untouched.

The external loader is executed in a DOM/data harness against saved browser drafts. It reads the published files, mounts multiple weaves and avoids duplicate mounting on repeated imports. Existing inline configurations and runtime APIs remain covered. Existing Loom tests confirm Copy embed uses the new external loader and source-relative path.

The cumulative overlay is checked against both delivered 03C and 03C.1 sources and compared with the complete release. Project data, schemas, configuration, saved weaves, homepage and existing theme files retain their bytes. The source project still builds eight pages.

This verifies path resolution, generated output and controller/runtime behavior. There is no working browser binary here; complete browser layout remains unverified. No live authenticated GitHub write or deployment was performed.

## 03C.1 verification

All **47 existing Loom and Workbench controller tests pass**. This presentation-only update adjusts one existing assertion to check an action icon and plain heading/field labels; no new test cases or runtime behavior were added.

The Weave selector reuses the Workbench context-select styles. Preview and Conditions reuse the existing field-heading disclosure layout, with a stable heading row and hint text flowing beneath it. Full visual browser rendering remains unverified in this environment.

A separate copy of the project was used to check the documented embedding workflow. The complete generated saved-ID embed was inserted into source `index.html` immediately before the generated content region. Publishing produced eight pages, retained the embed and published-only loader, and included its imported assets under a `/collection/` project prefix. The actual project homepage remained unchanged.

Release validation compares the applied overlay with the complete release and checks preserved collection, schema, manifest, saved weave, homepage and theme files. No authenticated repository write or deployment was performed.

## 03C verification

Tested on Node 24.22.3. The complete suite has **184 passing tests**, with no skipped cases. This includes 35 Workbench controller cases, 12 focused Loom controller cases and 16 weave operation/runtime cases.

- Workspaces: dirty record and schema Source forms, search, list/table choice, selection and focus survive switching. A slow first Loom load respects the latest workspace choice. Ctrl/Cmd+S acts on the visible workspace; Escape in Loom leaves the hidden Workbench editor alone.
- Project controls: Repository, Appearance, Publishing and commit review use an independent dialog. The single toast moves into its top layer and back afterward. Focus returns to a visible control. A simulated successful Git commit acknowledges saved drafts while preserving both unfinished forms. Resetting saved drafts is blocked while either workspace has unfinished input.
- Loom: custom manifest paths, stable and collision-safe IDs, typed conditions, editing after Save, changed references, unsaved form retention, concurrent changes, existing Counter/Filter configurations, embed guards and malformed configuration protection are covered. The DOM helper deliberately lacks Array-only NodeList methods.
- Runtime: saved-ID edits and deletion/recovery, draft-versus-published reads, read-only random selection, primary labels, entry-only links, multiple mounts, subscription cleanup, stale async renders, nested import paths and legacy inline embeds are covered.

The project builds eight real HTML pages, including six knot pages. Local HTML, CSS, new module imports and icon paths resolve with a GitHub Pages-style `/knott-check/` prefix. All 32 SVG assets parse. The five workspace/Loom symbols were rendered at 14, 28 and 48 pixels in light and dark colours and inspected.

Release validation compares the applied overlay against the complete source and checks that the existing homepage, theme files, collection data, schemas, manifest and saved weaves keep their exact bytes. Both archives contain the new runtime, styles, example and guide.

The interaction checks use DOM/controller harnesses and simulated Git responses. No working browser binary is available in this environment, so native dialog rendering, complete layout and touch interaction still need a normal browser check. The icon inspection is an asset check, not a screenshot of the app. No live authenticated GitHub write or deployment was performed here.

## 03B.3.1 verification

Tested on Node 24.22.3. The complete suite has **160 passing tests**, including 32 workbench controller cases. Existing cases now also check the visible view label, selected icon and accessible name after switching views, changing strings and filtering to no matches. Appearance assertions cover current-mode sun/moon icons and the action label; publishing assertions cover cloud versus branch icons.

The SVG assets parse and their local CSS mask paths resolve. The control icons were rasterised using their alpha masks and inspected at 14, 28 and 48 pixels against light and dark backgrounds. The new sun has separate rays and is distinct from the Appearance gear. Attribution and licenses accompany the added assets.

The overlay is applied to the delivered 03B.3 source and compared with the complete release. Data, schemas, manifest, saved weaves, frontend files and core API retain their exact bytes. The updated project builds successfully, including the new icon files and the labelled view control.

The asset inspection is not a browser-rendering test. This environment has no working browser binary, so complete layout and browser interaction still need checking normally. No live authenticated GitHub write or deployment was performed here.

## 03B.3 verification

Tested on Node 24.22.3. The full suite has **160 passing tests**. This increment adds 27 checks across the workbench, menu positioning, data/routing, frontend rendering and publisher.

- Entry-only metadata accepts Boolean values and rejects other types without changing saved drafts. New entries receive no automatic slug; retained slugs remain intact and do not reserve active routes.
- References, API reads, filters, counters and random selection retain the records. Re-enabling a page checks within-string and cross-string route collisions before saving.
- The workbench preserves ordinary field edits and entry-only state through Form/Source changes, saves and duplication. Schema-owned slug fields remain available without a second slug control. Invalid source input remains available for correction.
- Index, Editorial and Table retain entries as plain text in static output and source previews. Entry-only labels and strings with Pages disabled have no modal trigger. Normal page previews still open and close.
- Published builds omit entry-only detail pages and sitemap entries, remove previous generated routes, and restore eligible pages after switching the flag off. Raw YAML remains unchanged. Invalid metadata and ordinary validation failures preserve the prior build.
- Menu tests cover anchoring beneath the trigger, right-edge clamping, wrapping back to the left, resize handling and cleanup.

The overlay is compared with the delivered 03B.2.1 archive and the full release. Data, schemas, manifest, saved weaves and theme files retain their exact bytes. The shared `fabric/app.js` renderer is deliberately updated. The default project builds successfully with its original pages.

These checks use a DOM/controller harness, geometry fixtures, simulated Git responses and real local publisher builds. There is no working browser binary here, so visual placement and browser rendering still need a normal-browser check. No live authenticated GitHub write or Pages deployment was performed.

## 03B.2.1 verification

Tested on Node 24.22.3. The full suite has **133 passing tests**, including 28 workbench controller checks.

The wide-schema regression now verifies that Table contains every column and complete values beyond seven fields. A mobile-width regression checks that Table/List selection and the inspector's column selection are preserved. Table markup includes column headers and a named, keyboard-focusable scroll region.

The CSS removes both responsive table-to-list transformations, gives the scroll region a visible focus outline and constrains it to the data pane. The shared menu alignment rule, brighter status tokens and bottom toast position were reviewed. No new timing code or dependencies were introduced.

The update is applied to the delivered 03B.2 archive and compared with the full release. Protected content, configuration and frontend files remain byte-for-byte unchanged. The updated project builds successfully, including the workbench assets.

These automated tests use a DOM/controller harness, not a browser renderer. Actual layout, touch scrolling and visual colour checks remain for a normal browser; no live GitHub write or deployment was performed here.

## 03B.2 verification

Tested on Node 24.22.3. The complete automated suite has **132 passing tests**. It includes 27 workbench controller checks, 11 string-removal checks, eight deterministic toast checks and four form-rendering checks, alongside the existing data, Git, page and publisher coverage.

## New coverage

- Notifications: ten seconds of unpaused time, remaining-time resume, overlapping hover and keyboard focus, explicit dismissal, replacement without stacking, literal message text, close focus handling and reduced-motion fallback. Escape is contained within the notification.
- Navigation: collection-first controls, Knots/Fields, contextual Presentation without losing schema drafts, and one error notification that survives typing.
- Connection: successful connection, disconnect and invalid credentials update the visible state. These are simulated Git responses; Connected describes the retained session connection, not continuous network health or deployment status.
- Forms: checkbox grouping preserves schema order, labels and help are associated with their controls, and reference labels retain zero and false.
- Removal: dependencies include saved local schema and weave changes; failed removal stages nothing. Retained YAML and saved drafts survive removal, reload and export. Tests cover homepage fallback, the last collection, storage failure and another-tab changes.

## Release checks

An integration check built a one-string site, removed the final string through the API, wrote its manifest draft and rebuilt. Eight generated pages became one empty homepage. Workbench assets remained available, stale game routes disappeared and source YAML bytes stayed unchanged. A new collection and record could then be created against that empty published project.

The update is compared with the delivered 03B.1.1 archive. It contains no manifest, collection, schema, saved-weave or frontend-theme files. The complete release and the applied overlay are checked separately for matching system files and usable publisher assets.

## Limits

The tests use a DOM/controller harness and simulated Git responses. There is no working browser binary in this environment, so the layout and animated border still need a visual check in a normal browser. No live authenticated GitHub commit or deployment was performed. Declared schema references and saved weave sources can be checked before removal; handwritten JavaScript may have its own dependencies.

The previous verification records are retained below.

## 03B.1.1 verification

Tested on Node 24.22.3. The full suite has **100 passing tests**.

The two additional tests cover the actual cause of the reported repository error: an ordinary fetch function that requires its global receiver. The first test failed before the fix with the exact Window-interface message, then passed for connection, reads, commits and publication-status checks after the fix. The second verifies that an explicitly supplied fetcher keeps its own binding.

These are simulated browser-receiver/API tests, not a claim of live browser or authenticated GitHub verification. The previous release checks are retained below.

## 03B.1 verification

Tested on Node 24.22.3. The complete automated suite has **98 passing tests**.

## Coverage

- Core: typed YAML, validation, references, CRUD, draft persistence, competing browser edits, schema edits and configuration.
- Pages: stable slugs, complete static HTML, field selection, escaped Markdown/HTML, safe links/images, references, base paths, canonical metadata and sitemap output.
- Publisher: route collisions, failed-build preservation, stale-page removal, output-directory protection, source/output symlinks and build locking.
- Workbench controller: existing navigation, editing, appearance/help, new content controls, page settings, reviewed-draft protection and publishing-branch checks.
- Git/status: conflict-safe simulated writes, exact-commit workflow matching, verified deployment-job success, bounded polling and permission-failure fallback.

Developer test data is isolated from the actual collection. The deployed workflow validates current content through the publisher; it does not run sample-data expectations against a user's collection.

## Release checks

The 03B migration was applied to a copy containing a personal Azul note, a schema extension, an extra unlisted YAML file and a manifest comment. Data, schemas and saved weaves retained their exact hashes. The comment and project name survived; the note appeared in generated HTML. The development suite also passed against the migrated project with those changes.

Checks also covered a dry run, repeat installation, customised homepage conflict, an existing destination, a backup-directory symlink and a pre-existing installer lock. Conflict cases left original files unchanged.

The default build produces eight pages: the homepage, the Games index and six game pages. A local scan resolved 109 HTML links/module imports; 47 HTTP checks covered pages, modules, YAML, styles and icons. `/games/azul/` returned its HTML content directly.

## Limits

The GitHub tests use simulated API responses. No authenticated repository commit or Pages deployment was performed.

The workbench tests use a DOM/controller harness. A real-browser launch was attempted, but the installed Chromium launcher had no browser binary. Layout, keyboard focus and visual rendering still need testing in a normal browser.
