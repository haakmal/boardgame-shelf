import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createKnott } from '../core/knott.js';
import { parse, stringify } from '../core/yaml.js';
import { assertSchema, assertField } from '../core/validation.js';
import { relocateManifest } from '../core/layout.js';

const fetcher = async url => {
  try { const source = await readFile(url, 'utf8'); return { ok: true, status: 200, text: async () => source }; }
  catch { return { ok: false, status: 404 }; }
};
const make = () => createKnott({ base: new URL('./fixtures/project/', import.meta.url), fetcher, storage: null });

test('page and fabric settings stage YAML and preserve unrelated config', async () => {
  const store = make(), config = await store.config();
  await store.setFabric({ theme: 'editorial' });
  await store.setPublishing({ branch: 'publish', enabled: true });
  await store.setStringPublishing('plays', { enabled: true, path: 'history' });
  const updated = await store.config();
  assert.equal(updated.fabric.theme, 'editorial');
  assert.equal(updated.publishing.branch, 'publish');
  assert.equal(updated.strings.plays.publish.path, 'history');
  assert.deepEqual(updated.project, config.project);
  assert.deepEqual(store.changes().map(file => file.path), ['knott.yaml']);
  await assert.rejects(store.setFabric({ theme: '../escape' }), /folder name/);
  await assert.rejects(store.setPublishing({ branch: '../main' }), /branch/);
  await assert.rejects(store.setPublishing({ siteUrl: 'javascript:bad' }), /HTTP/);
  await assert.rejects(store.setStringPublishing('plays', { enabled: true, path: 'games' }), /Duplicate/);
  await assert.rejects(store.setStringPublishing('plays', { enabled: true, path: 'games/azul' }), /Duplicate/);
});

test('new pages get distinct readable slugs which survive a title change', async () => {
  const store = make();
  const a = await store.add('games', { title: 'A quiet game' });
  const b = await store.add('games', { title: 'A quiet game' });
  assert.equal(a.slug, 'a-quiet-game'); assert.equal(b.slug, 'a-quiet-game-2');
  await store.update('games', a.id, { title: 'Another title' });
  assert.equal((await store.get('games', a.id)).slug, 'a-quiet-game');
  await assert.rejects(store.update('games', b.id, { slug: 'azul' }), /Duplicate/);
  await assert.rejects(store.update('games', b.id, { slug: '../bad' }), /slug/);
  assert.equal((await store.get('games', 'azul')).slug, undefined);
});

test('detail field selections and typed content reject invalid definitions', () => {
  const schema = { fields: [{ name: 'notes', type: 'markdown' }, { name: 'image', type: 'image' }, { name: 'link', type: 'url' }], presentation: { detail: ['notes', 'image'] } };
  assert.doesNotThrow(() => assertSchema(schema));
  assert.throws(() => assertSchema({ ...schema, presentation: { detail: ['unknown'] } }), /detail/);
  assert.throws(() => assertSchema({ ...schema, presentation: { detail: ['notes', 'notes'] } }), /Duplicate/);
  assert.doesNotThrow(() => assertField({ name: 'photo', type: 'image' }, 'fabric/media/azul.jpg'));
  for (const value of ['javascript:alert(1)', 'data:image/svg+xml,<svg>', '../private.txt', '//other.example/x']) assert.throws(() => assertField({ name: 'photo', type: 'image' }, value), /HTTP/);
});

function oldDraftFixture({ manifestDraft = false, diverged = false } = {}) {
  const old = { project: { name: 'My games' }, strings: { games: { label: 'Games', data: 'strings/games.yaml', schema: 'schemas/games.yaml' } } };
  const remote = relocateManifest(old);
  if (diverged) remote.project.name = 'Edited elsewhere';
  const original = stringify([{ id: 'azul', title: 'Azul', notes: '' }]);
  const entries = [{ path: 'strings/games.yaml', base: original, origin: original, source: stringify([{ id: 'azul', title: 'Azul', notes: 'Keep my notes' }]) }];
  if (manifestDraft) {
    const next = structuredClone(old);
    next.strings.books = { label: 'Books', data: 'strings/books.yaml', schema: 'schemas/books.yaml' };
    entries.push({ path: 'knott.yaml', source: stringify(next), base: stringify(old), origin: stringify(old) });
    entries.push({ path: 'strings/books.yaml', source: '[]\n', base: null, origin: null });
    entries.push({ path: 'schemas/books.yaml', source: 'fields: []\n', base: null, origin: null });
  }
  const key = 'knott:drafts:v2:https://test.invalid/project/', raw = JSON.stringify({ version: 2, files: entries });
  const saved = new Map([[key, raw]]);
  const sources = new Map([['knott.yaml', stringify(remote)], ['data/strings/games.yaml', original], ['data/schemas/games.yaml', 'fields:\n  - name: title\n    type: text\n  - name: notes\n    type: textarea\n']]);
  const store = createKnott({ base: 'https://test.invalid/project/', storage: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) }, fetcher: async url => { const value = sources.get(new URL(url).pathname.slice('/project/'.length)); return { ok: value !== undefined, status: value === undefined ? 404 : 200, text: async () => value }; } });
  return { store, saved, key, raw };
}

test('legacy saved drafts migrate at the same project URL with an untouched recovery copy', async () => {
  const { store, saved, key, raw } = oldDraftFixture();
  assert.equal((await store.get('games', 'azul')).notes, 'Keep my notes');
  assert.equal(store.changes()[0].path, 'data/strings/games.yaml');
  assert.equal(saved.get('knott:drafts:before-03B.1:https://test.invalid/project/'), raw);
  assert.equal(parse(store.changes()[0].base)[0].notes, '');
  assert.notEqual(saved.get(key), raw);
});

test('new strings pending in an old manifest survive the folder migration', async () => {
  const { store } = oldDraftFixture({ manifestDraft: true });
  const config = await store.config();
  assert.equal(config.strings.books.data, 'data/strings/books.yaml');
  assert.deepEqual(await store.get('books'), []);
  assert.equal((await store.get('games', 'azul')).notes, 'Keep my notes');
  assert.deepEqual(store.changes().map(file => file.path).sort(), ['data/schemas/books.yaml', 'data/strings/books.yaml', 'data/strings/games.yaml', 'knott.yaml']);
});

test('migration stops on an independently changed manifest without replacing drafts', async () => {
  const { store, saved, key, raw } = oldDraftFixture({ manifestDraft: true, diverged: true });
  await assert.rejects(store.config(), /configuration changed/);
  assert.equal(saved.get(key), raw);
  assert.equal(store.changes()[0].path, 'strings/games.yaml');
  await store.resetDrafts();
  assert.equal((await store.config()).project.name, 'Edited elsewhere');
});
