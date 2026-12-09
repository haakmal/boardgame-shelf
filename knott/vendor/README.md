# Vendored YAML parser

`yaml.mjs` contains **yaml 2.9.0** by Eemeli Aro, under the accompanying ISC
licence. Upstream: https://github.com/eemeli/yaml/tree/v2.9.0 . Documentation:
https://eemeli.org/yaml/ . This is a pinned dependency, not a claim to be the
latest release.

The 72 dependency module bodies were obtained from the installed pnpm
distribution's copy of yaml 2.9.0. They are wrapped into one browser ES module
with its internal CommonJS adapter. Absolute build paths were shortened in
module labels. Node `process` imports are replaced with an empty environment;
the Node `buffer` import is replaced with an empty object so the upstream
browser `atob`/`btoa` branches remain available. No Node runtime, package
installation, CDN or build is required to run Knott.

Knott's small wrapper in `core/yaml.js` deliberately accepts YAML 1.2 core
values only. It rejects aliases, non-core tags, repeated mapping keys,
non-finite numbers, unsafe object keys and overly deep or large documents.
The alias restriction also keeps recursive merge processing outside the
supported data format. Source editing supports block and flow notation;
form saves regenerate readable YAML and do not preserve comments or layout.

To replace this dependency, use an official browser distribution, retain
the licence, and rerun the core tests. Do not add a CDN dependency to the
application merely to update the parser.

Acorn 8.15.0 (`acorn.mjs`, `acorn.LICENSE`) is an MIT-licensed ECMAScript parser from https://github.com/acornjs/acorn. Knott uses it to check theme configuration module syntax without executing source. It runs locally, with no dependency installation or network service.
Five illustrative import/export comments use MODULE_SPECIFIER instead of a quoted ellipsis so older Boardgame Shelf asset-graph checks do not treat the examples as real relative imports. Executable parser code is unchanged.
