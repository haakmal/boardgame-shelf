## 01.17 — Statistics

- Adds an opt-in responsive Statistics layout for Composed Pages and a Charts / Data presentation switch.
- Uses Knott 1.2 Aggregate results, related-record coverage and shared Page Threads.
- Documents lifetime versus filtered play activity, without hardcoded calculations or saved content.
- Preserves the catalogue, existing layouts, settings, navigation and root homepage. Requires Knott 1.2.0.

## 01.16 — Fabric Pages

- Opt-in managed navigation and shared theme Page layouts for history, collections, editorial content and composed interactions.
- Authored Pages reuse Knott 1.1 rendering and Page Threads, with independent appearance controls.
- Existing progressive catalogue and play logging unchanged.
- Root homepage remains project-owned; add the navigation slot explicitly.

# 01.15 — Headless Chains

- Remove the experimental catalogue Chain panel. Direct play uses the existing Played area, with a player count and explicit Record play action.
- Optional Game picker Chain uses the existing shortlist and selected-game interface; it runs read-only against the current catalogue snapshot, and never runs an Action on selection.
- Direct and picker connections use named Chain selectors. Blank settings retain standalone Weaves. No hardcoded IDs, data migration or settings overwrite.
- Requires Knott 04.20.7. Chain code loads only on explicit picker or play interaction. The headless logger stages local drafts; Direct Push remains available via the existing standalone logger.

# 01.14 — Record play Chain

- Optional saved Chain placement in the catalogue. Lazy-mount on disclosure; no Chain requests before opening.
- Record play uses the same execution controls as Loom and stages only an explicitly confirmed Play Knot. Existing picker, contextual logging and progressive shelf/table fallback remain intact.
- Requires Knott 04.20.3. Project settings, data, homepage and saved Chain definitions are retained.

# 01.13 — Progressive loading

- Publish a styled cover shelf or table before interactive initialisation.
- Restore the saved view before the static collection paints; leave links usable without JavaScript.
- Use Knott 04.18.6 startup module and compiled-data preloads; published pages skip the release probe.
- Align old import identities and unify single/multiple picker result presentation.
- Retain native lazy covers with Knott image states and title fallback.

# Boardgame Shelf 01.12 — Regions

- Declare Collection extras and Game extras in the existing theme contract. Place saved Weaves from Appearance. Existing authored embeds and the same page-local Thread registry are retained.
- Companion for Knott 04.13.2; current catalogue, picker, contextual Played, Direct Push, legacy settings and records are unchanged.

# Boardgame Shelf 01.11.1 — Composition compatibility

- Refine Appearance with site title first, collapsed Content/Connections/Field mappings, and saved Weave selectors filtered by type and String. Update the runtime asset identities for Knott 04.13.1. Keep existing settings.js, records, templates, interactions and homepage unchanged.

# Boardgame Shelf 01.11 — Theme contract

- Declare the existing catalogue Thread, editable title, String IDs, recent-play window, saved Weave IDs and Field roles through optional theme.yaml. Appearance and Loom use these declarations; actual Thread creation remains page-local.
- Apply explicit project settings on top of the imported legacy settings.js when the page mounts. Existing custom settings, data and saved Weaves are retained. Reload after a setting changes. No layout or data migration; use with Knott 04.13.

# Boardgame Shelf 01.10.1 — Contextual play logging

- Retain the original Played Button recipe and add an optional Input Form with only the mapped Players field. A Button binding Players to a named Page value also opens that form in Boardgame Shelf, without changing its saved configuration.
- Supply Game and Today through the existing Knott Input runtime. Validate the newly entered player count as a positive whole number within the game's known bounds; allow an empty count for an optional field. Do not copy the catalogue's filter into Play history. Existing data and defaults are untouched.
- Keep draft saving, completed-state protection, New entry, direct Push receipts, counters and Thread updates. The game detail view includes a collapsed Recent plays list (up to five sessions), with explicit unknown player counts.
- Add optional `fields.plays.players` mapping, setup guidance and regression coverage. No Knott core, authored homepage, saved Weaves, schema, settings or data migration.

# Boardgame Shelf 01.10 — Connected catalogue

- Adopt the page-local Thread registry and shared Filter contributions for catalogue, extra Weaves and headless Randomiser. Add optional `thread` and `weaves.filters` settings, with diagnostics and backward-compatible built-in filters.
- Add optional mapped numeric duration or duration range, conservative time budget, duration metadata, Unplayed and Availability filters, active restrictions, clear action, independent sorting and a separate collection presentation toolbar.
- Preserve single-result picking; support optional distinct multi-result shortlists and a visitor draw-count choice. Keep existing Played, Direct Push, appearance, relations, routes, fallback publication and author-owned data/settings.
- Preserve the progressive shelf render and retain unchanged catalogue DOM. Add coverage for connected consumers, no extra reads on filter changes, source failure, fixed conditions and presentation-only updates. No Knott core replacement or data migration.

# Boardgame Shelf 01.9.4 — Weave presentation compatibility

- Refresh the runtime and theme application entry for Knott 04.12.3. Extra placed Weaves can use Inline or Compact presentation. The built-in catalogue, picker, Played, Direct Push, templates and settings remain unchanged. Full Thread adoption remains 01.10.

# Boardgame Shelf 01.9.3 — Connected Weave compatibility

- Use Knott 04.12.2 runtime and versioned application entry. The theme’s custom picker explicitly retains one result even when a saved Randomiser specifies multiple results. Ordinary placed Weaves can use Threads; the existing shelf and custom picker remain independent until 01.10. No changes to authored templates, settings, data or Played.

# Boardgames 01.9.2 — Filter Weave compatibility

- Use Knott 04.12.1 Weave runtime so the saved list may contain the new `filter-controls` type without rejecting the existing picker or Played configuration.
- Refresh the theme entry/application asset identities via the release manifest; retain unchanged helper and core asset identities. No layout, settings, data or behaviour changes. Filter contributions do not yet control the Boardgame Shelf catalogue.

# Boardgames 01.9.1 — Compiled-data compatibility

- Load Knott 04.11 and its current weave runtime. Published pages can use the publisher’s compiled data; source previews and browser drafts continue to use YAML as needed. No layout, stylesheet, settings, homepage or record changes.

# Boardgames 01.9 — Theme performance

- Import the 04.10 cache-enabled Knott client using its current asset URL.
- Start release-specific CSS and JavaScript together; keep the initial stylesheet until a replacement loads, and keep the app usable if replacement CSS fails. Retain the stable loader and uncached release check for existing authored homepages.
- Start Games, Play history, needed schemas and saved weave reads concurrently. Render the complete catalogue after essential records and statistics arrive, without waiting for the picker or Played. Validate and enable those controls independently; show a pending state rather than an incorrect setup error.
- Update picker readiness without rebuilding cards or table rows. Preserve the catalogue DOM when its data snapshot is unchanged, including weave-only edits. Keep latest-refresh guards and preserve completed Played input state on history refresh.
- Parallelise detail reference and inverse-relation reads, reuse loaded self-reference records, reuse date formatting, and load the single detail cover eagerly while keeping shelf covers lazy and decoded asynchronously.
- Preserve theme appearance, settings, source/clean routes, data, schemas, saved weaves, drafts, Direct Push and homepage. No migration or core-file replacement.

# Boardgames 01.8 — Interface refinement

- Icon-only Workbench wrench, with accessible name and tooltip.
- Self-contained cloud-upload icon for Played Push.
- Preserve the initial stylesheet during release-specific replacement and start the app only after the new CSS loads. A failed replacement retains the original stylesheet and static fallback.
- Update the theme version and shipped templates. No existing homepage, settings, weave or data replacement.

## 01.7 — Direct Push — 2026-12-09

- Uses Knott 04.9 Input Push and the shared notification controller. Toasts inherit the shelf’s palette.
- Refreshes the theme asset graph; no settings, content or homepage changes.

# Boardgames 01.5 — Relational lists

## 01.6 — Native relations — 2026-12-09

- Uses Knott 04.7's shared inverse-relation resolver for draft-aware game detail pages. Entry-only related knots are included without links. No saved weave or template placement is required.
- Refreshes theme module versions and uses the common 04.7 renderer, including empty-field and conditional visibility handling.
- Keeps settings, home page, schemas, records and weaves unchanged. Requires Knott 04.7 and Boardgames 01.5.


- Supplies the current game ID and String ID to additional saved weaves on detail pages.
- Adds a reusable owned-expansions recipe and compact related-list styling. Requires Knott 04.4.
- No data migration or changes to user settings, root homepage or saved weaves.

# Boardgames theme changelog

## 01.4 fix 1 — Cleanup command paths — 2026-12-09

- Fixed the cleanup command silently exiting when its launch path and Node’s module path name the same file through different directory aliases, as can happen with macOS temporary folders.
- Compare canonical filesystem paths before deciding whether to run the CLI. File hashes, project validation, edited-file protection and cleanup destinations are unchanged.
- Added regressions for aliased parent folders, spaces in paths, preserved Node entry paths and importing the migration without running its command.
- Kept the website assets, release metadata, homepage references, data and repository documents unchanged. This is a maintenance fix for the 01.4 cleanup tool.

Apply `knott-boardgames-01.4-cleanup-fix.tar` over 01.4, rerun `npm run check`, and rerun the cleanup if it previously produced no output. The command remains safe to run after a completed cleanup.

## 01.4 — Theme organisation and guides — 2026-12-09

- Grouped the page controller and five runtime helpers under `assets/`; kept the required collection template, game template and stylesheet at the theme root.
- Moved the homepage starter and weave recipes into `examples/`, and the walkthrough and changelog into `docs/`.
- Kept the existing settings and bootstrap paths, with a small root application entry module so cached 01.3 loaders still reach the new code. Existing homepages need no asset-reference changes.
- Added a previewable cleanup command for the nine relocated old files. It checks original hashes and installed destinations, blocks all removals if any old file has been edited or any path is unsafe, and can be run repeatedly.
- Expanded Knott’s shared theming guide with a working first-theme tutorial, required and optional files, template and homepage responsibilities, CSS, relative paths, data access, weave placement and update workflows.
- Added ready-to-copy Boardgame Shelf repository README, contribution guide and changelog starters under `examples/project/`, with a clear credit and link to Knott.
- Preserved authored homepage content, site settings, collections, saved weaves, browser draft keys, existing repository documents and all appearance and play-logging behaviour.
- Verified with 394 passing automated checks and an isolated eight-page publication build, including cleanup safeguards and the cached-loader module path.

Apply after **Boardgames 01.3** on Knott **04.3 / 0.6.0-rc.5**. Follow the [update instructions](../README.md#update-from-theme-013), including cleanup. Repository-document starters are copied to the project root only when chosen.

## 01.3 — Appearance and automatic asset versions — 2026-12-08

- Added a compact appearance menu beside Workbench with Automatic, Light and Dark choices.
- Kept the existing paper/stone and charcoal/slate palettes. Automatic follows the system preference; it does not use a time-of-day schedule.
- Remembered the appearance choice per browser and project, independently of Workbench settings and CMS drafts.
- Added a stable `boot.js` entry point that reads fresh theme release metadata and loads the matching application and stylesheet versions.
- Removed release numbers from the supplied homepage, collection and detail templates' asset references. Existing homepages need one final switch to the stable loader; later theme updates no longer require editing their version strings.
- Preserved authored homepage content, theme settings, saved weave connections, collections and the root README.
- Added focused checks for appearance controls and release-based loading, including project-subfolder paths and failure handling.
- Verified with 387 passing automated checks and an isolated eight-page publication build.

Apply after **Boardgames 01.2** on Knott **04.3 / 0.6.0-rc.5**. Follow the one-time homepage reference change in the [walkthrough](WALKTHROUGH.md#1-install-in-your-fork); do not replace your homepage. Local testing still works through your existing static server without publishing.

## 01.2 — More room for the collection — 2026-12-08

- Replaced the duplicated site label and large heading with one compact catalogue title; kept Workbench in the corner.
- Changed to neutral paper, stone and ink surfaces with a restrained slate accent. Cover backgrounds no longer cycle through pastel colours.
- Put search, a labelled Filters menu, the picker and Shelf/Table controls in one compact toolbar.
- Kept player, type and neglected filters available inside the menu; a selected game appears only when needed and can be closed.
- Reduced card-caption spacing and used accessible icons for player counts, play counts and the Log play action.
- Kept the existing two-step logging flow: selecting a game opens its Played Input; only that Input saves a play.
- Tightened table spacing while retaining column labels and horizontal scrolling.
- Adapted earlier theme homepage markup in the browser so the update preserves authored paths and additional weaves.
- Kept field mappings, saved weave connections, browser-draft behaviour and the existing data format.
- Verified with 373 automated checks, including legacy-homepage layout preservation, accessible icon controls, filter-menu behaviour and play logging.

Apply after **Boardgames 01.1** on Knott **04.3 / 0.6.0-rc.5**. The overlay preserves the root homepage and README, theme settings, collections and saved weaves. The original 01.2 installation used versioned root asset references; the 01.3 loader replaces that step. Keep the desired title in the existing settings object.

## 01.1 — Clearer setup and quieter shelf — 2026-12-08

- Fixed source-page browser titles before data loads, including catalogue loading failures.
- Added plain source titles with `data-knott-title`; the supplied publisher update fills them with each generated page's title. Existing title slots remain supported.
- Reduced cover fallback type and clamped shelf names to two lines. Full names remain available to assistive technology and in tooltips.
- Combined shelf player/play counts into one line, retained categories in Table/details, and removed repeated Recent badges from the shelf.
- Simplified the picker to a divider row instead of an enclosing panel.
- Connected Played to the Game page-value name saved in Loom instead of requiring the literal name `gameId`.
- Added optional theme field mappings for game names, player limits, categories, availability, covers and play-history references/dates. Existing schemas and records keep their own field keys; omitted mappings use the starter defaults.
- Replaced the generic Played warning with the specific setting to correct. Fixed Game values, Update actions and non-Today dates are still rejected; the theme does not change saved weave settings.
- Retained completed Input controls across history updates to prevent accidental repeat submissions.
- Kept the source homepage’s Home link at the project root while theme previews retain their preview route.
- Clarified the homepage starter, subfolder links, browser drafts, local file export and GitHub publication. Local draft testing does not require Publish.
- Added focused controller and publication regression checks; the full check passes 368 tests and an isolated eight-page build. The overlay preserves the root homepage and README, theme settings, collections and saved weaves.

Requires Knott **04.3 / 0.6.0-rc.5** with the publisher update included in this archive. The Workbench and data format are unchanged.

## 01 — First theme — 2026-12-07

- Added a cover shelf and compact table with strong typography, restrained pastel accents, flat borders and narrow-screen layouts.
- Added live catalogue filters and a picker connected to a saved Loom Randomiser.
- Derived play totals and neglected status from Play history, using the latest five plays by default.
- Connected the current game's Played action to one reusable Input Button weave, with the game supplied as page context. Local drafts update the theme immediately.
- Added collection/detail templates and an explicit homepage starter, retaining Knott's clean published routes and Entry only behaviour.
- Added external cover URLs with a readable title fallback.
- Kept the Played control mounted across history updates, retained its completed-state guard, and rejected bindings that would log a fixed game instead of the current game.
- Added 19 isolated model, controller and publication checks, including custom routes under two project prefixes. The complete Knott check passes 350 tests.
- Included a Loom walkthrough, placement examples and four reference recipes. Installation adds theme files; existing collections, saved weaves, root README and homepage are retained until explicitly edited.

Requires Knott **04.3 / 0.6.0-rc.5**. This is a website theme; the CMS core and Workbench are unchanged.

## 01.12.1 — Site chrome integration

- Marked the Workbench, Handbook and Collection links for Knott's Appearance → Site identity and links controls.
- Applied project chrome overrides in the Boardgame Shelf browser controller.
- Updated the theme contract and release requirement to Knott 04.14.3.
- No catalogue, picker, play logging, Thread or settings.js behaviour changed.
