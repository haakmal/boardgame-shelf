# Measuring Boardgame Shelf performance

## Repeatable browser comparison

Use the same catalogue, device, browser, network setting and page URL. Test the old release before applying the update if a separate copy is available. In Chromium DevTools open Network and use a fixed throttling profile. Record three cold loads with Disable cache checked, then three warm loads with it unchecked. In Performance record each reload and inspect the first frame in which the catalogue is visible and the interaction becomes available. Compare medians, not the fastest run. Keep DevTools settings consistent. Do not delete browser storage: Disable cache does not require deleting drafts.

For 01.9, the expected critical path is release manifest → theme import → project manifest → Games and Play history → shelf. CSS replacement overlaps import, and schema/saved weave reads overlap the essential data. The picker and Played controls can become ready independently. The initial stylesheet remains active during replacement. Some browsers may combine or defer requests; do not infer exact timings from request count alone.

Inspect the Network waterfall for `release.json`, `app.js`, `knott.yaml`, the Games and Play history YAML files, schemas, `saved.yaml`, and image requests. A cold release check intentionally uses a timestamp and `no-store` for compatibility with stable homepages. A large slow cover is independent of catalogue data; inspect transferred sizes and host response latency. Use appropriately sized JPEG, WebP or AVIF covers where you control the files; keep the original artwork separately. No image is resized, rewritten or fetched by the publisher in this update. Missing or failed images retain the title fallback.

## Deterministic regression tests

Run `node --test knott/tests/boardgames-app.test.js knott/tests/boardgames-boot.test.js` from the project root. The 77-game test deliberately withholds the weave and play-schema responses while asserting that every card is already displayed. Releasing the weave response enables the picker; releasing the play schema subsequently enables Played. Card DOM identity is unchanged at both milestones. A separate loader test withholds the stylesheet replacement and asserts the app import begins before it completes. These tests prove dependency ordering and avoid arbitrary time thresholds, but do not measure browser layout, image decoding or end-to-end first paint.
