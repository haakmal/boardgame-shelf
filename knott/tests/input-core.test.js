import test from 'node:test';
import assert from 'node:assert/strict';
import { createKnott } from '../core/knott.js';
import { stringify } from '../core/yaml.js';

function fixture() {
  const sources = new Map(Object.entries({
    'knott.yaml': {
      project: { name: 'Input test' },
      strings: { games: { label: 'Games', schema: 'data/schemas/games.yaml', data: 'data/strings/games.yaml' } }
    },
    'data/schemas/games.yaml': {
      presentation: { primary: 'title' },
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'notes', type: 'textarea' },
        { name: 'available', type: 'boolean' }
      ]
    },
    'data/strings/games.yaml': [{ id: 'azul', title: 'Azul', available: false, extra: { label: 'Keep', count: 0 } }],
    'fabric/weaves/saved.yaml': []
  }).map(([path, value]) => [path, stringify(value)]));
  const saved = new Map();
  const storage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  const fetcher = async url => {
    const source = sources.get(new URL(url).pathname.slice(1));
    return { ok: source !== undefined, status: source === undefined ? 404 : 200, text: async () => source };
  };
  const create = () => createKnott({ base: 'https://input.test/', fetcher, storage });
  return { store: create(), create, saved };
}

const stale = error => {
  assert.equal(error.code, 'STALE_KNOT');
  assert.equal(error.message, 'This knot changed after the form opened. Your input is kept. Reload the entry before saving again.');
  return true;
};

test('a changed expected field rejects the queued update and keeps the latest draft and input', async () => {
  const { store, create, saved } = fixture();
  const input = { title: 'My edited title' }, expected = { title: 'Azul' };
  // Starting both writes together proves the comparison occurs after earlier
  // queued writes, rather than once when update() is called.
  const newer = store.update('games', 'azul', { title: 'Newer title' });
  const pending = store.update('games', 'azul', input, { expected });
  await newer;
  const persisted = [...saved.values()];
  await assert.rejects(pending, stale);
  assert.deepEqual([...saved.values()], persisted);
  assert.equal((await create().get('games', 'azul')).title, 'Newer title');
  assert.deepEqual(input, { title: 'My edited title' });
  assert.deepEqual(expected, { title: 'Azul' });
});

test('an unrelated edit merges with the guarded field and preserves hidden and unknown properties', async () => {
  const { store } = fixture();
  await store.update('games', 'azul', { notes: 'Added elsewhere' });
  const updated = await store.update('games', 'azul', { title: 'Azul: Summer Pavilion' }, { expected: { title: 'Azul' } });
  assert.deepEqual(updated, {
    id: 'azul', title: 'Azul: Summer Pavilion', available: false,
    notes: 'Added elsewhere', extra: { label: 'Keep', count: 0 }
  });
});

test('an own undefined expectation matches an absent field but does not match a later null or value', async () => {
  const { store } = fixture();
  await store.update('games', 'azul', { notes: 'First note' }, { expected: { notes: undefined } });
  await assert.rejects(store.update('games', 'azul', { notes: 'Stale note' }, { expected: { notes: undefined } }), stale);
  await store.update('games', 'azul', { notes: null });
  await assert.rejects(store.update('games', 'azul', { notes: 'Also stale' }, { expected: { notes: undefined } }), stale);
  await store.update('games', 'azul', { notes: 'From null' }, { expected: { notes: null } });
  assert.equal((await store.get('games', 'azul')).notes, 'From null');
});

test('expected values compare nested data and allow valid properties outside the schema', async () => {
  const { store } = fixture();
  await store.update('games', 'azul', { extra: { label: 'Changed', count: 0 } }, {
    expected: { extra: { count: 0, label: 'Keep' }, available: false }
  });
  await assert.rejects(store.update('games', 'azul', { extra: { label: 'Stale', count: 0 } }, {
    expected: { extra: { label: 'Keep', count: 0 } }
  }), stale);
  await store.update('games', 'azul', { custom: 'New property' }, { expected: { custom: undefined } });
  assert.equal((await store.get('games', 'azul')).custom, 'New property');
});

test('malformed options and expectations reject without changing drafts or invoking accessors', async () => {
  const { store } = fixture();
  const badOptions = [null, false, 'expected', [], new Date(), { other: {} }, { [Symbol('expected')]: {} }];
  const badExpected = [null, false, 'Azul', [], new Date(), new Map(), { title: Infinity }, { title: () => {} }, { [Symbol('title')]: 'Azul' }, JSON.parse('{"__proto__": null}')];
  for (const options of badOptions) await assert.rejects(store.update('games', 'azul', { title: 'Changed' }, options));
  for (const expected of badExpected) await assert.rejects(store.update('games', 'azul', { title: 'Changed' }, { expected }));
  let reads = 0;
  const option = Object.defineProperty({}, 'expected', { get() { reads++; return { title: 'Azul' }; } });
  const expected = Object.defineProperty({}, 'title', { enumerable: true, get() { reads++; return 'Azul'; } });
  await assert.rejects(store.update('games', 'azul', { title: 'Changed' }, option), /plain object/);
  await assert.rejects(store.update('games', 'azul', { title: 'Changed' }, { expected }), /ordinary values/);
  assert.equal(reads, 0);
  assert.equal(store.changes().length, 0);
  assert.equal((await store.get('games', 'azul')).title, 'Azul');
});

test('existing update calls, empty guards and missing-record errors retain their behavior', async () => {
  const { store } = fixture();
  await store.update('games', 'azul', { title: 'Updated' });
  await store.update('games', 'azul', { notes: 'Empty options' }, {});
  await store.update('games', 'azul', { notes: 'No expectation' }, { expected: undefined });
  await store.update('games', 'azul', { notes: 'Empty expectation' }, { expected: {} });
  assert.equal((await store.get('games', 'azul')).notes, 'Empty expectation');
  await assert.rejects(store.update('games', 'azul', { id: 'renamed' }, { expected: { id: 'azul' } }), /stable/);
  await store.remove('games', 'azul');
  const changes = store.changes();
  await assert.rejects(store.update('games', 'azul', { title: 'Must not recreate' }, { expected: { title: 'Updated' } }), /Knot not found/);
  assert.deepEqual(store.changes(), changes);
  assert.equal(await store.get('games', 'azul'), null);
});
