# Boardgame Shelf 01.11.1 — Theme configuration

Requires Knott 04.13.1. Keep your existing `settings.js`, data, homepage and saved Weaves. The new `theme.yaml` advertises the current defaults and mappings. Select Boardgame Shelf in Appearance → Website (register its folder if needed). The site title is directly visible. Open Theme configuration for Content (Games and Play history), Connections (Thread, Filters, Picker and Play logging) and Other settings (recent-play window). Weave selectors display names filtered by type and String. Open Field mappings to choose compatible Fields, including your existing numeric duration and session count. Select `Use theme value` to restore your existing JavaScript mapping or default. No records or schema keys are changed.

Save stages project overrides in `knott.yaml`; open or refresh the source preview to apply them. Publish to make them available on the deployed site. The built-in catalogue and actual runtime Thread use the effective Games and Thread settings. In Loom, choose the matching Games String, then the known Thread (default `shelf`). It is a declaration, not a separately created entity. Existing manual Thread names remain valid. Changing the Thread name requires updating any connected saved Weaves to match. The picker and Played IDs must refer to the appropriate Weave types; the existing setup diagnostics remain available. Changing a source String may require changing corresponding Weaves, role mappings and relations.

The static legacy settings inspector does not evaluate JavaScript. When a setting is computed dynamically, enter an explicit override if you need Loom to discover that name. The actual theme imports your trusted settings.js as before and uses explicit overrides only. Existing static fallback metadata is unchanged. The same browser can preview saved drafts; unsaved modal edits do not affect a preview. See [Theme contracts](../../../../docs/theme-contracts.md) for the full contract and precedence.

## Regions

In Appearance → Website → Theme configuration → Regions, place saved Weaves in Collection extras or Game extras. Existing homepages with the `data-bg-extra-weaves` area are supported; the controller creates an empty slot only if placements exist, and preserves other authored embeds. Supplied collection/detail templates declare slots for static publishing. All use the existing shared Thread registry; do not add another embed loader. The selected-game picker and Played controls remain independently owned. Reload after Save; publish for other browsers.

## Site identity and core links

Boardgame Shelf declares the Workbench, Handbook and Collection links in its `theme.yaml` `chrome` list. The corresponding HTML uses `data-knott-chrome` and `data-knott-chrome-label` markers. Knott's Appearance → Website controls can hide these links or change their labels without editing the theme. The Workbench icon remains accessible through its updated `aria-label` and `title`.
