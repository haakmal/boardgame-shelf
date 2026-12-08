import test from 'node:test';
import assert from 'node:assert/strict';
import { createKnott } from '../core/knott.js';
import { parse, stringify } from '../core/yaml.js';

function fixture() {
  const manifest = {
    project: { name: 'Test shelf', custom: { keep: true } },
    fabric: { theme: 'index', string: 'games', custom: 'keep' },
    publishing: { enabled: true, branch: 'main', workflow: 'knott-publish.yml' },
    extra: ['retained'],
    strings: {
      games: { label: 'Games', data: 'data/strings/games.yaml', schema: 'data/schemas/games.yaml', publish: { enabled: true, path: 'games' } },
      notes: { label: 'Notes', data: 'data/strings/notes.yaml', schema: 'data/schemas/notes.yaml', custom: 0 }
    }
  };
  const sources = new Map(Object.entries({
    'knott.yaml': manifest,
    'data/schemas/games.yaml': { presentation: { primary: 'title' }, fields: [{ name: 'title', type: 'text' }, { name: 'notes', type: 'textarea' }] },
    'data/schemas/notes.yaml': { presentation: { primary: 'title' }, fields: [{ name: 'title', type: 'text' }] },
    'data/strings/games.yaml': [{ id: 'azul', title: 'Azul', notes: 'Keep this note', unknown: { keep: [0, false] } }],
    'data/strings/notes.yaml': [],
    'fabric/weaves/saved.yaml': []
  }).map(([path, value]) => [path, stringify(value)]));
  sources.set('data/strings/games.yaml', `# Preserve these original bytes\n${sources.get('data/strings/games.yaml')}`);
  const saved = new Map(), control = { beforeRead: null };
  const storage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  const fetcher = async url => {
    const path = new URL(url).pathname.slice(1);
    await control.beforeRead?.(path);
    const value = sources.get(path);
    return { ok: value !== undefined, status: value === undefined ? 404 : 200, text: async () => value };
  };
  const put = (path, value) => sources.set(path, typeof value === 'string' ? value : stringify(value));
  const make = () => createKnott({ base: 'https://strings.test/', fetcher, storage });
  return { manifest, sources, saved, storage, control, put, make };
}

test('removing a string changes only its registration and preserves files and unknown settings', async () => {
  const f = fixture(), k = f.make(), originalSources = new Map(f.sources);
  const changes = [];
  k.subscribe('games', event => changes.push(event));
  const result = await k.removeString('games');
  assert.deepEqual(result, { id: 'games', label: 'Games', files: ['data/strings/games.yaml', 'data/schemas/games.yaml'], homepage: 'notes' });
  const expected = structuredClone(f.manifest); delete expected.strings.games; expected.fabric.string = 'notes';
  assert.deepEqual(await k.config(), expected);
  assert.deepEqual(k.changes().map(file => file.path), ['knott.yaml']);
  assert.deepEqual(f.sources, originalSources);
  assert.equal(await k.readFile('data/strings/games.yaml'), originalSources.get('data/strings/games.yaml'));
  assert.equal(await k.readFile('data/schemas/games.yaml'), originalSources.get('data/schemas/games.yaml'));
  await assert.rejects(k.get('games'), /Unknown string/);
  assert.equal(changes.length, 1);
});

test('pending data and schema edits survive removal, reloading and export', async () => {
  const f = fixture(), k = f.make();
  await k.update('games', 'azul', { notes: 'A locally edited note' });
  const schema = await k.schema('games'); schema.fields[1].description = 'A custom help hint';
  await k.setSchema('games', schema);
  const before = k.changes();
  await k.removeString('games');
  for (const file of before) assert.deepEqual(k.changes().find(current => current.path === file.path), file);
  const reloaded = f.make();
  assert.equal(Object.hasOwn((await reloaded.config()).strings, 'games'), false);
  const exported = await reloaded.files();
  for (const file of before) assert.equal(exported.find(current => current.path === file.path)?.source, file.source);
  assert.deepEqual(parse(await reloaded.readFile('data/strings/games.yaml'))[0].unknown, { keep: [0, false] });
  await reloaded.resetDrafts();
  assert.equal((await reloaded.get('games', 'azul')).notes, 'Keep this note');
});

test('a new draft string can be removed without losing its files or silently reusing its key', async () => {
  const f = fixture(), k = f.make();
  await k.createString({ id: 'snippets', label: 'Snippets', fields: [{ name: 'body', type: 'textarea' }] });
  await k.add('snippets', { id: 'one', body: 'Keep my draft code', unknown: 'keep' });
  const before = k.changes().filter(file => file.path !== 'knott.yaml');
  await k.removeString('snippets');
  assert.equal(Object.hasOwn((await k.config()).strings, 'snippets'), false);
  assert.equal((await k.config()).fabric.string, 'games');
  assert.deepEqual(k.changes().filter(file => file.path !== 'knott.yaml'), before);
  const reloaded = f.make();
  const exported = await reloaded.files();
  assert.equal(parse(exported.find(file => file.path === 'data/strings/snippets.yaml').source)[0].body, 'Keep my draft code');
  const unchanged = reloaded.changes();
  await assert.rejects(reloaded.createString({ id: 'snippets', label: 'Replacement' }), /retained drafts/);
  assert.deepEqual(reloaded.changes(), unchanged);
});

test('declared incoming references block removal even when the referring string has no records', async () => {
  const f = fixture();
  f.put('data/schemas/notes.yaml', { fields: [{ name: 'game', label: 'Related game', type: 'reference', string: 'games' }] });
  const k = f.make();
  await assert.rejects(k.removeString('games'), /referenced by Notes \(Related game\)/);
  assert.deepEqual(k.changes(), []);
  assert.deepEqual(await k.config(), f.manifest);
  assert.equal(f.saved.size, 0);
});

test('saved local schema references are checked, while self references do not block removal', async () => {
  const f = fixture(), k = f.make();
  await k.setSchema('notes', { fields: [{ name: 'game', type: 'reference', string: 'games' }] });
  const before = k.changes();
  await assert.rejects(k.removeString('games'), /reference field first/);
  assert.deepEqual(k.changes(), before);
  await k.setSchema('notes', { fields: [] });
  const schema = await k.schema('games'); schema.fields.push({ name: 'related', type: 'reference', string: 'games' });
  await k.setSchema('games', schema);
  await k.removeString('games');
  assert.equal(Object.hasOwn((await k.config()).strings, 'games'), false);
});

test('saved weaves block removal from the default or configured file, including local drafts', async () => {
  for (const configured of [false, true]) {
    const f = fixture(), weavePath = configured ? 'fabric/custom-weaves.yaml' : 'fabric/weaves/saved.yaml';
    if (configured) { f.manifest.weaves = weavePath; f.put('knott.yaml', f.manifest); f.put(weavePath, []); }
    const k = f.make();
    await k.stageFile(weavePath, stringify([{ id: 'picker', name: 'Game picker', source: 'games', type: 'randomiser' }]));
    const before = k.changes();
    await assert.rejects(k.removeString('games'), /saved weave Game picker/);
    assert.deepEqual(k.changes(), before);
    assert.equal(Object.hasOwn((await k.config()).strings, 'games'), true);
  }
});

test('malformed saved weave data stops removal without staging a partial change', async () => {
  for (const source of ['not: a list\n', '[unterminated']) {
    const f = fixture(); f.put('fabric/weaves/saved.yaml', source);
    const k = f.make();
    await assert.rejects(k.removeString('games'), /Fix .*before removing this string/);
    assert.deepEqual(k.changes(), []);
    assert.equal(Object.hasOwn((await k.config()).strings, 'games'), true);
  }
});

test('only the configured weave collection is active; a missing optional file is allowed', async () => {
  const f = fixture();
  f.manifest.weaves = 'fabric/other-weaves.yaml'; f.put('knott.yaml', f.manifest);
  f.put('fabric/weaves/saved.yaml', [{ id: 'unused-picker', source: 'games' }]);
  const k = f.make();
  await k.removeString('games');
  assert.equal(Object.hasOwn((await k.config()).strings, 'games'), false);
});

test('removing the final string clears the home selection and preserves the rest of the manifest', async () => {
  const f = fixture(), k = f.make();
  await k.removeString('notes');
  assert.equal((await k.config()).fabric.string, 'games');
  const result = await k.removeString('games'), config = await k.config();
  assert.equal(result.homepage, null);
  assert.deepEqual(config.strings, {});
  assert.deepEqual(config.fabric, { theme: 'index', custom: 'keep' });
  assert.deepEqual(config.project, f.manifest.project);
  assert.deepEqual(config.extra, f.manifest.extra);
  await assert.rejects(k.removeString('missing'), /Unknown string/);
  assert.deepEqual(await f.make().config(), config);
});

test('a storage failure keeps the registration and existing data drafts intact', async () => {
  const f = fixture(), k = f.make();
  await k.update('games', 'azul', { notes: 'Draft note' });
  const before = k.changes();
  f.storage.setItem = () => { throw new Error('Quota'); };
  await assert.rejects(k.removeString('games'), /storage/);
  assert.deepEqual(k.changes(), before);
  assert.equal(Object.hasOwn((await k.config()).strings, 'games'), true);
  assert.equal((await k.get('games', 'azul')).notes, 'Draft note');
});

test('another tab changing drafts during dependency checks prevents a stale removal', async () => {
  const f = fixture(), first = f.make(), other = f.make();
  let entered, release;
  const waiting = new Promise(resolve => { entered = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  f.control.beforeRead = file => { if (file === 'data/schemas/notes.yaml') { entered(); return gate; } };
  const pending = first.removeString('games');
  await waiting; f.control.beforeRead = null;
  await other.update('games', 'azul', { notes: 'Other tab saved this note' });
  release();
  await assert.rejects(pending, /another tab/);
  assert.equal(Object.hasOwn((await first.config()).strings, 'games'), true);
  assert.equal((await first.get('games', 'azul')).notes, 'Other tab saved this note');
  assert.deepEqual(first.changes(), other.changes());
});
