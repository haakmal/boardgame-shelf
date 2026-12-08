# Third-party notices

Knott's original code and documentation are covered by the root [MIT licence](LICENSE). The bundled components below retain their own copyright and licence notices.

| Component | Included version / files | Licence and notice |
| --- | --- | --- |
| **yaml**, by Eemeli Aro | 2.9.0, bundled in `knott/vendor/yaml.mjs` | [ISC licence](knott/vendor/yaml.LICENSE) |
| **Font Awesome Free**, by Fonticons, Inc. | 6.7.2, SVGs in `knott/workbench/icons/`, excluding the original sun and chevron | SVG icons: **CC BY 4.0**, with embedded attribution and the bundled [licence notice](knott/workbench/icons/LICENSE.txt) |

These are pinned versions, not statements that they are the latest releases. Knott loads the included files locally; it does not require a CDN or icon runtime.

## YAML bundle

The browser bundle adapts the upstream modules for local ES-module use. Its packaging and supported YAML subset are described in [the vendor README](knott/vendor/README.md). Upstream: [eemeli/yaml 2.9.0](https://github.com/eemeli/yaml/tree/v2.9.0).

Retain the ISC notice when replacing or redistributing the bundle. Run the data and publishing checks after a parser change.

## Icon assets

The included Font Awesome SVGs retain their attribution comments. The bundled licence file includes upstream notices for fonts and code as well; the assets used here are SVG icons, to which the CC BY 4.0 icon terms apply. No Font Awesome font files are required by Knott.

See the [icon inventory and sources](knott/workbench/icons/README.md) and [Font Awesome's free licence](https://fontawesome.com/license/free).

`sun.svg` is original Knott artwork with its existing, separately scoped [MIT notice](knott/workbench/icons/SUN-LICENSE.txt). `chevron-right.svg` and the assets in `knott/brand/` are original project artwork, not Font Awesome icons. See [Brand assets](knott/brand/README.md) for their use and shared outline.
