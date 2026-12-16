import test from 'node:test';
import assert from 'node:assert/strict';
import { createKnott } from '../core/knott.js';
import { parse, stringify } from '../core/yaml.js';
import { assertSchema } from '../core/validation.js';

function fixture() {
  const sources = new Map(Object.entries({
    'knott.yaml': { project: { name: 'Test' }, strings: { things: { label: 'Things', data: 'strings/things.yaml', schema: 'schemas/things.yaml' }, visits: { label: 'Visits', data: 'strings/visits.yaml', schema: 'schemas/visits.yaml' } } },
    'schemas/things.yaml': { presentation: { primary: 'title' }, fields: [{ name: 'title', type: 'text', required: true }, { name: 'quantity', type: 'number', min: 1 }, { name: 'active', type: 'boolean', default: true }, { name: 'tags', type: 'list' }] },
    'schemas/visits.yaml': { fields: [{ name: 'thing', type: 'reference', string: 'things', required: true }, { name: 'date', type: 'date', required: true }] },
    'strings/things.yaml': [{ id: 'one', title: 'One', quantity: 2, extra: 'keep me' }],
    'strings/visits.yaml': [{ id: 'v1', thing: 'one', date: '2026-12-06' }],
    'fabric/weaves/saved.yaml': []
  }).map(([path, data]) => [path, stringify(data)]));
  const saved = new Map(), control = { beforeRead: null };
  const storage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  const fetcher = async url => {
    const path = new URL(url).pathname.slice(1);
    await control.beforeRead?.(path);
    const value = sources.get(path);
    return { ok: value !== undefined, status: value === undefined ? 404 : 200, text: async () => value };
  };
  const make = () => createKnott({ base: 'https://test.invalid/', fetcher, storage });
  return { make, sources, saved, storage, control };
}

test('YAML block syntax, flow lists, multiline text and dates round trip', () => {
  const value = parse('title: "A: title"\ntags: [one, two]\ndate: 2026-12-06\nnotes: |\n  Line one\n  Line two\n');
  assert.equal(value.date, '2026-12-06');
  assert.equal(value.notes, 'Line one\nLine two\n');
  assert.deepEqual(parse(stringify(value)), value);
});
test('YAML invalid and unsupported structures fail explicitly', () => {
  assert.throws(() => parse('x: 1\nx: 2'), /unique/);
  assert.throws(() => parse('x: &a [one]\ny: *a'), /aliases/);
  assert.throws(() => parse('x: !!timestamp 2026-12-06'), /Unresolved|custom/);
  assert.throws(() => parse('__proto__: {polluted: true}'), /reserved/);
  assert.throws(() => parse('x: .inf'), /finite/);
});
test('presentation definitions only use well-formed, existing field keys', () => {
  const schema = { fields: [{ name: 'title', type: 'text' }] };
  for (const presentation of [null, 'title', [], 1]) assert.throws(() => assertSchema({ ...schema, presentation }), /Presentation/);
  for (const primary of [false, 0, '', {}, 'missing']) assert.throws(() => assertSchema({ ...schema, presentation: { primary } }), /primary/);
  for (const secondary of ['title', { title: true }, null, 1]) assert.throws(() => assertSchema({ ...schema, presentation: { secondary } }), /Secondary/);
  for (const secondary of [[null], [3], ['missing']]) assert.throws(() => assertSchema({ ...schema, presentation: { secondary } }), /secondary/);
  assert.throws(() => assertSchema({ ...schema, presentation: { secondary: ['title', 'title'] } }), /Duplicate/);
  assert.doesNotThrow(() => assertSchema({ ...schema, presentation: { primary: 'id', secondary: ['title', 'id'] } }));
  assert.doesNotThrow(() => assertSchema({ ...schema, presentation: {} }));
});
test('invalid presentation source changes do not replace a saved schema', async () => {
  const k = fixture().make(), schema = await k.schema('things');
  const broken = { ...schema, presentation: { primary: 'title', secondary: 'quantity' } };
  await assert.rejects(k.setSchema('things', broken), /Secondary/);
  await assert.rejects(k.stageFile('schemas/things.yaml', stringify(broken)), /Secondary/);
  assert.deepEqual(await k.schema('things'), schema);
  assert.equal(k.status().dirtyCount, 0);
});
test('CRUD keeps identifiers, defaults, unknown fields and reference safety', async () => {
  const k = fixture().make();
  const record = await k.add('things', { title: 'Two', tags: ['a', 'b'] });
  assert.ok(record.id); assert.equal(record.active, true);
  await k.update('things', 'one', { title: 'Updated' });
  assert.equal((await k.get('things', 'one')).extra, 'keep me');
  await assert.rejects(k.update('things', 'one', { id: 'different' }), /stable/);
  await assert.rejects(k.remove('things', 'one'), /referenced/);
  await k.remove('things', record.id);
  assert.equal(await k.get('things', record.id), null);
});
test('consecutive writes do not drop parallel additions', async () => {
  const k = fixture().make();
  await Promise.all([k.add('things', { title: 'Two' }), k.add('things', { title: 'Three' })]);
  assert.equal((await k.get('things')).length, 3);
});
test('another tab changing drafts during an async save rejects without overwriting either newer files or UI input', async () => {
  const originalWindow = globalThis.window;
  try {
    for (const sendStorageEvent of [false, true]) {
      const handlers = [];
      globalThis.window = { addEventListener: (type, handler) => { if (type === 'storage') handlers.push(handler); } };
      const f = fixture(), k = f.make();
      await k.add('visits', { thing: 'one', date: '2026-12-05' });
      await k.get('things');
      const other = f.make();
      let enter, release;
      const entered = new Promise(resolve => { enter = resolve; });
      const gate = new Promise(resolve => { release = resolve; });
      f.control.beforeRead = path => {
        if (path === 'schemas/things.yaml') { enter(); return gate; }
      };
      const input = { title: 'My in-progress edit' };
      const pending = k.update('things', 'one', input);
      await entered;
      f.control.beforeRead = null;
      await other.update('things', 'one', { title: 'Newer draft from another tab' });
      const newestStorage = [...f.saved.values()][0];
      if (sendStorageEvent) for (const handler of handlers) handler({ key: 'knott:drafts:v2:https://test.invalid/', newValue: newestStorage });
      release();
      await assert.rejects(pending, /another tab/);
      assert.equal((await k.get('things', 'one')).title, 'Newer draft from another tab');
      assert.equal((await k.get('visits')).length, 2);
      assert.deepEqual(input, { title: 'My in-progress edit' });
      assert.equal([...f.saved.values()][0], newestStorage);
    }
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});
test('validation failure leaves previous sources and drafts intact', async () => {
  const k = fixture().make();
  await assert.rejects(k.add('things', { title: 'Bad', quantity: 0 }), /at least/);
  await assert.rejects(k.add('things', { title: 'Bad', quantity: '4' }), /number/);
  await assert.rejects(k.add('things', { title: 'Bad', tags: [3] }), /text values/);
  await assert.rejects(k.add('visits', { thing: 'missing', date: '2026-12-06' }), /does not exist/);
  await assert.rejects(k.add('visits', { thing: 'one', date: '2026-02-30' }), /calendar date/);
  assert.equal(k.changes().length, 0);
});
test('persistent drafts reload; export and refresh do not discard them', async () => {
  const f = fixture(), k = f.make();
  await k.update('things', 'one', { title: 'Draft' });
  const next = f.make();
  assert.equal((await next.get('things', 'one')).title, 'Draft');
  await next.refresh('things');
  assert.equal((await next.get('things', 'one')).title, 'Draft');
  assert.ok((await next.files()).some(file => file.path === 'fabric/weaves/saved.yaml'));
  assert.equal(next.changes().length, 1);
  await next.resetDrafts();
  assert.equal((await next.get('things', 'one')).title, 'One');
});
test('structure changes never migrate or delete unknown data', async () => {
  const k = fixture().make(), schema = await k.schema('things');
  schema.fields = schema.fields.filter(field => field.name !== 'quantity');
  await k.setSchema('things', schema);
  assert.equal((await k.get('things', 'one')).quantity, 2);
  schema.fields.push({ name: 'required_new', type: 'text', required: true });
  await assert.rejects(k.setSchema('things', schema), /required/);
  assert.equal((await k.schema('things')).fields.length, 3);
});
test('new strings stage manifest, schema and data and persist together', async () => {
  const f = fixture(), k = f.make();
  await k.createString({ id: 'notes', label: 'Notes', fields: [{ name: 'title', type: 'text', required: true }] });
  assert.deepEqual(k.changes().map(c => c.path).sort(), ['data/schemas/notes.yaml', 'data/strings/notes.yaml', 'knott.yaml']);
  await k.add('notes', { title: 'First' });
  assert.equal((await f.make().get('notes')).length, 1);
  await assert.rejects(k.createString({ id: '../escape', label: 'Bad' }), /lowercase/);
});
test('source imports reject duplicate IDs and referenced deletions', async () => {
  const k = fixture().make();
  await assert.rejects(k.stageFile('strings/things.yaml', stringify([{ id: 'same', title: 'One' }, { id: 'same', title: 'Two' }])), /Duplicate/);
  await assert.rejects(k.stageFile('strings/things.yaml', '[]\n'), /referenced/);
  await assert.rejects(k.stageFile('../outside.yaml', '[]'), /not managed/);
  assert.equal(k.status().dirtyCount, 0);
});
test('only committed versions are acknowledged; later edits remain drafts', async () => {
  const f = fixture(), k = f.make();
  await k.update('things', 'one', { title: 'Commit one' });
  const committed = k.changes();
  await k.update('things', 'one', { title: 'Later edit' });
  await k.acceptChanges(committed);
  assert.equal(k.status().dirtyCount, 1);
  assert.equal(parse(k.changes()[0].base)[0].title, 'Commit one');
  assert.equal((await k.get('things', 'one')).title, 'Later edit');
});
test('committed snapshots bridge deployment delay and yield to refreshed source', async () => {
  const f = fixture(), k = f.make();
  await k.update('things', 'one', { title: 'Committed' });
  const committed = k.changes(); await k.acceptChanges(committed);
  assert.equal(k.status().dirtyCount, 0);
  const next = f.make();
  assert.equal((await next.get('things', 'one')).title, 'Committed');
  f.sources.set('strings/things.yaml', committed[0].source);
  await next.refresh('things');
  const newer = parse(committed[0].source); newer[0].title = 'Updated elsewhere';
  f.sources.set('strings/things.yaml', stringify(newer));
  await next.refresh('things');
  assert.equal((await next.get('things', 'one')).title, 'Updated elsewhere');
});
test('successive acknowledgements survive intermediate deployments and clear history after Pages catches up', async () => {
  const f = fixture(), k = f.make(), path = 'strings/things.yaml';
  await k.update('things', 'one', { title: 'B' }); const b = k.changes(); await k.acceptChanges(b);
  await k.update('things', 'one', { title: 'C' }); const c = k.changes(); await k.acceptChanges(c);
  f.sources.set(path, b[0].source);
  const reopened = f.make();
  assert.equal((await reopened.get('things', 'one')).title, 'C'); assert.equal(reopened.changes().length, 0);
  await reopened.update('things', 'one', { title: 'D' });
  const d = reopened.changes(); assert.equal(d[0].base, c[0].source); await reopened.acceptChanges(d);
  const again = f.make(); f.sources.set(path, c[0].source);
  assert.equal((await again.get('things', 'one')).title, 'D');
  await again.refresh('things'); assert.equal((await again.get('things', 'one')).title, 'D');
  f.sources.set(path, d[0].source); await again.refresh('things');
  const storage = JSON.parse([...f.saved.values()][0]);
  assert.equal(storage.files.some(file => file.path === path), false);
  const external = parse(d[0].source); external[0].title = 'Later external edit';
  f.sources.set(path, stringify(external)); await again.refresh('things');
  assert.equal((await again.get('things', 'one')).title, 'Later external edit');
});
test('newly acknowledged files bridge a Pages 404 until their files are deployed', async () => {
  const f = fixture(), k = f.make();
  await k.createString({ id: 'notes', label: 'Notes', fields: [{ name: 'title', type: 'text' }] });
  await k.add('notes', { title: 'First note' });
  const committed = k.changes(); await k.acceptChanges(committed);
  const reopened = f.make();
  assert.equal((await reopened.get('notes'))[0].title, 'First note'); assert.equal(reopened.changes().length, 0);
  for (const file of committed) f.sources.set(file.path, file.source);
  await reopened.refresh('notes');
  assert.equal((await reopened.get('notes'))[0].title, 'First note');
});
test('unchanged generated record saves preserve source bytes while explicit source edits remain drafts', async () => {
  const f = fixture(), path = 'strings/things.yaml';
  const original = '# Keep this formatting\n- {id: one, title: One, quantity: 2, extra: keep me}\n';
  f.sources.set(path, original); const k = f.make();
  await k.update('things', 'one', { title: 'One', quantity: 2 });
  assert.equal(k.changes().length, 0); assert.equal(await k.readFile(path), original);
  const explicit = '# Intentionally edited source\n' + original;
  await k.stageFile(path, explicit); await k.update('things', 'one', { title: 'One' });
  assert.equal(k.changes().length, 1); assert.equal(k.changes()[0].source, explicit);
});
test('edited resolutions use the inspected Git base; choosing Git clears only that draft and bridges lag', async () => {
  const f = fixture(), k = f.make(), path = 'strings/things.yaml';
  await k.update('things', 'one', { title: 'Local edit' });
  await k.stageFile('fabric/weaves/saved.yaml', '- id: picker\n  type: randomiser\n  source: things\n');
  const expected = k.changes().find(file => file.path === path), unrelated = k.changes().find(file => file.path !== path);
  await assert.rejects(k.reconcileChanges([{ ...unrelated, remoteSource: unrelated.base, resolvedSource: 'wrong: shape\n' }]), /Saved weaves must be a list/);
  assert.deepEqual(k.changes(), [expected, unrelated]);
  const remote = parse(expected.base); remote[0].extra = 'Remote notes';
  const remoteSource = stringify(remote), merged = parse(expected.source); merged[0].extra = 'Remote notes';
  let notifications = 0; const stop = k.subscribe('*', () => { notifications++; });
  const receipt = await k.reconcileChanges([{ ...expected, remoteSource, resolvedSource: stringify(merged) }]);
  assert.deepEqual(receipt, { files: 1, dirtyCount: 2 }); assert.equal(notifications, 1);
  const rebased = k.changes().find(file => file.path === path);
  assert.equal(rebased.base, remoteSource); assert.equal(parse(rebased.source)[0].title, 'Local edit');
  assert.equal(parse(rebased.source)[0].extra, 'Remote notes');
  assert.deepEqual(k.changes().find(file => file.path !== path), unrelated);
  await k.reconcileChanges([{ ...rebased, remoteSource, resolvedSource: remoteSource }]);
  assert.equal(notifications, 2); assert.deepEqual(k.changes(), [unrelated]);
  const reopened = f.make(); assert.equal((await reopened.get('things', 'one')).extra, 'Remote notes');
  f.sources.set(path, remoteSource); await reopened.refresh('things');
  assert.equal((await reopened.get('things', 'one')).title, 'One'); assert.deepEqual(reopened.changes(), [unrelated]);
  stop();
});
test('combined schema and data resolutions validate together and fail atomically when incomplete', async () => {
  const f = fixture(), k = f.make();
  const schema = await k.schema('things'); schema.fields.push({ name: 'code', type: 'text' });
  await k.setSchema('things', schema); await k.update('things', 'one', { title: 'Draft' });
  const before = k.changes(), structure = before.find(file => file.path === 'schemas/things.yaml'), data = before.find(file => file.path === 'strings/things.yaml');
  const required = parse(structure.source); required.fields.find(field => field.name === 'code').required = true;
  const populated = parse(data.source); populated[0].code = 'A1';
  const schemaResolution = { ...structure, remoteSource: structure.base, resolvedSource: stringify(required) };
  const dataResolution = { ...data, remoteSource: data.base, resolvedSource: stringify(populated) };
  await assert.rejects(k.reconcileChanges([schemaResolution]), /code is required/);
  assert.deepEqual(k.changes(), before);
  await k.reconcileChanges([schemaResolution, dataResolution]);
  assert.equal((await k.schema('things')).fields.find(field => field.name === 'code').required, true);
  assert.equal((await k.get('things', 'one')).code, 'A1');
});
test('reference integrity is checked against the whole resolution batch', async () => {
  const k = fixture().make();
  await k.update('things', 'one', { title: 'Draft' }); await k.add('visits', { thing: 'one', date: '2026-12-05' });
  const before = k.changes(), entries = before.map(file => ({ ...file, remoteSource: file.base, resolvedSource: '[]\n' }));
  await assert.rejects(k.reconcileChanges(entries.filter(file => file.path === 'strings/things.yaml')), /referenced knot/);
  assert.deepEqual(k.changes(), before);
  await k.reconcileChanges(entries);
  assert.deepEqual(await k.get('things'), []); assert.deepEqual(await k.get('visits'), []);
});
test('manifest resolutions reject invalid String IDs even when pages are disabled', async () => {
  const k = fixture().make(); await k.setFabric({ theme: 'index' });
  const expected = k.changes().find(file => file.path === 'knott.yaml'), before = k.changes();
  for (const name of ['Games', 'bad name', 'id']) {
    const manifest = parse(expected.source);
    manifest.strings[name] = { ...manifest.strings.things, publish: { enabled: false } };
    await assert.rejects(k.reconcileChanges([{ ...expected, remoteSource: expected.base, resolvedSource: stringify(manifest) }]), /Invalid string definition/);
    assert.deepEqual(k.changes(), before);
  }
});
test('missing remote files can be restored, while malformed, stale and implicit-deletion resolutions cannot replace drafts', async () => {
  const f = fixture(), k = f.make(), path = 'strings/things.yaml';
  await k.update('things', 'one', { title: 'Draft' }); const expected = k.changes()[0];
  const entry = { ...expected, remoteSource: null, resolvedSource: expected.source };
  for (const [entries, pattern] of [
    [[{ ...entry, resolvedSource: null }], /source text/],
    [[{ ...entry, resolvedSource: '- id: [invalid' }], /flow|end|closed|sequence|Unexpected/i],
    [[{ ...entry, resolvedSource: 'not: records\n' }], /list of knots/],
    [[entry, entry], /Repeated/],
    [[{ ...entry, path: '../outside.yaml' }], /relative/]
  ]) { await assert.rejects(k.reconcileChanges(entries), pattern); assert.deepEqual(k.changes(), [expected]); }
  await k.update('things', 'one', { title: 'Later local edit' }); const later = k.changes();
  await assert.rejects(k.reconcileChanges([entry]), error => error.code === 'DRAFT_CONFLICT'); assert.deepEqual(k.changes(), later);
  await k.reconcileChanges([{ ...later[0], remoteSource: null, resolvedSource: later[0].source }]);
  assert.equal(k.changes()[0].base, null);
  f.sources.delete(path); await k.acceptChanges(k.changes());
  assert.equal((await f.make().get('things', 'one')).title, 'Later local edit');
});
test('another tab updating drafts during resolution validation prevents a partial local overwrite', async () => {
  const f = fixture(), k = f.make();
  await k.update('things', 'one', { title: 'Draft' }); const expected = k.changes()[0];
  let enter, release;
  const entered = new Promise(resolve => { enter = resolve; });
  const paused = new Promise(resolve => { release = resolve; });
  f.control.beforeRead = path => { if (path === 'schemas/visits.yaml') { enter(); return paused; } };
  const pending = k.reconcileChanges([{ ...expected, remoteSource: expected.base, resolvedSource: expected.base }]);
  await entered; f.control.beforeRead = null;
  const other = f.make(); await other.update('things', 'one', { title: 'Newer other-tab draft' });
  const newest = [...f.saved.values()][0]; release();
  await assert.rejects(pending, error => error.code === 'DRAFT_CONFLICT');
  assert.equal([...f.saved.values()][0], newest); assert.equal((await k.get('things', 'one')).title, 'Newer other-tab draft');
});
test('storage failures reject saves and keep the previous draft', async () => {
  const f = fixture(), k = f.make();
  await k.update('things', 'one', { title: 'Saved draft' });
  f.storage.setItem = () => { throw new Error('Quota'); };
  await assert.rejects(k.update('things', 'one', { title: 'Unsaved' }), /storage/);
  assert.equal((await k.get('things', 'one')).title, 'Saved draft');
  const expected = k.changes()[0];
  await assert.rejects(k.reconcileChanges([{ ...expected, remoteSource: expected.base, resolvedSource: expected.base }]), /storage/);
  assert.deepEqual(k.changes(), [expected]);
  assert.equal(k.status().storageAvailable, false);
});

test('restricted configuration drafts preserve JavaScript bytes, never execute them, survive reload, reconcile and acknowledge', async () => {
  const f=fixture(), path='fabric/themes/index/settings.js', base='export const settings = { title: "old" };\n';
  f.sources.set(path,base);
  const k=f.make(); assert.deepEqual(await k.configurationFiles(),['knott.yaml',path]);
  const source='// exact source\nexport const settings = { title: "new" };\nthrow new Error("must not execute");\n';
  await k.stageConfiguration(path,source,base);
  assert.equal(await f.make().readFile(path),source);
  assert.deepEqual(k.changes(),[{path,source,base}]);
  await assert.rejects(k.stageConfiguration(path,'export const ='),/Unexpected token/);
  await assert.rejects(k.stageConfiguration(path,base,base),/changed since/);
  await assert.rejects(k.stageConfiguration('fabric/themes/other/settings.js',base),/active theme/);
  await assert.rejects(k.stageConfiguration('knott/core/knott.js',base),/active theme/);
  await assert.rejects(k.stageFile(path,base),/Configuration editor/);
  assert.equal((await k.files()).find(file=>file.path===path).source,source);
  const remote='export const settings = { title: "remote" };\n';
  await k.reconcileChanges([{...k.changes()[0],remoteSource:remote,resolvedSource:source}]);
  assert.equal(k.changes()[0].base,remote);
  await k.acceptChanges(k.changes()); assert.equal(k.changes().length,0);
  assert.equal(await f.make().readFile(path),source);
});
test('raw manifest editor preserves comments but refuses changing data locations or malformed configuration',async()=>{
  const k=fixture().make(), base=await k.readFile('knott.yaml');
  const manifest=await k.config(); manifest.project.name='Renamed';
  const source='# Keep this comment\n'+stringify(manifest);
  await k.stageConfiguration('knott.yaml',source,base); assert.equal(await k.readFile('knott.yaml'),source);
  manifest.strings.things.data='different.yaml';
  await assert.rejects(k.stageConfiguration('knott.yaml',stringify(manifest)),/migration/);
  manifest.strings.things.data='strings/things.yaml'; manifest.fabric={theme:'../escape'};
  await assert.rejects(k.stageConfiguration('knott.yaml',stringify(manifest)),/theme folder/);
  assert.equal(await k.readFile('knott.yaml'),source);
});

test('native relations follow stable reference IDs, preserve entry-only data and reject broken source schemas',async()=>{
  const f=fixture(), k=f.make(), structure=await k.schema('things');
  structure.fields.push({name:'related',type:'relation',string:'visits',reference:'thing',display:'date',perKnot:true});
  await k.setSchema('things',structure);
  assert.deepEqual((await k.relations('things')).get('related').get('one').map(x=>x.label),['2026-12-06']);
  assert.equal((await k.relations('things')).get('related').get('one')[0].href,null);
  const added=await k.add('things',{title:'Two',quantity:1});await k.update('visits','v1',{thing:added.id});
  assert.equal((await k.relations('things')).get('related').get('one'),undefined);
  assert.deepEqual((await k.relations('things')).get('related').get(added.id).map(x=>x.id),['v1']);
  assert.equal((await k.get('things',added.id)).related,undefined);
  await assert.rejects(k.update('things',added.id,{related:['v1']}),/computed/);
  const source=await k.schema('visits');source.fields=source.fields.filter(field=>field.name!=='thing');
  await assert.rejects(k.setSchema('visits',source),/reference field/);
  await assert.rejects(k.removeString('visits'),/referenced/);
  await k.update('things',added.id,{relationVisibility:{related:false}});assert.equal((await k.get('things',added.id)).relationVisibility.related,false);
});

test('guarded whole-file staging refuses newer content inside the existing write queue', async()=>{
  const k=fixture().make(), path='strings/things.yaml', old=await k.readFile(path);
  const proposed=parse(old);proposed[0].title='From stale editor';
  await k.update('things','one',{title:'Newer edit'});
  await assert.rejects(k.stageFile(path,stringify(proposed),{expected:old}),/changed while/);
  assert.equal((await k.get('things','one')).title,'Newer edit');
});
