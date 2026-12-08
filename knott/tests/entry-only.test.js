import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createKnott } from '../core/knott.js';
import { knotHref } from '../core/routes.js';
import { stringify } from '../core/yaml.js';
import { filterKnots, randomPick, counter } from '../../fabric/weaves/runtime.js';

function fixture() {
  const saved = new Map();
  const storage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  const fetcher = async url => {
    try { const source = await readFile(url, 'utf8'); return { ok: true, status: 200, text: async () => source }; }
    catch { return { ok: false, status: 404, text: async () => '' }; }
  };
  return () => createKnott({ base: new URL('./fixtures/project/', import.meta.url), fetcher, storage });
}

test('entry-only knots remain readable, persistent, referenceable and usable by weaves', async () => {
  const make = fixture(), store = make(), count = (await store.get('games')).length;
  const original = await store.get('games', 'azul');
  await store.update('games', 'azul', { entryOnly: true, notes: 'A data point' });
  const games = await store.get('games'), record = await store.get('games', 'azul');
  assert.equal(games.length, count);
  assert.deepEqual(record, { ...original, entryOnly: true, notes: 'A data point' });
  assert.deepEqual(await make().get('games', 'azul'), record);
  const play = await store.add('plays', { game_id: 'azul', date: '2026-12-06', players: 2 });
  assert.equal(play.game_id, 'azul');
  await assert.rejects(store.remove('games', 'azul'), /referenced/);
  assert.equal(counter(games), count);
  const matches = filterKnots(games, [{ field: 'entryOnly', operator: 'eq', value: true }]);
  assert.deepEqual(matches.map(item => item.id), ['azul']);
  assert.equal(randomPick(matches, { random: () => 0 }).id, 'azul');
  assert.equal(knotHref(await store.config(), 'games', record), null);
});

test('entry-only additions need no slug and their dormant slugs do not reserve page names', async () => {
  const store = fixture()();
  const point = await store.add('games', { id: 'data-point', title: 'A point', entryOnly: true });
  assert.equal(Object.hasOwn(point, 'slug'), false);
  await store.add('games', { id: 'dormant-a', title: 'Dormant A', slug: 'a-point', entryOnly: true });
  await store.add('games', { id: 'dormant-b', title: 'Dormant B', slug: 'a-point', entryOnly: true });
  const page = await store.add('games', { title: 'A point' });
  assert.equal(page.slug, 'a-point');
  assert.equal((await store.add('games', { title: 'A point', entryOnly: false })).slug, 'a-point-2');
});

test('toggling entry-only retains the slug and values, and conflicting re-enables stage nothing', async () => {
  const store = fixture()();
  await store.update('games', 'azul', { slug: 'azul-kept', notes: 'Keep these notes' });
  const active = await store.get('games', 'azul');
  await store.update('games', 'azul', { entryOnly: true });
  assert.deepEqual(await store.get('games', 'azul'), { ...active, entryOnly: true });
  await store.add('games', { title: 'Another page', slug: 'azul-kept' });
  const before = structuredClone(store.changes());
  await assert.rejects(store.update('games', 'azul', { entryOnly: false }), /Duplicate.*slug/);
  assert.deepEqual(store.changes(), before);
  const records = await store.get('games'); records.find(item => item.id === 'azul').entryOnly = false;
  await assert.rejects(store.stageFile('data/strings/games.yaml', stringify(records)), /Duplicate.*slug/);
  assert.deepEqual(store.changes(), before);
  const restored = await store.update('games', 'azul', { entryOnly: false, slug: 'azul-restored' });
  assert.equal(restored.notes, 'Keep these notes');
  assert.equal(knotHref(await store.config(), 'games', restored), '/games/azul-restored/');
});

test('inactive unsafe slugs remain data but must be corrected before re-enabling a page', async () => {
  const store = fixture()();
  const record = await store.add('games', { id: 'inactive', title: 'Inactive', entryOnly: true, slug: '../inactive' });
  const before = structuredClone(store.changes());
  await assert.rejects(store.update('games', record.id, { entryOnly: false }), /lowercase slug/);
  assert.deepEqual(store.changes(), before);
  assert.equal((await store.get('games', record.id)).entryOnly, true);
  assert.equal((await store.get('games', record.id)).slug, '../inactive');
});

test('re-enabling a knot without a stored slug uses its stable ID', async () => {
  const store = fixture()();
  await store.add('games', { id: 'plain-point', title: 'A point', entryOnly: true });
  await store.update('games', 'plain-point', { entryOnly: false });
  const record = await store.get('games', 'plain-point');
  assert.equal(Object.hasOwn(record, 'slug'), false);
  assert.equal(knotHref(await store.config(), 'games', record), '/games/plain-point/');
  await store.update('games', 'plain-point', { title: 'A different title' });
  assert.equal(knotHref(await store.config(), 'games', await store.get('games', 'plain-point')), '/games/plain-point/');
});

test('publishing settings skip entry-only endpoints and re-enables check other string routes', async () => {
  const store = fixture()();
  await store.update('games', 'azul', { entryOnly: true });
  await store.setStringPublishing('plays', { enabled: true, path: 'games/azul' });
  assert.equal((await store.config()).strings.plays.publish.path, 'games/azul');
  const before = structuredClone(store.changes());
  await assert.rejects(store.update('games', 'azul', { entryOnly: false }), /Duplicate.*games\/azul/);
  const records = await store.get('games'); records.find(item => item.id === 'azul').entryOnly = false;
  await assert.rejects(store.stageFile('data/strings/games.yaml', stringify(records)), /Duplicate.*games\/azul/);
  assert.deepEqual(store.changes(), before);
  await store.setStringPublishing('plays', { path: 'history' });
  await store.update('games', 'azul', { entryOnly: false });
  assert.equal(knotHref(await store.config(), 'games', await store.get('games', 'azul')), '/games/azul/');
});

test('invalid entry-only metadata rejects add, update and source saves without partial drafts', async () => {
  const store = fixture()();
  await store.update('games', 'azul', { notes: 'Existing draft' });
  const before = structuredClone(store.changes());
  for (const entryOnly of ['true', 'false', 0, 1, null, [], {}]) {
    await assert.rejects(store.add('games', { title: 'Invalid metadata', entryOnly }), /entryOnly must be true or false/);
    await assert.rejects(store.update('games', 'azul', { entryOnly }), /entryOnly must be true or false/);
    const records = await store.get('plays'); records[0].entryOnly = entryOnly;
    await assert.rejects(store.stageFile('data/strings/plays.yaml', stringify(records)), /entryOnly must be true or false/);
    assert.deepEqual(store.changes(), before);
  }
  await assert.rejects(store.add('games', { entryOnly: true }), /Title is required/);
  await assert.rejects(store.add('plays', { game_id: 'missing', date: '2026-12-06', entryOnly: true }), /does not exist/);
  assert.deepEqual(store.changes(), before);
});
