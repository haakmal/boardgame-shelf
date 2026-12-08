import test from 'node:test';
import assert from 'node:assert/strict';
import {createKnott} from '../core/knott.js';
import {parse, stringify} from '../core/yaml.js';
import {DEFAULT_THEMES, assertThemeList, themeIds, checkTheme} from '../core/themes.js';

function fixture() {
  const manifest = {
    project: {name: 'My collection', keep: true},
    fabric: {theme: 'index', string: 'games', custom: {layout: 'retained'}},
    publishing: {enabled: true, branch: 'release', workflow: 'publish.yml'},
    strings: {games: {data: 'data/strings/games.yaml', schema: 'data/schemas/games.yaml'}}
  };
  const files = new Map([
    ['knott.yaml', stringify(manifest)],
    ['fabric/themes/shelf/index.html', '<main><!--knott:content--><!--/knott:content--></main>'],
    ['fabric/themes/shelf/knot.html', '<main>{{content}}</main>'],
    ['fabric/themes/shelf/style.css', '']
  ]);
  const values = new Map(), requests = [], failures = new Map();
  let writes = 0;
  const storage = {getItem: key => values.get(key) ?? null, setItem: (key, value) => {writes++; values.set(key, value);}};
  const store = createKnott({base: 'https://themes.test/Knott/', storage, fetcher: async (url, options) => {
    const path = new URL(url).pathname.slice('/Knott/'.length); requests.push({path, options});
    if (failures.has(path)) throw failures.get(path);
    const source = files.get(path);
    return {ok: source !== undefined, status: source === undefined ? 404 : 200, text: async () => source};
  }});
  return {store, manifest, files, requests, failures, writes: () => writes};
}

test('theme choices fall back to the starter list and preserve custom or explicitly empty registries', () => {
  assert.ok(Object.isFrozen(DEFAULT_THEMES));
  assert.deepEqual(themeIds(), ['index', 'editorial', 'table']);
  assert.deepEqual(themeIds({theme: 'shelf'}), ['index', 'editorial', 'table', 'shelf']);
  const fabric = {theme: 'shelf', themes: ['table', 'index']};
  const ids = themeIds(fabric);
  assert.deepEqual(ids, ['table', 'index', 'shelf']);
  ids.push('changed');
  assert.deepEqual(fabric.themes, ['table', 'index']);
  assert.deepEqual(themeIds({theme: 'shelf', themes: []}), ['shelf']);
  assert.deepEqual(themeIds({themes: []}), ['index']);
  assert.deepEqual(themeIds({theme: 'table', themes: ['table']}), ['table']);
  assert.deepEqual(DEFAULT_THEMES, ['index', 'editorial', 'table']);
});

test('theme registries reject ambiguous or unsafe folder IDs without modifying their input', () => {
  const valid = ['theme-2', 'quiet_shelf'];
  assert.equal(assertThemeList(valid), valid);
  for (const value of [null, 'index', {}, 1]) assert.throws(() => assertThemeList(value), /list/);
  for (const id of ['', '../escape', '/root', 'a/b', 'a\\b', 'a%2fb', 'theme?x=1', 'theme#part', 'https:other', 'Uppercase', 'id', 'prototype', 'constructor', null, 1]) {
    assert.throws(() => assertThemeList([id]), /folder name/);
    assert.throws(() => themeIds({theme: id}), /folder name/);
  }
  const duplicate = ['index', 'index'];
  assert.throws(() => assertThemeList(duplicate), /Duplicate website theme: index/);
  assert.deepEqual(duplicate, ['index', 'index']);
  assert.throws(() => themeIds({themes: 'index'}), /list/);
  assert.throws(() => themeIds(null), /object/);
});

test('checking a theme reads all required files freshly without saving or requiring nonempty CSS', async () => {
  const f = fixture(), options = [];
  const reader = {readFile(path, settings) {options.push({path, settings}); return f.store.readFile(path, settings);}};
  assert.equal(await checkTheme(reader, 'shelf'), 'shelf');
  assert.deepEqual(options.map(item => item.path), ['index.html', 'knot.html', 'style.css'].map(file => `fabric/themes/shelf/${file}`));
  assert.ok(options.every(item => item.settings.fresh === true && item.settings.optional === true));
  assert.equal(f.writes(), 0); assert.deepEqual(f.store.changes(), []);
  f.files.delete('fabric/themes/shelf/knot.html');
  await assert.rejects(checkTheme(reader, 'shelf'), /fabric\/themes\/shelf\/knot\.html: file is missing/);
  assert.equal(f.requests.filter(item => item.path === 'fabric/themes/shelf/knot.html').length, 2, 'A successful old read must not hide a removed file.');
  assert.equal(f.writes(), 0);
  f.files.set('fabric/themes/shelf/knot.html', '<main>{{content}}</main>');
  assert.equal(await checkTheme(reader, 'shelf'), 'shelf', 'An installed file recovers from a cached missing-file response.');
});

test('theme-check failures retain drafts and identify both missing files and unreadable paths', async () => {
  const f = fixture();
  await f.store.setFabric({theme: 'table'});
  const before = f.store.changes(), count = f.writes();
  f.files.delete('fabric/themes/shelf/index.html');
  f.failures.set('fabric/themes/shelf/knot.html', new Error('Network unavailable'));
  await assert.rejects(checkTheme(f.store, 'shelf'), error => {
    assert.match(error.message, /Theme “shelf” is unavailable/);
    assert.match(error.message, /fabric\/themes\/shelf\/index\.html: file is missing/);
    assert.match(error.message, /fabric\/themes\/shelf\/knot\.html: Network unavailable/);
    return true;
  });
  assert.deepEqual(f.store.changes(), before); assert.equal(f.writes(), count);
  const reads = f.requests.length;
  await assert.rejects(checkTheme(f.store, '../outside'), /folder name/);
  assert.equal(f.requests.length, reads, 'An invalid theme ID must not generate a request.');
});

test('selected theme and registry save atomically while retaining homepage and unrelated configuration', async () => {
  const f = fixture(), events = [];
  f.store.subscribe('*', event => events.push(event));
  const patch = {theme: 'shelf', themes: ['index', 'shelf']};
  const result = await f.store.setFabric(patch);
  assert.equal(f.writes(), 1); assert.equal(events.length, 1);
  assert.deepEqual(f.store.changes().map(item => item.path), ['knott.yaml']);
  const staged = parse(f.store.changes()[0].source);
  assert.deepEqual(staged.fabric, {...f.manifest.fabric, ...patch});
  for (const key of ['project', 'publishing', 'strings']) assert.deepEqual(staged[key], f.manifest[key]);
  assert.equal(parse(f.store.changes()[0].base).fabric.theme, 'index');
  patch.themes.push('changed'); result.themes.push('also-changed');
  assert.deepEqual((await f.store.config()).fabric.themes, ['index', 'shelf']);
  assert.ok(f.requests.every(item => item.path === 'knott.yaml'), 'Selecting in the data API does not require deployed theme files.');
});

test('invalid theme updates leave the complete existing draft unchanged', async () => {
  const f = fixture();
  await f.store.setFabric({theme: 'shelf', themes: ['index', 'shelf']});
  const before = f.store.changes(), count = f.writes();
  for (const patch of [
    {theme: '../outside', themes: ['table']},
    {theme: 'table', themes: ['table', 'table']},
    {theme: 'table', themes: ['bad/path']},
    {theme: 'table', themes: 'table'},
    {theme: 'table', themes: ['table'], string: 'missing'},
    {theme: 'table', unknown: true}
  ]) await assert.rejects(f.store.setFabric(patch));
  assert.deepEqual(f.store.changes(), before); assert.equal(f.writes(), count);
  assert.equal((await f.store.config()).fabric.theme, 'shelf');
});

test('legacy theme-only and homepage updates preserve registry settings, including an empty list', async () => {
  const f = fixture();
  await f.store.setFabric({themes: []});
  await f.store.setFabric({theme: 'shelf'});
  await f.store.setFabric({string: 'games'});
  const fabric = (await f.store.config()).fabric;
  assert.deepEqual(fabric, {...f.manifest.fabric, theme: 'shelf', themes: []});
  assert.deepEqual(themeIds(fabric), ['shelf']);
  const legacy = fixture();
  await legacy.store.setFabric({theme: 'editorial'});
  assert.equal(Object.hasOwn((await legacy.store.config()).fabric, 'themes'), false);
});
