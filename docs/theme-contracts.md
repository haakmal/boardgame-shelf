# Theme contracts and configuration

Knott 04.13 adds optional `theme.yaml` contracts. The three-file theme (`index.html`, `knot.html`, `style.css`) remains valid without a contract. No template, content, schema or homepage migration is required. The [design charter](principles.md) continues to govern the system. 04.13.1 adds [Fabric composition](fabric-composition.md) and a quieter configuration interface. Composition regions remain a future increment.

## Configure an installed theme

Open **Appearance → Website**, select or register a theme. The common **Site identity and links** section is available for every theme; theme-specific settings remain grouped in the collapsed **Theme configuration** area. Field mappings are nested and grouped by source String. Themes with no exposed settings show a short default-configuration note. Common site identity and core-link controls are provided by Knott; the theme declares which of those controls it exposes. Theme-specific settings are declared by the theme contract. Field roles offer compatible existing Fields for the selected String. Changing a role does not rename a Field, copy a Knot or modify its schema. A missing or incompatible inherited mapping is displayed as unavailable; choose an existing Field if needed. `Use theme value` removes an explicit override. Save stages one `knott.yaml` draft; Publish follows the ordinary Git workflow. The preview link opens the source page without saving unsaved modal edits. A theme that uses the draft-aware client can see saved browser drafts after opening or refreshing its preview. Theme authors must use the configuration API to make settings affect their site; declaring settings does not magically change HTML or CSS.

## Declare a contract

Place a YAML file in `fabric/themes/<id>/theme.yaml`. Example:

```yaml
format: 1
name: My catalogue
version: "1.0"
description: A simple directory.
settings:
  - key: collection
    label: Source String
    type: string
    default: games
  - key: density
    label: Density
    type: select
    options: [compact, comfortable]
    default: comfortable
  - key: thread
    label: Catalogue Thread
    type: thread
    default: shelf
roles:
  - key: cover
    label: Cover
    sourceSetting: collection
    types: [image]
    default: image
threads:
  - id: shelf
    nameSetting: thread
    sourceSetting: collection
    label: Catalogue
chrome:
  - id: workbench
    label: Workbench link
    kind: link
    defaultLabel: Workbench
  - id: handbook
    label: Handbook link
    kind: link
    defaultLabel: Handbook
  - id: home
    label: Home link
    kind: link
    defaultLabel: Home
```

`format: 1` and `name` are required; `version` (quote it) and `description` are optional. The settings, roles, threads, chrome and regions lists and layouts mapping are optional. Keys are unique lowercase identifiers like Field keys. Settings have `key`, `label`, `type`, optional `description` and `default`. In 04.13.1, optional `group` is one of `appearance`, `content`, `connections`, `advanced` (otherwise inferred conservatively). A text setting may declare `weaveType` (`filter-controls`, `randomiser`, `counter`, `filter`, `form`) and optionally `weaveSourceSetting` naming a String setting. The editor offers saved Weave names with matching type and source; unavailable existing values remain visible and editable, and a failed catalogue read falls back to manual ID entry. These hints change only presentation, not storage or runtime validation. Named `layouts` may declare collection and knot HTML templates in `layouts/`; see [Fabric composition](fabric-composition.md). Supported types are `text` (optional `required`), `number` (`min`, `max`, `integer`), `boolean`, `select` (nonempty list of unique text `options`), `string` (registered String ID), and `thread` (valid Thread name). String IDs must exist when explicitly saved. Each role has a `key`, `label`, optional `description`, `types` (existing Field types), optional `default` Field key, and exactly one of `source` (fixed String ID) or `sourceSetting` (key of a String setting). A role with reference type may specify `referenceSourceSetting` to limit choices to references into that String. Each declared Thread has `id`, `label`, the same source choice, and optionally `nameSetting` (key of a Thread setting). A dynamic name supersedes the declared default ID; it is not a second Thread. Each `chrome` declaration has an `id`, `label`, and `kind` (`identity` or `link`), with an optional `defaultLabel` and `description`. The theme's HTML opts in using `data-knott-chrome="workbench"` on the link or identity wrapper and `data-knott-chrome-label="workbench"` on its visible text. Appearance exposes only the declared controls. `visible: false` hides the marked element; `label` changes the marked text, or the accessible name/title of an icon-only link. Unmarked HTML remains under the theme author's control.

Explicit project overrides are stored per theme:

```yaml
fabric:
  theme: my-theme
  themeSettings:
    my-theme:
      settings:
        density: compact
      roles:
        cover: box_art
      chrome:
        workbench: {visible: false, label: Workspace}
```

Unchanged themes and other entries remain intact. `knott.setFabric({themeSettings: {"my-theme": {settings: {density: "compact"}, roles: {cover: "box_art"}}}})` merges only the supplied keys; `null` in this API patch removes an override (not a stored null value). Invalid settings, undeclared chrome controls or incompatible explicit role mappings fail before staging. The source editor validates changes, and publication validates the active contract and explicit settings against the on-disk schemas before replacing a good build. If you rename or remove a mapped Field/ String, update the affected mapping before publishing. Inactive themes retain their settings when switching away.

## Consume settings in a theme

Use the same client as the rest of the theme. For example from `fabric/themes/my-theme/assets/app.js`:

```js
import {loadThemeContext} from '../../../../knott/core/theme-contract.js?v=04.13.1';
const manifest = await knott.config();
const context = await loadThemeContext(knott, manifest, 'my-theme');
const density = context?.settings.density || 'comfortable';
const coverKey = context?.roles.cover || 'image';
// Apply density and read game[coverKey] using your authored HTML/CSS.
```

This does not create a second configuration store. It reads the existing draft-aware or published client. Public configuration is not suitable for secrets. Custom controllers decide when to reload or remount after settings change. The publisher copies the contract as an ordinary Fabric asset; arbitrary theme JavaScript is never run during validation.

## Existing JavaScript settings

A contract setting or role can declare `legacy: fields.games.duration` or another simple dotted property path within `export const settings = {...}`. Precedence is explicit YAML override, then legacy value, then contract default. Workbench only inspects a single static exported settings object; it never imports or executes theme JavaScript. Computed expressions, spreads, additional executable statements and other dynamic settings are reported as unresolved, not guessed. Use an explicit project override or retain manual configuration in such cases. A theme can apply explicit overrides to its actual imported settings object using `applyThemeOverrides(contract, legacySettings, manifest.fabric?.themeSettings?.[id])`. It copies the modified branches and leaves the original object intact. Defaults for absent legacy properties remain the responsibility of the theme; contract defaults should describe the actual defaults. Boardgame Shelf 01.11 adopts this adapter and preserves its existing `settings.js`. Reload after saving settings to apply them in the source preview; publish for other browsers. Static fallback metadata still follows the existing publisher, not the theme's runtime presentation settings.

## Discover Threads in Loom

The selected theme's declared Threads and those used by saved Filter, Randomiser, Counter and Filtered list Weaves appear in a contextual chooser for the selected String. Theme declarations and saved Weave names are shown as origins; they do not prove that a particular page actually mounts those components. Choose Independent for a read Weave without a connection, choose a known Thread, or enter a custom name. Filter Weaves still require a Thread. Conflicting names on different Strings are noted; page-local registries retain their existing same-name/source constraints. The runtime is unchanged. No Thread file, storage or global registry is created. Dynamic legacy Thread names that cannot be inspected do not appear as declarations until explicitly overridden. Older themes without a contract remain discoverable through their saved Weaves or manually entered names.

## Authoring and checks

Retain the original theme files, ordinary paths and explicit embed ownership. Use `npm run check` on Node 24. Test with and without a contract, existing JavaScript settings, per-theme overrides, role changes, String changes, reset, known/custom Threads, saved Weave previews, and published output under a project prefix. The settings UI is opt-in; no need to migrate a working theme. See [Threads](threads.md), [Themes](fabric.md) and [Connected Weaves](connected-weaves.md).

## Regions

Optional `regions` declarations expose ordered saved-Weave placements. See [Regions and reference themes](regions.md).
