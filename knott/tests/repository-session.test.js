import test from 'node:test';
import assert from 'node:assert/strict';
import { createRepositorySession } from '../core/repository-session.js';

const project = 'https://example.test/shelf/';
const connection = { owner: 'example', repo: 'knott', branch: 'main', token: 'test-only-token-a' };
function storage(initial = []) {
  const values = new Map(initial);
  return { values, getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: key => values.delete(key) };
}
function fixture() {
  const tab = storage(), device = storage();
  const make = (options = {}) => createRepositorySession({ project, sessionStorage: tab, localStorage: device, ...options });
  return { tab, device, make };
}
const savedEntry = store => [...store.values.entries()].find(([key]) => key.startsWith('knott:repository-session:'));

test('default connection survives a reload in its tab without storing a persistent token', () => {
  const f = fixture(), session = f.make();
  const result = session.save({ ...connection, token: ` ${connection.token} `, ignored: 'not stored' });
  assert.deepEqual(result, { mode: 'tab', warning: '' });
  assert.deepEqual(f.make().load(), { ...connection, remember: false });
  assert.equal(f.device.values.size, 0);
  assert.equal(f.make({ sessionStorage: storage() }).load(), null);
  assert.equal(savedEntry(f.tab)[1].includes('ignored'), false);
  assert.deepEqual(Object.keys(JSON.parse(savedEntry(f.tab)[1])).sort(), ['branch', 'kind', 'owner', 'project', 'remember', 'repo', 'token', 'version']);
  const copy = session.load(); copy.token = 'changed';
  assert.equal(session.load().token, connection.token);
});

test('remembering a device is explicit and can be changed back to a tab connection', () => {
  const f = fixture();
  assert.deepEqual(f.make().save(connection, { remember: true }), { mode: 'device', warning: '' });
  assert.equal(f.tab.values.size, 0);
  assert.deepEqual(f.make({ sessionStorage: storage() }).load(), { ...connection, remember: true });
  assert.deepEqual(f.make().save(connection), { mode: 'tab', warning: '' });
  assert.equal(f.device.values.size, 0);
  assert.deepEqual(f.make().load(), { ...connection, remember: false });
  assert.equal(f.make({ sessionStorage: storage() }).load(), null);
});

test('project paths are isolated and replacement credentials retain the exact repository and branch', () => {
  const f = fixture(); f.make().save(connection, { remember: true });
  const other = f.make({ project: 'https://example.test/another/' });
  assert.equal(other.load(), null);
  const replacement = { owner: 'second', repo: 'recipes', branch: 'content/draft', token: 'test-only-token-b' };
  f.make().save(replacement);
  assert.deepEqual(f.make().load(), { ...replacement, remember: false });
  assert.equal(f.device.values.size, 0);
  other.save(connection, { remember: true });
  f.make().clear();
  assert.equal(f.make().load(), null);
  assert.deepEqual(f.make({ project: 'https://example.test/another/', sessionStorage: storage() }).load(), { ...connection, remember: true });
});

test('a tab override takes priority and malformed tab state never revives old device credentials', () => {
  const f = fixture(); f.make().save(connection, { remember: true });
  const [key, old] = savedEntry(f.device);
  const newer = { ...connection, branch: 'new-content', token: 'test-only-token-b' };
  f.make().save(newer);
  f.device.setItem(key, old);
  assert.deepEqual(f.make().load(), { ...newer, remember: false });
  for (const invalid of ['', '{', 'null', '[]', JSON.stringify({ version: 99 })]) {
    f.tab.setItem(key, invalid);
    assert.equal(f.make().load(), null);
  }
  const blocked = { getItem() { throw new Error('blocked'); } };
  assert.equal(f.make({ sessionStorage: blocked }).load(), null);
});

test('persisted records validate version, project, exact metadata, branch and token', () => {
  const f = fixture(); f.make().save(connection);
  const [key, raw] = savedEntry(f.tab), valid = JSON.parse(raw);
  const invalid = [
    { ...valid, version: 2 }, { ...valid, project: 'https://example.test/other/' },
    { ...valid, unexpected: true }, { ...valid, remember: 'true' },
    { ...valid, owner: '..' }, { ...valid, repo: 'wrong/repo' },
    { ...valid, branch: 'branch..name' }, { ...valid, branch: 'feature.lock' },
    { ...valid, token: 'two tokens' }, { ...valid, token: ' token ' },
    { ...valid, token: '' }, { ...valid, kind: 'unknown' },
    { ...valid, kind: 'device' }, { ...valid, kind: 'cleared' }
  ];
  for (const value of invalid) {
    f.tab.setItem(key, JSON.stringify(value));
    assert.equal(f.make().load(), null);
  }
  for (const value of [null, {}, { ...connection, branch: '../main' }, { ...connection, token: '' }]) {
    assert.throws(() => f.make().save(value), /^Error: Enter valid repository connection details\.$/);
  }
  assert.throws(() => f.make().save(connection, { remember: 'true' }), /valid repository/);
  assert.throws(() => f.make({ project: 'https://name:secret@example.test/' }), /project URL without credentials/);
});

test('clear forgets credentials in both stores and leaves unrelated preferences and drafts intact', () => {
  const f = fixture();
  f.device.setItem('knott-theme', 'dark'); f.device.setItem('knott:drafts:v2:example', 'draft');
  const session = f.make(); session.save(connection, { remember: true });
  f.tab.setItem(savedEntry(f.device)[0], savedEntry(f.device)[1]);
  assert.deepEqual(session.clear(), { warning: '' });
  assert.equal(session.load(), null); assert.equal(f.make().load(), null);
  assert.equal(f.tab.values.size, 0);
  assert.deepEqual([...f.device.values], [['knott-theme', 'dark'], ['knott:drafts:v2:example', 'draft']]);
});

test('blocked device writes fall back to a tab; unavailable storage stays in page memory', () => {
  const f = fixture();
  const denied = { getItem: () => null, removeItem() {}, setItem() { throw new Error('quota'); } };
  const result = f.make({ localStorage: denied }).save(connection, { remember: true });
  assert.equal(result.mode, 'tab'); assert.match(result.warning, /kept in this tab/);
  assert.deepEqual(f.make().load(), { ...connection, remember: false });
  const memory = createRepositorySession({ project, sessionStorage: null, localStorage: null });
  const unavailable = memory.save(connection);
  assert.equal(unavailable.mode, 'memory'); assert.match(unavailable.warning, /page only/);
  assert.deepEqual(memory.load(), { ...connection, remember: false });
  assert.equal(unavailable.warning.includes(connection.token), false);
  assert.deepEqual(memory.clear(), { warning: '' }); assert.equal(memory.load(), null);
});

test('storage getter exceptions do not crash initialization or persist without consent', () => {
  const previous = Object.getOwnPropertyDescriptors(globalThis);
  try {
    for (const name of ['sessionStorage', 'localStorage']) Object.defineProperty(globalThis, name, { configurable: true, get() { throw new Error('blocked'); } });
    const session = createRepositorySession({ project });
    assert.equal(session.load(), null);
    assert.equal(session.save(connection).mode, 'memory');
    assert.equal(session.clear().warning, '');
  } finally {
    for (const name of ['sessionStorage', 'localStorage']) {
      if (previous[name]) Object.defineProperty(globalThis, name, previous[name]); else delete globalThis[name];
    }
  }
});

test('failed removal is replaced by a secret-free marker where possible', () => {
  const f = fixture(); f.make().save(connection);
  f.tab.removeItem = () => { throw new Error('cannot remove'); };
  assert.deepEqual(f.make().save(connection, { remember: true }), { mode: 'device', warning: '' });
  assert.equal(savedEntry(f.tab)[1].includes(connection.token), false);
  assert.deepEqual(f.make().load(), { ...connection, remember: true });
  assert.deepEqual(f.make().clear(), { warning: '' });
  assert.equal(f.make().load(), null);
  assert.equal(savedEntry(f.tab)[1].includes(connection.token), false);
});

test('unremovable credentials are reported and do not get restored within the cleared session', () => {
  const f = fixture(); f.make().save(connection, { remember: true });
  f.device.removeItem = () => { throw new Error('blocked'); };
  f.device.setItem = () => { throw new Error('blocked'); };
  const session = f.make(); assert.equal(session.load().token, connection.token);
  const result = session.clear();
  assert.match(result.warning, /could not be fully removed/); assert.equal(result.warning.includes(connection.token), false);
  assert.equal(session.load(), null); assert.equal(f.make().load(), null);
  const replacement = { ...connection, token: 'test-only-token-b' };
  const save = session.save(replacement);
  assert.equal(save.mode, 'memory'); assert.match(save.warning, /previous saved connection/);
  assert.deepEqual(session.load(), { ...replacement, remember: false });
  assert.equal(f.make().load(), null);
});
