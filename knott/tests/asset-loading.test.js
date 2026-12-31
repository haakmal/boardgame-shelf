// Model a browser retaining old unversioned assets after refreshing the HTML.
// This checks requested URLs and module identity, not browser layout or headers.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdtemp, rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {publish} from '../publish.mjs';
import {parse as parseModule} from '../vendor/acorn.mjs';
import {copyProjectFixture} from './project-fixture.js';

const sourceRoot = fileURLToPath(new URL('../../', import.meta.url));
// The site's package name/version may differ from its installed Knott assets.
const version = '0.6.0-rc.5';
const changedModules = [
  'knott/workbench/workbench.js', 'knott/workbench/records.js', 'knott/workbench/loom.js',
  'knott/workbench/site-appearance.js', 'knott/workbench/getting-started.js',
  'knott/core/knott.js', 'knott/core/github.js', 'knott/core/themes.js',
  'fabric/weaves/runtime.js', 'fabric/weaves/input.js', 'fabric/weaves/input-config.js'
];
const changedStyles = ['knott/workbench/styles/workbench.css', 'knott/workbench/styles/loom.css', 'fabric/weaves/style.css'];
const patchedAssets = new Set([
  'knott/workbench/workbench.js', 'knott/workbench/records.js', 'knott/workbench/styles/workbench.css', 'knott/workbench/styles/loom.css', 'knott/workbench/loom.js', 'fabric/weaves/runtime.js', 'fabric/weaves/input.js', 'fabric/weaves/input-config.js', 'knott/core/knott.js', 'knott/core/github.js', 'knott/core/themes.js', 'knott/workbench/site-appearance.js', 'knott/workbench/getting-started.js', 'fabric/weaves/style.css'
]);

async function verifyFreshGraph(root, basePath) {
  const base = new URL(basePath, 'https://knott-cache.test/');
  const page = new URL('knott/', base);
  const oldCache = new Map([...changedModules, ...changedStyles].map(file => [new URL(file, base).href, `OLD_CACHED_ASSET:${file}`]));
  // 04.3 already versioned the entry module, but not records.js or Workbench CSS.
  oldCache.set(new URL(`knott/workbench/workbench.js?v=${version}`, base).href, 'OLD_CACHED_WORKBENCH_04_3');
  for (const file of patchedAssets) for (const patch of ['04.3.1','04.4','04.5','04.6','04.6.1']) oldCache.set(new URL(`${file}?v=${version}&patch=${patch}`, base).href, `OLD_PATCH:${file}`);
  for (const patch of ['04.6','04.6.1']) oldCache.set(new URL(`knott/workbench/configuration.js?v=${patch}`, base).href, 'OLD_EDITOR');
  for (const file of ['knott/workbench/workbench.js','knott/workbench/styles/workbench.css']) oldCache.set(new URL(`${file}?v=${version}&patch=04.7`,base).href,'OLD_04_7');
  for(const file of ['knott/workbench/workbench.js','knott/workbench/styles/workbench.css'])oldCache.set(new URL(`${file}?v=${version}&patch=04.7.1`,base).href,'OLD_04_7_1');
  oldCache.set(new URL(`knott/workbench/records.js?v=${version}&patch=04.3.2`,base).href,'OLD_RECORDS');
  oldCache.set(new URL('knott/workbench/fields.js?v=04.7',base).href,'OLD_FIELDS');
  for(const file of ['knott/workbench/workbench.js','knott/workbench/styles/workbench.css']) oldCache.set(new URL(`${file}?v=${version}&patch=04.9.4`,base).href,'OLD_04_9_4');
  oldCache.set(new URL('knott/workbench/styles/icons.css?v=04.9.4',base).href,'OLD_ICONS');
  for (const file of ['knott/workbench/workbench.js','knott/core/knott.js','knott/core/github.js']) for (const patch of ['04.9','04.9.5']) oldCache.set(new URL(`${file}?v=${version}&patch=${patch}`,base).href,'OLD_CORE');
  oldCache.set(new URL(`knott/workbench/workbench.js?v=${version}&patch=04.10`,base).href,'OLD_WORKBENCH');
  oldCache.set(new URL(`knott/workbench/records.js?v=${version}&patch=04.8`,base).href,'OLD_RECORDS');
  oldCache.set(new URL(`knott/workbench/workbench.js?v=${version}&patch=04.10.1`,base).href,'OLD_WORKBENCH');
  oldCache.set(new URL(`knott/workbench/loom.js?v=${version}&patch=04.9.4`,base).href,'OLD_LOOM');
  for (const [file,patch] of [['knott/workbench/workbench.js','04.10.2'],['knott/workbench/loom.js','04.10.2'],['knott/core/knott.js','04.10'],['knott/core/github.js','04.10'],['fabric/weaves/runtime.js','04.9'],['fabric/weaves/input.js','04.9']]) oldCache.set(new URL(`${file}?v=${version}&patch=${patch}`,base).href,'OLD_OPTIMISATION');
  for (const [file, patch] of [['knott/workbench/workbench.js','04.11'],['knott/workbench/loom.js','04.11'],['fabric/weaves/runtime.js','04.11'],['fabric/weaves/style.css','04.9']]) oldCache.set(new URL(`${file}?v=${version}&patch=${patch}`,base).href,'OLD_PRE_FILTER');
  for (const file of ['knott/workbench/workbench.js','knott/workbench/loom.js','fabric/weaves/runtime.js']) oldCache.set(new URL(`${file}?v=${version}&patch=${file.includes("loom-filter")?"04.13":"04.12.1"}`,base).href,'OLD_FILTER');
  for (const file of ['knott/workbench/workbench.js','knott/workbench/loom.js','fabric/weaves/runtime.js']) oldCache.set(new URL(`${file}?v=${version}&patch=04.12.2`,base).href,'OLD_CONNECTED');
  oldCache.set(new URL(`fabric/weaves/style.css?v=${version}&patch=04.12.1`,base).href,'OLD_FILTER_STYLE');
  for(const file of ['knott/workbench/workbench.js','knott/workbench/loom.js'])oldCache.set(new URL(`${file}?v=${version}&patch=04.12.3`,base).href,'OLD_PRESENTATION');
  for(const file of ['knott/core/knott.js','knott/core/github.js'])oldCache.set(new URL(`${file}?v=${version}&patch=04.11`,base).href,'OLD_CORE');
  for (const file of ['knott/workbench/workbench.js','knott/workbench/styles/workbench.css']) oldCache.set(new URL(`${file}?v=${version}&patch=04.13.2`,base).href,'OLD_LOGIN');
  oldCache.set(new URL('knott/workbench/local-lock.js?v=04.9.1',base).href,'OLD_LOGIN');
  for(const file of ['knott/workbench/workbench.js','knott/workbench/site-appearance.js','knott/core/knott.js'])oldCache.set(new URL(`${file}?v=${version}&patch=04.15`,base).href,'OLD_EDITORIAL');
  oldCache.set(new URL('knott/workbench/theme-configuration.js?v=04.15',base).href,'OLD_EDITORIAL');
  oldCache.set(new URL(`knott/workbench/styles/workbench.css?v=${version}&patch=04.14.3`,base).href,'OLD_EDITORIAL');
  oldCache.set(new URL(`knott/workbench/styles/loom.css?v=${version}&patch=04.9.4`,base).href,'OLD_EDITORIAL');
  oldCache.set(new URL(`knott/workbench/workbench.js?v=${version}&patch=04.16`,base).href,'OLD_DRAFT_EDITOR');
  oldCache.set(new URL('knott/workbench/knot-drafts.js?v=04.16',base).href,'OLD_DRAFT_STORE');
  oldCache.set(new URL(`knott/workbench/workbench.js?v=${version}&patch=04.16.1`,base).href,'OLD_RECOVERY_EDITOR');
  oldCache.set(new URL(`knott/workbench/styles/workbench.css?v=${version}&patch=04.16`,base).href,'OLD_RECOVERY_STYLE');
  for(const file of ['knott/workbench/workbench.js','knott/workbench/styles/workbench.css'])oldCache.set(new URL(`${file}?v=${version}&patch=04.18.4`,base).href,'OLD_MULTI_SELECT');
  oldCache.set(new URL(`knott/workbench/records.js?v=${version}&patch=04.18.3`,base).href,'OLD_RECORDS');
  oldCache.set(new URL('knott/workbench/fields.js?v=04.18.4',base).href,'OLD_FIELDS');
  oldCache.set(new URL('knott/workbench/markdown-editor.js?v=04.14.3',base).href,'OLD_MARKDOWN');
  oldCache.set(new URL('knott/workbench/styles/icons.css?v=04.18.2',base).href,'OLD_SELECTION_ICONS');
  oldCache.set(new URL(`knott/workbench/workbench.js?v=${version}&patch=04.18.6`,base).href,'OLD_UPDATE_UI');
  oldCache.set(new URL(`knott/workbench/styles/workbench.css?v=${version}&patch=04.18.5`,base).href,'OLD_UPDATE_STYLE');
  oldCache.set(new URL(`knott/workbench/workbench.js?v=${version}&patch=1.4.0`,base).href,'OLD_1_4_0');
  oldCache.set(new URL('knott/workbench/update-installation.js?v=1.2.1',base).href,'OLD_TEXT_UPDATER');
  oldCache.set(new URL('knott/workbench/update-discovery.js?v=1.4.0',base).href,'OLD_DISCOVERY');
  for(const [file,patch] of [['knott/workbench/workbench.js','1.4.1'],['knott/workbench/loom.js','1.4.0'],['fabric/weaves/runtime.js','1.4.0'],['fabric/weaves/input.js','1.4.0'],['fabric/weaves/input-config.js','04.14.1']])oldCache.set(new URL(`${file}?v=${version}&patch=${patch}`,base).href,'OLD_CONTEXTUAL');
  for(const file of ['knott/workbench/workbench.js','knott/workbench/loom.js','fabric/weaves/runtime.js','fabric/weaves/input.js','fabric/weaves/input-config.js'])oldCache.set(new URL(`${file}?v=${version}&patch=1.5.0-alpha.1`,base).href,'OLD_ALPHA1');
  for(const file of ['knott/core/relations.js','knott/core/validation.js'])oldCache.set(new URL(file,base).href,'OLD_RELATION_SCHEMA');
  oldCache.set(new URL('knott/core/validation.js?v=04.14.1',base).href,'OLD_RELATION_SCHEMA');
  oldCache.set(new URL('knott/core/aggregate.js?v=1.2.0',base).href,'OLD_AGGREGATE');
  const responses = new Map();
  const modules = new Set();
  const styles = new Set();
  async function fetchAsset(url) {
    const key = url.href;
    if (responses.has(key)) return responses.get(key);
    assert.equal(url.origin, base.origin, `Unexpected origin: ${key}`);
    assert.ok(url.pathname.startsWith(base.pathname), `Lost the project prefix: ${key}`);
    const relative = decodeURIComponent(url.pathname.slice(base.pathname.length));
    const fromOldCache = oldCache.has(key);
    const body = fromOldCache ? oldCache.get(key) : await readFile(path.join(root, relative), 'utf8');
    const response = {url, relative, body, fromOldCache};
    responses.set(key, response);
    return response;
  }
  async function loadModule(url) {
    if (modules.has(url.href)) return;
    modules.add(url.href);
    const response = await fetchAsset(url);
    assert.equal(response.fromOldCache, false, `The module still requests an old cached URL: ${response.relative}`);
    // Follow both static/re-export dependencies and the literal lazy Loom import.
    const imports = [];
    function walk(node) {
      if (!node || typeof node !== 'object') return;
      if (['ImportDeclaration','ExportNamedDeclaration','ExportAllDeclaration','ImportExpression'].includes(node.type) && typeof node.source?.value === 'string') imports.push(node.source.value);
      for (const value of Object.values(node)) if (typeof value === 'object') { if (Array.isArray(value)) value.forEach(walk); else walk(value); }
    }
    walk(parseModule(response.body,{ecmaVersion:'latest',sourceType:'module'}));
    for (const specifier of imports.filter(value => value.startsWith('.'))) await loadModule(new URL(specifier, url));
  }
  async function loadStyle(url) {
    if (styles.has(url.href)) return;
    styles.add(url.href);
    const response = await fetchAsset(url);
    assert.equal(response.fromOldCache, false, `The stylesheet still requests an old cached URL: ${response.relative}`);
    for (const match of response.body.matchAll(/@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/g)) {
      if (match[1].startsWith('.')) await loadStyle(new URL(match[1], url));
    }
  }
  const html = await readFile(path.join(root, 'knott/index.html'), 'utf8');
  for (const tag of html.matchAll(/<script\b[^>]*>/gi)) {
    const src = tag[0].match(/\bsrc=['"]([^'"]+)['"]/i)?.[1];
    if (src) await loadModule(new URL(src.replaceAll('&amp;', '&'), page));
  }
  for (const tag of html.matchAll(/<link\b[^>]*>/gi)) {
    if (!/\brel=['"]stylesheet['"]/i.test(tag[0])) continue;
    const href = tag[0].match(/\bhref=['"]([^'"]+)['"]/i)?.[1];
    if (href) await loadStyle(new URL(href.replaceAll('&amp;', '&'), page));
  }
  for (const file of [...changedModules, ...changedStyles]) {
    const matches = [...responses.values()].filter(response => response.relative === file);
    assert.equal(matches.length, 1, `${file}: expected one current asset identity`);
    assert.equal(matches[0].url.searchParams.get('v'), version, `${file}: release version is missing or stale`);
    if (patchedAssets.has(file)) assert.equal(matches[0].url.searchParams.get('patch'), file==='knott/workbench/workbench.js'?'1.5.0':["fabric/app.js", "fabric/weaves/chain-embed.js", "fabric/weaves/chain-session.js", "fabric/weaves/chain-view.js", "fabric/weaves/chain.js", "fabric/weaves/embed.js", "fabric/weaves/page-thread.js", "fabric/weaves/watcher-view.js", "fabric/weaves/watcher.js", "knott/core/chains.js", "knott/core/device-application.js", "knott/core/device-backup.js", "knott/core/device-project.js", "knott/core/device-record-adapter.js", "knott/core/device-sync.js", "knott/core/knott.js", "knott/core/pages.js", "knott/core/watcher-config.js", "knott/index.html", "knott/publish.mjs", "knott/server/storage.mjs", "knott/tests/contextual-vitals.html", "knott/tests/device-browser.html", "knott/tests/device-offline/app.js", "knott/tests/device-offline/index.html", "knott/tests/device-recording.html", "knott/tests/device-server/app.js", "knott/tests/device-server/index.html", "knott/tests/event-vitals.html", "knott/tests/project-fixture.js", "knott/tests/relational-vitals.html", "knott/tests/watcher-vitals-fixture.js", "knott/tests/watcher-vitals.html", "knott/workbench/fabric-pages.js", "knott/workbench/loom-chain-preview.js", "knott/workbench/loom-chains.js", "knott/workbench/loom.js", "knott/workbench/site-appearance.js", "knott/workbench/theme-configuration.js", "knott/workbench/workbench.js"].includes(file)?'1.5.0-alpha.4': ["fabric/app.js", "fabric/weaves/chain-embed.js", "fabric/weaves/chain-session.js", "fabric/weaves/chain-view.js", "fabric/weaves/chain.js", "fabric/weaves/embed.js", "fabric/weaves/input.js", "fabric/weaves/page-thread.js", "fabric/weaves/runtime.js", "knott/core/device-application.js", "knott/core/device-backup.js", "knott/core/device-project.js", "knott/core/device-record-adapter.js", "knott/core/device-sync.js", "knott/core/knott.js", "knott/core/record-adapter.js", "knott/core/record-events.js", "knott/index.html", "knott/server/storage.mjs", "knott/tests/device-offline/app.js", "knott/tests/device-server/app.js", "knott/workbench/loom-chain-preview.js", "knott/workbench/loom-chains.js", "knott/workbench/loom.js", "knott/workbench/site-appearance.js", "knott/workbench/theme-configuration.js", "knott/workbench/workbench.js"].includes(file)?'1.5.0-alpha.3': ['knott/workbench/workbench.js','knott/workbench/loom.js','fabric/weaves/runtime.js','fabric/weaves/input.js','fabric/weaves/input-config.js','knott/core/knott.js','knott/workbench/records.js','knott/workbench/site-appearance.js','knott/core/themes.js'].includes(file)?'1.5.0-alpha.2':file==='knott/workbench/styles/loom.css'?'1.2.2':file==='knott/workbench/styles/workbench.css'?'1.4.0':file==='knott/workbench/site-appearance.js'?'1.4.0':file==='knott/core/knott.js'?'1.2.0':['knott/workbench/styles/workbench.css','knott/workbench/styles/loom.css','knott/workbench/site-appearance.js','knott/workbench/getting-started.js','knott/core/knott.js'].includes(file)?'04.16':file==='knott/workbench/records.js'?'04.18.5':['fabric/weaves/runtime.js','fabric/weaves/input.js'].includes(file)?'1.4.0':file==='fabric/weaves/style.css'?'1.2.0':['knott/core/github.js','fabric/weaves/input.js','fabric/weaves/input-config.js'].includes(file)?'04.14.1':['knott/workbench/site-appearance.js','knott/workbench/loom.js','knott/core/knott.js','fabric/weaves/style.css'].includes(file)?'04.15':'04.9.4', `${file}: maintenance patch is missing`);
    assert.equal(matches[0].fromOldCache, false);
  }
  assert.ok(modules.has(new URL('knott/workbench/update-discovery.js?v=1.5.0',base).href));
  assert.ok(modules.has(new URL('knott/workbench/update-installation.js?v=1.5.0',base).href));
  assert.ok(modules.has(new URL('knott/workbench/experience.js?v=1.5.0-alpha.1',base).href));
  assert.ok(modules.has(new URL('knott/workbench/knot-drafts.js?v=04.18.1',base).href));
  assert.ok(modules.has(new URL('knott/workbench/sequential-edit.js?v=04.18.4',base).href));
  assert.ok(modules.has(new URL('knott/workbench/selection.js?v=04.18',base).href));
  assert.ok(modules.has(new URL('knott/workbench/bulk-edit.js?v=04.18.2',base).href));
  assert.ok(modules.has(new URL('knott/workbench/processing.js?v=1.2.2',base).href));
  assert.ok(styles.has(new URL('knott/workbench/styles/ui.css?v=1.4.0',base).href));
  assert.ok(styles.has(new URL('knott/workbench/themes/default.css?v=04.20.9',base).href));
  assert.ok(styles.has(new URL('knott/workbench/styles/icons.css?v=1.2.1',base).href));
  assert.ok(modules.has(new URL('knott/workbench/fields.js?v=1.5.0-alpha.2',base).href),'Field editor uses its new asset URL.');
  assert.ok(modules.has(new URL('knott/workbench/structured-editor.js?v=04.20.8',base).href));
  assert.ok(modules.has(new URL('knott/workbench/quick-add.js?v=1.5.0-alpha.2',base).href));
  assert.ok(modules.has(new URL('knott/workbench/markdown-editor.js?v=1.5.0-alpha.2',base).href),'Markdown uses its new asset URL.');
  assert.ok(modules.has(new URL('knott/workbench/inline-references.js?v=1.5.0-alpha.2',base).href));
  assert.ok(modules.has(new URL('knott/workbench/configuration.js?v=1.5.0-alpha.2', base).href), 'Configuration uses the current editor.');
  assert.ok(modules.has(new URL('knott/workbench/local-lock.js?v=04.14',base).href));
  assert.ok(modules.has(new URL('knott/core/theme-contract.js?v=1.5.0-alpha.2',base).href));
  assert.ok(modules.has(new URL('knott/workbench/theme-configuration.js?v=1.5.0-alpha.4',base).href));
  for(const file of ['knott/core/relations.js','knott/core/validation.js','knott/core/aggregate.js']){const found=[...modules].filter(url=>new URL(url).pathname===base.pathname+file);assert.deepEqual(found,[new URL(`${file}?v=1.5.0-alpha.2`,base).href]);}
  assert.ok(modules.has(new URL('knott/core/record-events.js?v=1.5.0-alpha.3',base).href));
  const clientURL = new URL(`knott/core/knott.js?v=${version}&patch=1.5.0-alpha.4`, base);
  const clients = [...modules].filter(value => new URL(value).pathname === clientURL.pathname);
  assert.deepEqual(clients, [clientURL.href], 'Workbench keeps one current Knott client module.');
  for (const file of ['knott/workbench/loom.js', 'fabric/weaves/runtime.js', 'knott/core/knott.js']) {
    const response = [...responses.values()].find(item => item.relative === file);
    assert.ok(response, `Module was not reached: ${file}`);
    assert.equal(new URL('../../', response.url).href, base.href, `${file}: query changed the project or draft-storage root`);
  }
  assert.ok(modules.has(new URL(`knott/workbench/loom.js?v=${version}&patch=1.5.0-alpha.4`, base).href), 'The lazy Loom import is included.');
  for(const file of ['knott/core/threads.js','knott/core/filter-controls.js','fabric/weaves/filter.js','knott/workbench/loom-filter.js']){const found=[...modules].filter(url=>new URL(url).pathname===base.pathname+file);assert.deepEqual(found,[new URL(file==='knott/core/threads.js'?`${file}?v=1.1.0`:`${file}?v=${version}&patch=${file==='fabric/weaves/filter.js'?'1.1.0':file.includes("loom-filter")?"04.13":"04.12.1"}`,base).href]);}
}

test('Workbench source bypasses old cached Loom/Input assets under a local project prefix', async () => {
  await verifyFreshGraph(sourceRoot, '/Knott/');
});

test('published Workbench keeps current asset URLs and the shared client under a renamed prefix', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'knott-asset-loading-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  await copyProjectFixture(root);
  await publish({root, baseURL: 'https://knott-cache.test/renamed-fork/'});
  await verifyFreshGraph(path.join(root, 'dist'), '/renamed-fork/');
});
