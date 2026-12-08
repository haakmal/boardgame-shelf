# Changelog

## 04.3 — Website theme selector / 0.6.0-rc.5 — 2026-12-07

- Added **Appearance → Website → Theme**, with a Preview link and a collapsed Add theme control for an existing theme folder. Mode and Density remain immediate Workbench preferences for the current browser.
- Moved website theme selection out of Publishing. Publishing retains homepage String, page routes, branch and deployment settings, and saves only its own changed fields so it cannot overwrite a newer theme choice.
- Added an optional `fabric.themes` list to the existing manifest. Older projects retain the three starter choices and their current custom theme. Registering a folder and choosing it can be saved together as one normal manifest draft, without editing YAML manually.
- Check a selected or newly added theme's `index.html`, `knot.html` and `style.css` before saving. Missing files or failed reads retain input and existing drafts. Registration adds an existing folder to the choices; it does not upload or install theme code.
- Preserved the current theme contract: selected website styles, built-in homepage presentation and generated collection/detail templates use the choice; authored root homepage markup and placed weave embeds remain intact.
- Updated the release URLs through the settings and Loom loading path. Workbench uses one versioned core client, with the same project root and browser storage keys, so cached older setters cannot reject the new setting.
- Added focused configuration, controller, cache-path and custom-theme publication checks. The user's README prose is unchanged; its release label is updated. No collection data, theme source files, saved weaves, brand artwork or dependencies are replaced.

Apply over **04.2.1**, or directly over **04.2**. See `docs/updates.md` and `docs/verification.md`.

## 04.2.1 — Loom loading / 0.6.0-rc.4 — 2026-12-07

- Added release queries to the Workbench entry script, lazy Loom import, Input dependency chain and Loom/weave stylesheet links. An older cached unversioned module can no longer hide the new Control selector after the updated Workbench HTML loads.
- Kept the core data client at its existing canonical URL. The fix does not create a second Workbench client, change project-relative paths, migrate browser drafts or clear repository connections.
- Added cache-primed module-graph regressions for an existing local server at `/Knott/` and a published site under `/renamed-fork/`. These verify fresh module/CSS URLs, one shared core client URL and unchanged project roots.
- Clarified local-server and cache recovery instructions. The supplied README prose is retained; only its release label changes in this patch. Data, themes, saved weaves, branding and input behavior are unchanged.

Apply over **04.2 / 0.6.0-rc.3**. No server reconfiguration or dependency installation is needed. See `docs/updates.md` and `docs/verification.md`.

## 04.2 — Input controls / 0.6.0-rc.3 — 2026-12-07

- Extended the existing Input weave with **Form, Button, Number, Text area and Toggle** controls. Saved `type: form` configurations still open as full forms unless a control is chosen; existing IDs and embeds remain valid.
- Added Button actions for creating an entry from supplied values or adjusting a numeric field by a positive or negative step. Number and Text area save explicitly; Toggle saves on change. Field types, limits, references and the existing browser-draft writer still apply.
- Added creation values from typed literals, schema defaults, the local Today date or named values supplied by a page. Optional per-section `data-knott-context` and JavaScript `context` let one saved weave target different entries without storing page-specific values in its configuration.
- Kept Loom settings conditional. Ordinary forms retain their field checklist; compact controls choose one compatible field. Values is an optional disclosure with configured rows and Add value. Preview values are temporary and never enter saved YAML or copied embeds.
- Preserved unfinished input during data refreshes. Numeric adjustments read the latest draft and guard against intervening edits; creation retains its duplicate-submission guard and New entry action. Preview validates or simulates without writing drafts.
- Added recipes for Played, numeric adjustment, number entry, notes and availability, plus styling hooks and context API guidance. The user's revised README remains the basis, with only the version and Input descriptions updated.
- Retained all collection data, schemas, saved weaves, homepage, public themes and brand assets. No new dependency, storage format, backend or content migration is introduced.

Validation and release-overlay checks are recorded in `docs/verification.md`. Apply the update over **04.1 / 0.6.0-rc.2**.

## 04.1 — Isolated publishing fixtures / 0.6.0-rc.2 — 2026-12-06

- Fixed a false publishing-test failure on customised sites. The test previously copied the user's homepage and themes before adding its own weave, then expected exactly one embed's two asset references. An existing embed correctly produced four references and failed that assumption.
- Added dedicated test page templates and a shared project fixture for publisher tests and `npm run check`. Checks use real application/runtime code with test-owned HTML, schemas, records and saved weaves; they no longer depend on the site's homepage or theme files.
- Retained the strict single-embed path assertions and added coverage for two distinct saved embeds on the homepage, collection template and individual-page template.
- Preserved the site's HTML, themes, data, saved weaves and application behaviour. The publisher's release label changes; its publishing logic is unchanged.

Validation and the customised-site reproduction are recorded in `docs/verification.md`. No content migration is required. Apply this patch over release candidate 04.

## 04 — Release candidate / 0.6.0-rc.1 — 2026-12-06

- Added MIT licensing with copyright attributed to Dr Haider Ali Akmal, a contribution guide and a consolidated third-party notice. Included dependencies retain their own licence files.
- Added an optional **Getting started** panel to the project menu and a direct `knott/?setup=1` link. Its actions reuse Workbench, Repository, Publishing and Loom without clearing unfinished forms or creating drafts.
- Added a small browser reader for the Markdown guides, with a guide selector, heading links, tables, source links and system light/dark appearance. Documentation now opens this reader; the Markdown remains editable source.
- Consolidated field types, defaults, labels and input conversion across the core, Workbench and Input forms. Extracted shared form controls, appearance settings, record/table rendering and TAR generation into focused modules, retaining existing API entry points and storage keys.
- Preserved explicit null defaults in ordinary Workbench fields instead of converting them to false. Field-type exports now share one frozen list in the existing Workbench order; the supported types are unchanged.
- Corrected reference labels when two fields point to the same String but choose different display fields. Related collections load once, self-references reuse the current collection and labels retain meaningful zero/false values.
- Added a dependency-free local server (`npm run dev`), a fixture-based verification command (`npm run check`) and a read-only GitHub Actions check workflow. Checks use a temporary project and preserve personal data and existing build output.
- Reworked onboarding around trying the starter, forking, connecting the correct repository, publishing and theming. Clarified browser drafts, local port isolation and the limits of visitor Input forms. Cleaned current example and brand guidance.
- Retained collection data, schemas, saved weave configurations, homepage, public themes, approved wordmark and favicons. No content migration, framework, runtime dependency or backend is introduced.

Validation: automated regression tests, project-prefix publication, local serving, documentation links and release-overlay comparison are recorded in `docs/verification.md`. This is a release candidate for the fork and browser acceptance check; a live authenticated deployment is not claimed.

## 03D — Input weaves / 0.5.0 — 2026-12-06

- Added **Input form** to Loom with **Add knot** and **Update knot** actions, a schema field checklist and an optional fixed update target. Update choices can use the existing conditions and selected knots.
- Added labelled controls for existing field types, schema defaults and validation, reference choices and two-column checkbox groups. Required create fields stay included unless a usable schema default supplies them.
- Added browser-draft saves from embedded forms. The public loader shares a draft writer across forms while keeping saved configurations and read-only weave results published-only. No token, Git write or submission server is added to a form.
- Made **Check input** in Loom validate without saving records. Live forms retain entered values on errors, prevent duplicate create submissions and provide explicit reload/restart actions. **Refresh choices** brings in newly added reference/target records without clearing input.
- Added optional expected-field checks to `update()` inside the existing write queue. Update forms patch only changed visible fields, preserve other data and stop when a changed field has a newer edit.
- Added play logging and notes/availability recipes, API guidance, and installation notes. Existing data, schemas, saved weaves, homepage, themes and brand assets are retained.

Validation: automated core, form, embed and Loom checks; publisher build and release-overlay comparison are recorded in `docs/verification.md`. Browser rendering and live authenticated deployment are not verified here.

## 03C.9 — Wordmark baseline / 0.4.9 — 2026-12-06

- Replaced font-box centring and the upward offset with a baseline-aligned anchor for the knot. The bottom of the mark now follows the live lettering’s baseline.
- Retained the approved E outline, size, wordmark type settings, standalone exports and favicons. The normal o continues to supply the letter space; unsupported masks and forced colours show that letter.
- Versioned the corrected brand stylesheet to refresh cached copies.

Validation: source/asset checks, the publisher build and the overlay comparison are recorded in `docs/verification.md`. Browser rendering of this fix remains unverified.

## 03C.8 — Knott identity / 0.4.8 — 2026-12-06

- Replaced the geometric knot-o with the approved larger, rounded scribble. The Workbench retains its live typography and original letter spacing.
- Reused the same knot artwork for the standalone logo mark and SVG/ICO favicons, and added reusable wordmark SVGs for light and dark backgrounds.
- Updated brand guidance, installation notes and release metadata. No content migration is required.

Validation: the approved drawing is traced and compared at source size; all asset variants share the same knot path. SVGs and 16/32/48 pixel ICO frames are checked, and the publisher builds eight pages with the new assets. The update overlay is compared with 03C.7. Live browser placement remains unverified; see `docs/verification.md`.

## 03C.7 — Workbench polish / 0.4.7 — 2026-12-06

- Replaced the headerless Fields list with a semantic **Field / Type / Key** table, retaining row/keyboard editing, active state, draft structure and horizontal scrolling on small screens.
- Added a visible right/down chevron to Loom's Selection and labels disclosure, synchronised with its expanded state.
- Added an original knot-shaped o to the existing Workbench wordmark and supplied matching editable brand and favicon assets.
- Added **Report an issue** to the project menu. Its destination is configured in `knott/project.js` and is independent of the connected content repository; forks may retain, replace or hide it.
- Added a compact patterns guide explaining current play-history features, input-driven custom interactions, owner play logging and data-driven navigation. Existing weave types and data APIs remain unchanged.

Validation: all 225 tests pass with strengthened table, disclosure and issue-link assertions. The guide's copied examples pass nine execution scenarios; brand assets are inspected at small sizes. The project builds eight pages, and the overlay is checked against 03C.6. See `docs/verification.md` for coverage and limits.

## 03C.6 — Loom selections / 0.4.6 — 2026-12-06

- Added optional **Selection and labels** controls to Loom using the existing `selectedIds` and `display` configuration. Default weaves retain all matching knots and their String's primary label.
- Added a searchable knot checklist with stable-ID selections, visible missing records and explicit return to all matching knots. An unfinished empty selection blocks Save and preview; saved empty YAML selections keep their existing unrestricted meaning.
- Added a Result label selector for Randomisers and Filtered lists. Counter retains the choice while hiding valid label controls; missing field overrides remain available for correction.
- Retained conditions, input state and selected knots through type changes. Search and panel visibility are interface state, while Save and Publish update the same saved weave ID and placed embed.
- Updated Loom, theme and recipe guides with interface steps for shortlists and alternative result labels. No collection, schema, runtime format, repository workflow or theme migration.

Validation: all 225 tests pass, including 21 Loom controller cases. Coverage includes empty-selection guards, missing records, input/focus preservation, current data after Workbench edits and published-only embeds following saved shortlist/label changes. The project builds eight pages; the overlay is checked against 03C.5. Full browser rendering remains unverified; see `docs/verification.md`.

## 03C.5 — Repository continuity and recovery / 0.4.5 — 2026-12-06

- Retained a verified repository connection across refreshes using project-scoped tab storage. Added explicit **Remember on this device**, one guarded automatic reconnect, and Disconnect that forgets saved credentials while keeping content drafts. Credentials remain outside managed files, exports and Git commits.
- Added file selection to publish review so an unrelated saved draft can remain pending. Selected sources are checked against the reviewed versions before publishing.
- Added read-only GitHub review and an explicit browser resolution workflow. Remote and proposed YAML can be compared, combined and validated locally before returning to normal publication. Real conflicts retain their drafts and never force the Git branch.
- Recognised exact already-applied source without another Git write. Entirely up-to-date selections acknowledge locally without claiming a new commit or deployment.
- Fixed successive acknowledged commits being replaced by an intermediate Pages deployment. Temporary receipts retain known prior sources until the deployed content catches up, including newly committed files that are not yet served.
- Avoided formatting-only collection drafts when an unchanged record is saved through its generated form. Explicit source edits remain intact.
- Updated connection, publish selection and recovery documentation, including protection of unfinished affected forms and reloading reconciled clean editors.

Validation: all 217 tests pass. Coverage includes credential persistence, reconnect races, selected publication, explicit conflict resolution, already-applied drafts and delayed Pages deployments. The project builds eight pages, and the overlay is checked against 03C.4. Browser rendering and live authenticated deployment remain unverified; see `docs/verification.md`.

## 03C.4 — Loom types / 0.4.4 — 2026-12-06

- Replaced the configuration panel's type heading with a labelled Type dropdown: Randomiser, Filtered list and Counter. Each can now be created directly in Loom, using the same String and condition controls.
- Kept names, sources, conditions, selected-record restrictions, result fields and stable IDs when switching type. Button text is shown only for a Randomiser and retained when switching away and back.
- Updated the live preview and normal draft/save flow when Type changes. Saved-ID embeds follow the changed output after Save, Publish and reload, without replacing their HTML.
- Kept the current form inputs and keyboard focus in place while changing type. Added short contextual help using the existing field layout and made the initial saved-weave choice follow its file order.
- Updated the recipe guide to start with the Loom controls for common uses. YAML remains an optional configuration route, with explicit guidance for selected-record lists and result-field overrides. Visitor controls and weighted history examples remain custom JavaScript.

Validation: all 187 tests pass. Coverage includes creation and reopening of all three types, state and focus preservation, save/discard behavior and published-only embeds following saved type changes. The project builds eight pages, and the overlay is checked against 03C.3.

## 03C.3 — Weave recipes / 0.4.3 — 2026-12-06

- Added a compact recipe guide for filtered lists, counters, selected-record randomisers, missing values and date windows, using the supplied data and actual field keys.
- Included complete HTML and external JavaScript examples for visitor-controlled player filters and a picker that favours games with fewer recorded plays, plus a no-recorded-plays variation.
- Documented the current boundaries: New weave creates Randomisers; saved Filter and Counter recipes can be added through YAML and then edited in Loom. Visitor controls and weighting remain small custom modules.
- Kept source-relative embedding, generated-content boundaries, browser-draft handling and Git publishing instructions beside the recipes. Linked the guide from the README, docs index, Loom, API and runtime reference.
- Corrected obsolete folder-migration wording in Getting started. Updated release metadata; no interface, schema, runtime behavior, saved configuration or theme changes.

Validation: all five saved recipes return the documented results; the complete JavaScript examples and no-recorded-plays variation pass eleven execution scenarios. The update is checked as an overlay on 03C.2. No permanent tests were added for documentation edits.

## 03C.2 — Theme embed paths / 0.4.2 — 2026-12-06

- Fixed a real embed/template integration bug: inline relative module imports retained the theme source depth after the publisher moved a collection page to its public URL. Choosing a different single prefix could not make both imports and rebased styles work in both locations.
- Changed newly generated embeds to load a small external `fabric/weaves/embed.js` module. Its script `src` and stylesheet `href` use the existing publisher rebasing, while the module's own imports remain stable. Public widgets still ignore browser drafts.
- Clarified the path control as relative to the HTML source file. Root homepage uses `./`; files inside `fabric/themes/index/` use `../../../`. Documented that the root homepage and theme collection template are separate files.
- Preserved saved weave IDs, configuration data, runtime mounting APIs and existing inline snippet support. Older inline blocks placed in generated templates must be replaced with newly copied code; working standalone-page embeds can stay.
- Added regression coverage for source previews, the homepage, collection templates and individual-page templates under a project prefix, plus execution of the published-only external loader. Updated publisher release metadata.

Validation: all 186 tests pass. The update is cumulative for 03C / 0.4.0 and 03C.1 / 0.4.1; both installed overlays are compared with the complete release. Source data, configurations and customised placement files are not replaced by the archive.

## 03C.1 — Loom consistency / 0.4.1 — 2026-12-06

- Matched the Loom Weave selector to the Workbench String selector: plain context label and the same spacing, sizing and muted styling.
- Removed decorative icons from headings and field labels. Icons remain on actions, links and interactive help controls, including the workspace switch and randomiser button.
- Changed Preview and Conditions help to the established field-heading pattern. Hint text opens underneath within the heading's available width; the title and question control stay anchored.
- Clarified the first embed placement in the guides: edit source HTML outside the generated content region, then commit through Git. The current CMS stages managed YAML drafts; copying an embed or editing HTML externally does not create a pending CMS change.

Validation: all 47 existing Loom and Workbench controller tests pass. A complete embed placed above the homepage's generated content survives an eight-page publish build with its module and stylesheet assets. No data or embed format changes. Browser layout still needs the normal visual check.

## 03C — Standalone Loom / 0.4.0 — 2026-12-06

- Added visible Workbench and Loom workspace switches with distinct labelled icons. Each workspace retains its mounted form, selection and working state when switching; Loom is separate from the String selector and record inspector.
- Replaced the earlier Loom experiment with a short configuration column and larger live preview. New weaves are Randomisers with an optional set of typed field conditions. Existing Filter and Counter configurations, selected-record restrictions and explicit result labels remain supported.
- Added local icons throughout Loom for source, conditions, preview, random selection, saving, copying, code and deletion. Help remains behind labelled question controls. The layout uses the existing spacing, borders and light/dark tokens, with no shadows or added colour.
- Moved shared Repository, Appearance, Publishing and commit review into their own project dialog so opening them preserves either workspace's unfinished form.
- Added saved-ID embeds and a published-only loader. Place a section once; later saved configuration changes reach it after publishing and reloading. Renaming retains the ID. Older inline-configuration snippets keep working with their copied settings.
- Made Loom and the website use the same renderer and optional component stylesheet. Results use eligible clean page URLs; entry-only records and Strings without pages remain plain labels. Picking a result writes no records or play events.
- Added weave validation, custom manifest-path support, safe handling of missing or malformed configurations, and checks for a changed saved weave before replacement. Saved YAML remains part of the existing draft, review and Git publishing flow.
- Added a small optional website example in `fabric/examples/weaves/` and a compact Loom guide. Existing homepage, themes, collection data, schemas, manifest and saved configurations are unchanged by the update.

Validation: 184 automated tests pass. New coverage exercises both actual workspace controllers together, shared project dialogs, successful simulated commits with unfinished forms, typed weave edits, saved-ID rendering, published/draft separation and cleanup. The site builds eight real pages and resolves the added assets under a project prefix. Full browser rendering and authenticated deployment remain unverified here; see `docs/verification.md`.

## 03B.3.1 — Clearer controls / 0.3.8 — 2026-12-06

- Made the view selector show Table or List beside its matching icon. The visible label, accessible name and selection state stay synchronised after view changes, string changes and empty searches.
- Gave Presentation a sliders icon, Appearance a gear and Publishing a cloud upload icon. Publish actions use the same publishing symbol; Commit and Repository retain their Git branch icon.
- Replaced the light-mode sun silhouette with a circular disc and separate rays. Dark mode retains its moon, and the theme button continues to describe its action accessibly.
- Renamed Open fabric to Open website in the project menu, retaining the external-link icon. The documented fabric concept and actual project paths remain intact.
- Bundled the added icons locally with source attribution and licenses. No icon runtime, font or network dependency was introduced.
- Updated the workbench and update guides. This is an overlay for 03B.3 / 0.3.7 and requires no data or configuration migration.

Validation: 160 automated tests pass with expanded controller assertions for the view label/icon, current appearance and Publish/Commit state. The icons were rendered and inspected at 14, 28 and 48 pixels in light and dark colours; this is an asset check, not a live-browser layout test. Release archives and the generated site were checked separately.

## 03B.3 — Entry-only knots / 0.3.7 — 2026-12-06

- Anchored String actions beneath its own button. The popup shifts only when needed to stay within the viewport, and recalculates after resizing or wrapping.
- Added Entry only to the knot editor alongside its page controls. It is available for every string. The automatic slug control is disabled while enabled, and any stored slug and other form values are retained. Schema-owned slug fields remain editable data.
- Added optional Boolean record metadata `entryOnly`. True keeps a knot as data without a page or preview modal; absent or false preserves ordinary page eligibility. Existing records are not changed by installing this release.
- Kept entries visible in Index, Editorial and Table output, references, filters, counters and randomisers. Their labels are plain text. Strings with Pages disabled now use plain labels in source previews as well as published output.
- Excluded entry-only detail pages from generated output, sitemaps and page counts. Successful rebuilds remove previous routes; switching back restores eligibility using the retained slug or stable ID. No redirect generation is added.
- Skipped dormant entry-only slugs during route reservation and automatic slug selection. Re-enabling validates active routes across strings before saving, and failed validation preserves drafts and input.
- Added shared `isEntryOnly()` behavior and documented `knotHref()` for custom links and preview triggers. The optional flag controls presentation and publishing; records remain available in the output data.
- Updated compact workbench, API, theme, publishing and update guides. No collection or schema migration, runtime dependency or authentication change.

Validation: 160 automated tests pass. New coverage includes menu geometry, form/source and duplication flows, Boolean metadata, references and weaves, mixed collection rendering, preview guards, route collisions, stale-page cleanup and restoration. The release is an overlay for 03B.2.1 / 0.3.6. Live browser rendering and authenticated deployment remain unverified here.

## 03B.2.1 — Workbench refinements / 0.3.6 — 2026-12-06

- Brightened the green and red connection indicators and notification borders in light and dark mode.
- Moved the single toast to the bottom centre, above the status bar, with mobile safe-area spacing. The ten-second timer, animated border, hover/focus pause and close button are unchanged.
- Left-aligned all shared menu actions consistently, including Repository and the Table/List choices. Selection ticks remain at the trailing edge.
- Kept Table as a real table at every screen size and for schemas with more than seven fields. Removed both automatic list fallbacks. Columns retain a readable minimum width and scroll horizontally within the data pane; its scrollbars remain within the visible pane. List remains an explicit alternative.
- Made the table scroll region keyboard-focusable with an accessible name and visible focus outline. Existing field selection, record values and inspector behavior are preserved.
- Updated the workbench and update guides. No new runtime dependency, collection migration or publishing setup is required.

Validation: 133 automated tests pass, including updated wide-schema coverage and a mobile-width Table/List controller regression. The release overlay is checked against 03B.2 / 0.3.5 and the site builds successfully. Browser rendering and touch scrolling still require a visual check in a normal browser.

## 03B.2 — Workbench clarity / 0.3.5 — 2026-12-06

- Made the labelled String selector the workbench context. Knots and Fields now switch within the selected string; the former Strings mode is labelled Fields to distinguish a collection from its field definitions.
- Moved Presentation beside these controls. Opening it retains an in-progress schema draft. Added a labelled String actions menu for creation, export and removal.
- Added `removeString()` and a confirmation explaining that removal unregisters the collection while retaining its YAML files and saved file drafts. Incoming schema references and saved weaves block removal. The homepage falls back to a remaining string; removing the last string leaves a usable empty project.
- Protected retained local file drafts against accidental replacement when reusing a removed string key. Existing Git checks also protect retained remote files.
- Consolidated transient notifications into one centred toast. It closes after ten seconds, pauses its remaining time on hover or keyboard focus, and has a close button. Its animated border follows the same countdown; reduced-motion preferences use a static border. Errors no longer appear again in the editor or footer, and typing does not dismiss them.
- Added a visible Connected/Local control. Green/red dots show session connection state; success/error toast borders use the same limited colour exception. Disconnect and direct invalid-credential responses clear the connection indicator.
- Standardised checkbox padding, label spacing and two-column groups in record, field and Presentation controls. Added labelled checkbox groups and input-to-help associations. Reference choices now retain valid zero and false display values.
- Allowed narrow header controls to wrap and anchored String actions to its context to avoid overflowing a narrow pane. Kept the flat bordered design, existing light/dark controls and deferred Loom UI.
- Kept publishing settings usable after removing the final string. Updated the compact guides and retained the previous native-fetch binding fix.

Validation: 132 automated tests pass, including countdown/hover/focus/close behavior, navigation, connection state, form semantics and retained-file removal. A remove-last-string build produced an empty homepage and working workbench without deleting source YAML. This is a direct overlay for 03B.1.1 / 0.3.4; no data or folder migration is required. Real-browser visual and authenticated GitHub verification remain outstanding.

## 03B.1.1 — Browser fetch fix / 0.3.4 — 2026-12-06

- Fixed repository connection throwing `'fetch' called on an object that does not implement interface Window`. The default native fetch function is now bound to the browser global before the repository adapter stores it.
- The same corrected request path covers connecting, reading repository files, committing and checking publishing status. Explicitly supplied fetch functions retain their own binding.
- Added a regression that reproduces the exact failure with a strict browser-style fetch receiver and covers the subsequent read, commit and publication calls. A second regression verifies a custom fetcher is preserved.
- No collection, schema, manifest, theme, workflow or token-storage changes. This is a direct overlay for 03B.1 / 0.3.3; no migration installer is needed.

Validation: the new receiver regression failed before the fix and passes afterwards. Full automated suite: 100 passing tests. Live authenticated GitHub and real-browser verification remain outstanding.


## 03B.1 — Pages and publishing / 0.3.3 — 2026-12-06

- Consolidated the project into `knott/`, `data/`, `fabric/` and `docs/`; the workbench opens at `/knott/`.
- Added a checked migration installer for 03B, with code conflict detection, original-file recovery copies, unchanged data/schema bytes and preserved manifest comments.
- Migrated saved browser draft paths while keeping their project namespace and a recovery snapshot.
- Added real static knot pages and string indexes with clean URLs, stable generated slugs, route validation, project-prefix support and direct-load HTML content.
- Added optional Node publishing to `dist/`, controlled replacement of previous builds, canonical metadata and sitemap generation when a site URL is known.
- Added the GitHub Pages workflow and a compact Publishing panel in the existing workbench inspector. Save remains local; Publish commits reviewed drafts and tracks the corresponding workflow deployment separately.
- Added optional detail-field selection and small Markdown, URL and image field types. Notes and other declared fields appear in detail views.
- Added editable knot templates for the three existing themes and detail previews when serving the source project.
- Kept the approved workbench layout, automatic/light/dark appearance, contextual help and deferred Loom navigation.
- Isolated developer test data from the user's own collection. The publishing workflow validates current content instead of comparing it with sample records.
- Updated the compact documentation and retained vendor/icon licenses.

Validation: automated core, workbench-controller, Git API, content, routing and publisher checks; migration and local HTTP verification. No authenticated GitHub deployment or real-browser visual test was performed in this environment.


Each increment records the changes, compatibility notes and remaining limits here. Releases are supplied as TAR archives; overlays preserve the existing Git repository.

## 0.3.2 — Increment 03B / Bare fabric (2026-12-06)

- Replaced the root board-game dashboard with Index: a heading and plain list using a string's primary display field. No randomiser, counters, filters or writing controls on the homepage.
- Added independent Index, Editorial and Table example pages in `themes/`. The latter two also display the schema's secondary fields. The pages read the same data through a small optional renderer; no theme engine, build step or runtime dependency.
- Choose the source with `data-string` in the HTML. Change a theme through ordinary CSS. All examples follow system light/dark appearance, independent of workbench preferences.
- Preserved the 02 board-game experiment at `examples/boardgames/`, using its original assets. No changes to the workbench, core, configuration, schemas, strings or Loom.
- Seven new automated fabric checks (54 total): alternate strings, empty and missing data, field selection, value formatting, safe text rendering and updates. Real-browser visual and live GitHub commit verification remain outstanding.

## 0.3.1 — Increment 03A.1 / Data-first workbench (2026-12-06)

### Changed

- Removed the elevated toolbar and card-like editor. The compact header contains project utilities; workbench and string selectors sit directly above the data list. Small radii, grayscale surfaces and borders replace shadows.
- The inspector opens on selection and closes completely. With it closed the data list takes the full workspace and shows every schema field. When open, the list shows the configured primary and supporting fields; values wrap without ellipses. Table mode is the default, with labelled responsive rows for narrower widths or very wide schemas.
- Structure fields use a columned list. Existing search, list mode, forms, Source, local draft and Git controls remain available.
- Added on-demand workspace and field help, including fallbacks for all eight field types. Optional schema `description` text is editable as Help text and appears only when requested. Help boxes expand in the form rather than being clipped by the inspector.
- Standardised field, label, checkbox, textarea and control spacing around CSS tokens. Retained Automatic, Light and Dark modes.
- Locally bundled a small Font Awesome Free 6.7.2 SVG subset (CC BY 4.0) with attribution and license; no icon runtime or remote dependency. Lucide was not available in the build environment.

### Compatibility and checks

- Overlay for 0.3.0 only. No changes to data, schemas, manifest, core, Loom or homepage. The optional help field uses the existing schema description property; existing strings need no migration.
- 47 automated tests pass, including five new workbench tests for full/split columns, complete list values, contextual help, editable schema descriptions and wide schemas. No real-browser layout or live GitHub write verification in this environment.

## 0.3.0 — Increment 03A / Workspace (2026-12-06)

### Changed

- Replaced the permanent navigation sidebar with a compact toolbar and Knots/Strings and string dropdowns.
- Select → Work layout: open lists on a continuous surface, one rounded editor, contextual menus and help.
- Strings mode selects individual fields or Presentation; edits accumulate in one schema draft, with explicit Save and Source access.
- Removed repeated descriptions, record numbering, paths and other secondary metadata from the default UI. Local drafts and pending commits remain explicit.
- Soft monochrome theme, gentle elevation, rounded geometry and a responsive single-area mobile editor. Appearance follows the system in Automatic mode, with a quick light/dark switch and browser-local preferences.
- Loom removed from navigation; the existing Loom implementation and saved weaves remain intact.

### Compatibility and scope

- Overlay for 0.2.0. No changes to the data API, Git adapter, project manifest, schemas, strings, weave files or homepage. Homepage simplification remains 03B.
- Existing saved drafts and appearance preferences use the same browser storage keys. Save stages local drafts; Commit still reviews and writes them to Git.
- No build step or new runtime dependencies.
- 42 automated checks pass: 34 existing data/Git/weave tests and 8 workbench controller checks using a lightweight DOM harness. Real browser rendering and a live GitHub write remain unverified.

## 0.2.0 — Increment 02 / Working prototype (2026-12-06)

### Added

- Editable knots, local draft persistence, validation and explicit Git commit controls in the existing workbench.
- Form and YAML source editing, string creation and a visual field structure editor.
- Filter, Randomiser and Counter weaves with configuration, live preview, data inspection and HTML/JavaScript export in the Loom.
- Saved weave configurations that can be reopened independently of exported code.
- A board-game reference fabric using the shared API for selection, play logging and activity calculations.
- A GitHub adapter for atomic multi-file commits, preserving drafts when remote content changes.
- Short setup, workbench, API, update and project-decision documentation.

### Changed

- Added locally included YAML parsing for ordinary block YAML. Existing Increment 01 JSON-compatible YAML remains readable.
- Full starter files now use block YAML; the update archive leaves existing project configuration, schemas and data untouched.
- Extended the read-only API with validated writes and change subscriptions.
- Kept the workbench and fabric styles independent, with a monochrome default and theme variables.

### Verification

- 34 automated checks pass for YAML, validation, drafts, references, concurrent local edits, Git conflicts, selection logic and generated code.
- All JavaScript modules parse and their local imports resolve; both interfaces and their assets are served correctly below a project URL prefix.
- Output from the draft TAR generator was extracted and its UTF-8 data and relative file paths verified.

### Limits

- Saving a draft changes browser state; only an explicit Git commit updates the repository.
- GitHub writes are tested with a simulated API. A live authenticated repository is not part of the release verification.
- Browser interaction and visual review remain unverified; verification covers automated data, Git and generated-code checks.
- YAML comments and original formatting are not retained when edited files are serialised.
- List fields contain strings. Nested field builders and round-tripping edited JavaScript back into Loom controls are deferred.

## 0.1.0 — Increment 01 / Foundation (2026-12-06)

- Established the core, workbench, strings, schemas, weaves and documentation directories.
- Added a read-only data API, two illustrative strings and independent frontend demonstration.
- Added a single workspace with string navigation, searchable list/table views, contextual knot and schema inspection, and light/dark appearance.
- Git writes, editable forms, schema construction and Loom functionality are intentionally deferred.
- Initial YAML files use the JSON-compatible YAML 1.2 subset; full YAML parsing is deferred until a parser can be vendored and tested.
