# Compiled published data

Boardgame Shelf 01.9.1 uses Knott 04.11's versioned data API and weave runtime. Install the core patch first. No settings, data, homepage, layout or stylesheet source changes are required.

On the published site, the generated public page includes the `knott-compiled` meta marker. The application can then fetch content-addressed JSON for the manifest, games, play history and schemas. Saved weave YAML retains its existing path. Source preview, drafts, explicit fresh reads and missing artifacts continue to use the normal YAML path. Picker and Played still initialise independently.

After the core and theme updates are deployed, hard-refresh, then inspect the public page's Network panel for `knott/compiled/` requests. Workbench and a source checkout should use YAML. Verify the full shelf, filtering, detail pages, picker, play logging and Direct Push. No new GitHub write is required merely to test reading the catalogue. To disable compilation, set `publishing.compiledData: false` in the existing `knott.yaml` mapping and rebuild. Do not clear your browser drafts.

See `knott/updates/04.11.md` for the format, fallback, benchmarks and limitations. The snapshot contains both authored YAML and parsed values to preserve the exact Git comparison base; slower networks may benefit less than the CPU measurements suggest.
