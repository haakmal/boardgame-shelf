# Boardgames theme changelog

## 01.3 — Appearance and automatic asset versions — 2026-12-08

- Added a compact appearance menu beside Workbench with Automatic, Light and Dark choices.
- Kept the existing paper/stone and charcoal/slate palettes. Automatic follows the system preference; it does not use a time-of-day schedule.
- Remembered the appearance choice per browser and project, independently of Workbench settings and CMS drafts.
- Added a stable `boot.js` entry point that reads fresh theme release metadata and loads the matching application and stylesheet versions.
- Removed release numbers from the supplied homepage, collection and detail templates' asset references. Existing homepages need one final switch to the stable loader; later theme updates no longer require editing their version strings.
- Preserved authored homepage content, theme settings, saved weave connections, collections and the root README.
- Added focused checks for appearance controls and release-based loading, including project-subfolder paths and failure handling.
- Verified with 387 passing automated checks and an isolated eight-page publication build.

Apply after **Boardgames 01.2** on Knott **04.3 / 0.6.0-rc.5**. Follow the one-time homepage reference change in [README](README.md#update-from-theme-012); do not replace your homepage. Local testing still works through your existing static server without publishing.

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
