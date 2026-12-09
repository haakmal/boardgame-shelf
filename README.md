# Boardgames 01.8 — Interface refinement

Install Knott 04.9.2 first. Requires Boardgames 01.7. Extract outside the project, preview and apply from its root:

```sh
node ~/Downloads/knott-boardgames-01.8-interface/update.mjs --root "$PWD"
node ~/Downloads/knott-boardgames-01.8-interface/update.mjs --root "$PWD" --apply
npm run check
```

Hard refresh once to replace a cached boot.js. The existing homepage is intentionally preserved. Its head should contain a render-blocking stylesheet link with id `theme-style` pointing to `fabric/themes/boardgames/style.css` and the stable `fabric/themes/boardgames/boot.js` module should remain in the page. If the link points to the old Index theme, correct that single link. Do not copy the starter over authored content. The new loader keeps the existing stylesheet active while the release-specific CSS loads, then starts the application. This avoids replacing the active link before the new sheet has arrived. With a missing/incorrect initial stylesheet, correct styling still depends on the initial link being fixed. No mandatory migration. Native-browser first-paint timing and icons remain local acceptance checks.
