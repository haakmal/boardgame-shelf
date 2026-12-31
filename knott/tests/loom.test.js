// Controller/data regressions; this small DOM harness does not test browser layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createKnott } from '../core/knott.js';
import { parse, stringify } from '../core/yaml.js';
import { mountLoom } from '../workbench/loom.js';

// Native NodeList is iterable and has forEach, but deliberately no Array find/at.
class NodeList {
  constructor(nodes) { this.length = nodes.length; nodes.forEach((node, index) => { this[index] = node; }); }
  *[Symbol.iterator]() { for (let index = 0; index < this.length; index++) yield this[index]; }
  forEach(callback) { for (let index = 0; index < this.length; index++) callback(this[index], index, this); }
  item(index) { return this[index] ?? null; }
}
class Element {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.dataset = {}; this.attributes = {}; this.events = {};
    this.style = { values: {}, setProperty(key,value){this.values[key]=value;} }; this.value = ''; this.checked = false; this.hidden = false; this.disabled = false; this.className = ''; this._text = ''; this.ownerDocument = globalThis.document;
  }
  get textContent() { return this._text + this.children.map(node => node.textContent).join(''); }
  set textContent(value) { this._text = String(value ?? ''); this.children = []; }
  append(...nodes) { for (const node of nodes) if (node instanceof Element) { node.parent = this; this.children.push(node); } }
  prepend(node) { node.parent = this; this.children.unshift(node); }
  replaceChildren(...nodes) { this.children = []; this._text = ''; this.append(...nodes); }
  setAttribute(key, value) { this.attributes[key] = String(value); }
  removeAttribute(key) { delete this.attributes[key]; }
  getAttribute(key) { return this.attributes[key] ?? null; }
  addEventListener(key, listener) { (this.events[key] ??= []).push(listener); }
  removeEventListener(key, listener) { this.events[key] = (this.events[key] || []).filter(item => item !== listener); }
  async fire(key, init={}) { if (this.disabled) return; for (const listener of this.events[key] || []) await listener({ target: this, preventDefault() {}, ...init }); }
  querySelectorAll(query) {
    const selectors = query.split(',').map(value => value.trim());
    const matches = node => selectors.some(selector => selector[0] === '.' ? node.className.split(' ').includes(selector.slice(1)) : selector[0] === '#' ? node.id === selector.slice(1) : node.tagName === selector.toUpperCase());
    return new NodeList(this.children.flatMap(node => [...(matches(node) ? [node] : []), ...node.querySelectorAll(query)]));
  }
  querySelector(query) { return this.querySelectorAll(query)[0] || null; }
  remove() { if(this.parent){this.parent.children=this.parent.children.filter(n=>n!==this);this.parent=null;} }
  showModal() { this.open=true; }
  close() { this.open=false; }
  focus() { globalThis.document.activeElement = this; }
  select() { this.selectionMade = true; }
}
globalThis.document = { createElement: tag => new Element(tag), createElementNS: (_ns,tag) => new Element(tag), activeElement: null };
let confirmation = true;
globalThis.confirm = () => confirmation;
const copied = [];
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async text => { copied.push(text); } } } });
const initial = [
  { id: 'game-picker', name: 'Game picker', type: 'randomiser', source: 'games', filters: [{ field: 'available', operator: 'eq', value: true }], buttonLabel: 'Pick a game' },
  { id: 'game-count', name: 'Game count', type: 'counter', source: 'games', filters: [], display: 'title' }
];
const fixtures = new Map(await Promise.all(['knott.yaml', 'data/strings/games.yaml', 'data/strings/plays.yaml', 'data/schemas/games.yaml', 'data/schemas/plays.yaml'].map(async path => [path, await readFile(new URL(`./fixtures/project/${path}`, import.meta.url), 'utf8')])));
async function settle() { for (let count = 0; count < 8; count++) await new Promise(resolve => setImmediate(resolve)); }
const hidden = node => !node || node.hidden || !!(node.parent && hidden(node.parent));
const knotCheckboxes = view => [...view.host.querySelectorAll('input')].filter(node => node.name === 'selected-knot');
const knotCheckbox = (view, id) => knotCheckboxes(view).find(node => node.value === id);
async function chooseKnot(view, id, checked = true) {
  const node = knotCheckbox(view, id); assert.ok(node, `Missing knot choice ${id}`);
  node.checked = checked; await node.fire('change'); await settle();
  return node;
}
async function setup({ items = initial, path = 'data/weaves.yaml', raw, relation = false, getAuthoringLevel } = {}) {
  confirmation = true;
  const files = new Map(fixtures), manifest = parse(files.get('knott.yaml'));
  if(relation){const schema=parse(files.get('data/schemas/games.yaml'));schema.fields.push({name:'play_records',label:'Play records',type:'relation',string:'plays',reference:'game_id'});files.set('data/schemas/games.yaml',stringify(schema));}
  manifest.weaves = path; files.set('knott.yaml', stringify(manifest)); files.set(path, raw ?? stringify(items));
  const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const knott = createKnott({ base: new URL('https://loom.test/'), storage, fetcher: async url => { const source = files.get(new URL(url).pathname.slice(1)); return { ok: source !== undefined, status: source === undefined ? 404 : 200, text: async () => source ?? '' }; } });
  const host = new Element('main'), notices = [];
  const controller = await mountLoom({ host, knott, getAuthoringLevel, notify: (message, kind) => notices.push({ message, kind }) });
  const byId = id => host.querySelector(`#${id}`);
  const input = name => [...host.querySelectorAll('input,select,textarea')].find(node => node.name === name);
  const edit = async (name, value, event = 'input') => { const node = input(name); assert.ok(node, `Missing control ${name}`); node.value = String(value); await node.fire(event); await settle(); };
  const click = async label => { const node = [...host.querySelectorAll('button')].find(item => item.textContent === label); assert.ok(node, `Missing button ${label}`); await node.fire('click'); await settle(); };
  return { host, knott, files, controller, notices, byId, input, edit, click, saved: async () => parse(await knott.readFile(path)) };
}

await test('Loom is a compact labelled editor and uses the runtime component for a read-only preview', async () => {
  const view = await setup();
  assert.equal(view.byId('loom-weave').value, 'game-picker');
  assert.equal(view.byId('loom-save').disabled, true);
  assert.equal(view.controller.isDirty(), false);
  assert.equal(view.input('type').value, 'randomiser');
  assert.deepEqual(view.input('type').children.map(node => [node.value, node.textContent]), [['randomiser', 'Randomiser'], ['filter', 'Filtered list'], ['counter', 'Counter'], ['aggregate', 'Aggregate'], ['form', 'Input'], ['filter-controls', 'Filter'], ['reference-matcher', 'Reference matcher']]);
  assert.ok([...view.host.querySelectorAll('label')].some(node => node.textContent === 'Type' && node.htmlFor === view.input('type').id));
  assert.ok(view.host.querySelector('.knott-weave-action'));
  assert.equal(view.byId('loom-code-toggle').textContent, 'View code');
  assert.equal(view.byId('loom-code-toggle').querySelector('span').dataset.icon, 'code');
  assert.ok([...view.host.querySelectorAll('label,h2,h3')].every(node => !node.querySelector('.icon') || node.className.includes('loom-selector')));
  assert.ok([...view.host.querySelectorAll('span')].some(node => node.dataset.icon === 'shuffle'));
  assert.ok([...view.host.querySelectorAll('summary')].every(node => node.getAttribute('aria-label')?.startsWith('Help:')));
  assert.equal(view.byId('loom-code').hidden, true);
  const before = view.knott.changes();
  await view.click('Pick a game');
  assert.deepEqual(view.knott.changes(), before);
  const result = view.host.querySelector('.knott-weave-selection').textContent;
  assert.notEqual(result, 'Ready to pick.');
  await view.controller.refresh();
  assert.equal(view.host.querySelector('.knott-weave-selection').textContent, result);
  view.controller.destroy();
});

await test('saving uses the configured YAML path and retains other weave types and unknown properties', async () => {
  const items = structuredClone(initial); items[1].custom = { note: 'Keep me' };
  const view = await setup({ items, path: 'data/widgets.yaml' });
  await view.edit('name', 'Available games');
  assert.equal(view.controller.isDirty(), true); assert.equal(view.byId('loom-copy').disabled, true);
  await view.click('Save');
  const saved = await view.saved();
  assert.equal(saved[0].id, 'game-picker'); assert.equal(saved[0].name, 'Available games');
  assert.deepEqual(saved[1], items[1]);
  assert.deepEqual(view.knott.changes().map(item => item.path), ['data/widgets.yaml']);
  assert.equal(view.controller.isDirty(), false); assert.equal(view.byId('loom-copy').disabled, false);
  assert.equal(view.notices.at(-1).kind, 'success');
  view.controller.destroy();
});

await test('all weave types can be created, saved and reopened with stable embed IDs', async () => {
  const view = await setup();
  await view.click('New weave');
  assert.equal(view.input('type').value, 'randomiser');
  assert.equal(view.input('name').value, '');
  assert.equal(view.byId('loom-copy').disabled, true);
  await view.edit('name', 'Game picker');
  await view.click('Save');
  const created = (await view.saved()).at(-1);
  assert.equal(created.type, 'randomiser'); assert.equal(created.id, 'game-picker-2');
  assert.equal(created.display, undefined);
  await view.edit('name', 'Tonight'); await view.click('Save');
  assert.equal((await view.saved()).at(-1).id, 'game-picker-2');
  await view.click('Copy embed');
  assert.match(copied.at(-1), /data-knott-weave="game-picker-2"/);
  assert.match(copied.at(-1), /src="\.\/fabric\/weaves\/embed\.js"/);
  assert.ok(!copied.at(-1).includes('data-knott-config'));
  assert.ok(!copied.at(-1).includes('Tonight'));
  await view.click('View code');
  await view.edit('embedPath', '../../');
  await view.click('Copy embed');
  assert.match(copied.at(-1), /src="\.\.\/\.\.\/fabric\/weaves\/embed\.js"/);
  const createdIds = [{ id: 'game-picker-2', type: 'randomiser', name: 'Tonight' }];
  for (const [type, name] of [['filter', 'Available list'], ['counter', 'Available count']]) {
    await view.click('New weave');
    assert.equal(view.input('type').value, 'randomiser');
    await view.edit('name', name); await view.edit('type', type, 'change');
    assert.equal(view.input('buttonLabel'), undefined);
    await view.click('Add condition');
    await view.edit('rule-0-field', 'available', 'change');
    await view.click('Save');
    const saved = (await view.saved()).at(-1);
    assert.equal(saved.type, type); assert.equal(saved.name, name); assert.equal(saved.source, 'games');
    assert.deepEqual(saved.filters, [{ field: 'available', operator: 'eq', value: true }]);
    assert.equal(view.controller.isDirty(), false); assert.equal(view.byId('loom-copy').disabled, false);
    await view.click('Copy embed'); assert.ok(copied.at(-1).includes(`data-knott-weave="${saved.id}"`));
    createdIds.push({ id: saved.id, type, name });
  }
  view.controller.destroy();
  view.controller = await mountLoom({ host: view.host, knott: view.knott });
  for (const item of createdIds) {
    await view.edit('weave', item.id, 'change');
    assert.equal(view.input('type').value, item.type); assert.equal(view.input('name').value, item.name);
    assert.equal(view.byId('loom-weave').value, item.id); assert.equal(view.byId('loom-copy').disabled, false);
    assert.equal(!!view.input('buttonLabel'), item.type === 'randomiser');
  }
  view.controller.destroy();
});

await test('type changes preserve the same configuration, input state and ID through round trips, saves and discard', async () => {
  const configured = { id: 'curated-games', name: 'Curated games', type: 'counter', source: 'games',
    filters: [{ field: 'available', operator: 'eq', value: true }, { field: 'min_players', operator: 'lte', value: 2 }, { field: 'max_players', operator: 'gte', value: 4 }],
    selectedIds: ['azul', 'cascadia'], display: 'id', buttonLabel: 'Pick tonight' };
  const view = await setup({ items: [configured, initial[0]] });
  assert.equal(view.byId('loom-weave').value, configured.id);
  assert.equal(view.input('type').value, 'counter');
  assert.equal(view.host.querySelector('.knott-weave-count').textContent, '2');
  const typeInput = view.input('type'), nameInput = view.input('name'), numberInput = view.input('rule-1-value');
  await view.edit('rule-1-value', '2.0');
  for (const type of ['filter', 'randomiser', 'counter']) {
    typeInput.focus();
    await view.edit('type', type, 'change');
    assert.equal(view.input('type'), typeInput); assert.equal(document.activeElement, typeInput);
    assert.equal(view.input('name'), nameInput); assert.equal(view.input('rule-1-value'), numberInput);
    assert.equal(numberInput.value, '2.0'); assert.equal(view.input('source').value, 'games');
    assert.equal(view.controller.isDirty(), type !== 'counter');
    assert.equal(view.byId('loom-copy').disabled, type !== 'counter');
    assert.equal(!!view.input('buttonLabel'), type === 'randomiser');
    if (type === 'filter') assert.deepEqual([...view.byId('loom-preview').querySelectorAll('li')].map(node => node.textContent), ['azul', 'cascadia']);
    if (type === 'randomiser') assert.equal(view.input('buttonLabel').value, 'Pick tonight');
    if (type === 'counter') assert.equal(view.host.querySelector('.knott-weave-count').textContent, '2');
  }
  assert.deepEqual((await view.saved())[0], configured); assert.equal(view.knott.changes().length, 0);
  await view.edit('type', 'randomiser', 'change'); await view.click('Save');
  assert.deepEqual((await view.saved())[0], { ...configured, type: 'randomiser' });
  await view.click('Copy embed'); assert.ok(copied.at(-1).includes(`data-knott-weave="${configured.id}"`));
  await view.edit('name', 'Unsaved name'); await view.edit('type', 'filter', 'change');
  assert.equal(view.input('name').value, 'Unsaved name'); assert.equal(view.byId('loom-copy').disabled, true);
  confirmation = false; await view.click('Discard'); assert.equal(view.input('type').value, 'filter');
  confirmation = true; await view.click('Discard');
  assert.equal(view.input('type').value, 'randomiser'); assert.equal(view.input('name').value, configured.name);
  assert.equal(view.input('buttonLabel').value, 'Pick tonight'); assert.equal(view.controller.isDirty(), false);
  await view.edit('type', 'counter', 'change'); await view.click('Save');
  assert.deepEqual((await view.saved())[0], configured); assert.deepEqual((await view.saved())[1], initial[0]);
  view.controller.destroy();
  let block = false, release, started;
  const pause = new Promise(resolve => { release = resolve; });
  const loading = new Promise(resolve => { started = resolve; });
  const delayed = { ...view.knott, get: async (...args) => { if (block) { started(); await pause; } return view.knott.get(...args); } };
  view.controller = await mountLoom({ host: view.host, knott: delayed });
  block = true;
  const selector = view.input('type'); selector.focus(); selector.value = 'filter';
  const changing = selector.fire('change');
  await loading;
  const movedTo = view.input('name'); movedTo.focus();
  release(); await changing; await settle();
  assert.equal(document.activeElement, movedTo);
  assert.equal(view.input('name'), movedTo); assert.equal(view.input('type'), selector);
  view.controller.destroy();
});

await test('conditions preserve Boolean and number types and blank numbers block saving', async () => {
  const view = await setup();
  await view.edit('rule-0-value', false, 'change');
  await view.click('Add condition');
  await view.edit('rule-1-field', 'min_players', 'change');
  await view.edit('rule-1-operator', 'lte', 'change');
  await view.edit('rule-1-value', '');
  assert.equal(view.byId('loom-save').disabled, true);
  await view.edit('rule-1-value', '4');
  await view.click('Save');
  const conditions = (await view.saved())[0].filters;
  assert.deepEqual(conditions, [{ field: 'available', operator: 'eq', value: false }, { field: 'min_players', operator: 'lte', value: 4 }]);
  await view.edit('rule-1-operator', 'empty', 'change');
  assert.equal(view.input('rule-1-value'), undefined);
  await view.click('Save');
  assert.deepEqual((await view.saved())[0].filters[1], { field: 'min_players', operator: 'empty' });
  view.controller.destroy();
});
await test('unsaved forms survive hide/show and refresh, while changing the selected weave requires consent', async () => {
  const view = await setup();
  await view.edit('name', 'Unfinished picker');
  const originalInput = view.input('name');
  view.host.hidden = true; view.host.hidden = false;
  await view.controller.refresh();
  assert.equal(view.input('name'), originalInput);
  assert.equal(view.input('name').value, 'Unfinished picker');
  assert.equal(view.controller.isDirty(), true);
  confirmation = false;
  await view.edit('weave', 'game-count', 'change');
  assert.equal(view.byId('loom-weave').value, 'game-picker');
  assert.equal(view.input('name').value, 'Unfinished picker');
  await view.click('New weave');
  assert.equal(view.input('name').value, 'Unfinished picker');
  confirmation = true;
  await view.click('Discard');
  assert.equal(view.input('name').value, 'Game picker');
  await view.edit('weave', 'game-count', 'change');
  assert.ok(view.host.querySelector('.knott-weave-count'));
  assert.equal(view.input('buttonLabel'), undefined);
  view.controller.destroy();
});

await test('changing the String guards existing conditions, then clears source-specific rules', async () => {
  const view = await setup();
  confirmation = false;
  await view.edit('source', 'plays', 'change');
  assert.equal(view.input('source').value, 'games'); assert.ok(view.input('rule-0-value'));
  confirmation = true;
  await view.edit('source', 'plays', 'change');
  assert.equal(view.input('rule-0-value'), undefined);
  await view.click('Save');
  const item = (await view.saved())[0];
  assert.equal(item.source, 'plays'); assert.deepEqual(item.filters, []); assert.equal(item.display, undefined);
  view.controller.destroy();
});

await test('a concurrent edit is retained and local unfinished work is not silently overwritten', async () => {
  const view = await setup();
  await view.edit('name', 'My unfinished name');
  const latest = await view.saved(); latest[0].name = 'Changed elsewhere';
  await view.knott.stageFile('data/weaves.yaml', stringify(latest)); await settle();
  assert.equal(view.input('name').value, 'My unfinished name');
  await view.click('Save');
  assert.equal((await view.saved())[0].name, 'Changed elsewhere');
  assert.equal(view.controller.isDirty(), true);
  assert.match(view.notices.at(-1).message, /changed elsewhere/);
  await view.click('Discard');
  assert.equal(view.input('name').value, 'Changed elsewhere');
  view.controller.destroy();
});

await test('saving merges unrelated newly saved weaves and deleting only removes the selected weave', async () => {
  const view = await setup();
  await view.edit('name', 'My picker');
  const latest = await view.saved(); latest.push({ id: 'another', name: 'Another', type: 'randomiser', source: 'games', filters: [] });
  await view.knott.stageFile('data/weaves.yaml', stringify(latest)); await settle();
  await view.click('Save');
  assert.equal((await view.saved()).length, 3);
  await view.click('Delete');
  assert.deepEqual((await view.saved()).map(item => item.id), ['game-count', 'another']);
  assert.equal(view.byId('loom-weave').value, 'game-count'); assert.equal(view.input('type').value, 'counter');
  view.controller.destroy();
});

await test('new String choices are refreshed without dropping an unfinished configuration', async () => {
  const view = await setup();
  await view.edit('name', 'Keep this name');
  await view.knott.createString({ id: 'notes', label: 'Notes', fields: [{ name: 'title', label: 'Title', type: 'text' }] });
  await settle(); await view.controller.refresh();
  assert.equal(view.input('name').value, 'Keep this name');
  assert.ok(view.input('source').children.some(node => node.value === 'notes'));
  view.controller.destroy();
});

await test('malformed saved configuration is visible and cannot be overwritten by the editor', async () => {
  const view = await setup({ raw: 'not: a list\n' });
  assert.equal(view.byId('loom-save').disabled, true);
  assert.equal(view.byId('loom-new').disabled, true);
  assert.match(view.byId('loom-preview').textContent, /must be a list/);
  assert.equal(view.knott.changes().length, 0);
  view.controller.destroy();
});

await test('reference conditions follow renamed records without discarding the unfinished weave', async () => {
  const view = await setup({ items: [{ id: 'play-picker', name: 'Play picker', type: 'randomiser', source: 'plays', filters: [{ field: 'game_id', operator: 'eq', value: 'azul' }] }] });
  assert.equal(view.input('rule-0-value').children.find(item => item.value === 'azul').textContent, 'Azul');
  await view.edit('name', 'Unsaved title');
  await view.knott.update('games', 'azul', { title: 'Azul revised' });
  await settle(); await view.controller.refresh();
  assert.equal(view.input('rule-0-value').children.find(item => item.value === 'azul').textContent, 'Azul revised');
  assert.equal(view.input('name').value, 'Unsaved title');
  assert.equal(view.controller.isDirty(), true);
  view.controller.destroy();
});

await test('discarding after a changed weave-file location adopts the new path for subsequent saves', async () => {
  const view = await setup(); view.controller.destroy();
  const manifest = await view.knott.config(), sources = new Map([['old.yaml', stringify(initial)], ['new.yaml', stringify(initial)]]);
  manifest.weaves = 'old.yaml';
  const notices = [];
  const adapter = { ...view.knott, subscribe: undefined, config: async () => structuredClone(manifest), readFile: async path => sources.get(path), stageFile: async (path, source) => { sources.set(path, source); } };
  const controller = await mountLoom({ host: view.host, knott: adapter, notify: message => notices.push(message) });
  await view.edit('name', 'Unfinished'); manifest.weaves = 'new.yaml';
  await controller.refresh(); await view.click('Save');
  assert.match(notices.at(-1), /file location changed/);
  await view.click('Discard'); await view.edit('name', 'New location'); await view.click('Save');
  assert.equal(parse(sources.get('new.yaml'))[0].name, 'New location');
  assert.equal(parse(sources.get('old.yaml'))[0].name, 'Game picker');
  controller.destroy();
});

await test('optional selection controls stay quiet and existing empty ID lists still mean all matches', async () => {
  for (const selection of [{}, { selectedIds: [] }]) {
    const configured = { ...initial[0], type: 'filter', ...selection };
    const view = await setup({ items: [configured] });
    const toggle = view.byId('loom-selection-toggle'), panel = view.byId('loom-selection-options');
    assert.ok(toggle); assert.ok(panel); assert.equal(panel.hidden, true);
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(toggle.getAttribute('aria-controls'), panel.id);
    const chevron=toggle.querySelector('.loom-selection-chevron');
    assert.ok(chevron);assert.equal(chevron.dataset.icon,'chevron-right');assert.equal(chevron.getAttribute('aria-hidden'),'true');
    assert.equal(toggle.children.at(-1),chevron);
    assert.equal(view.input('selectionMode').value, 'all');
    assert.equal(view.input('display').value, '');
    assert.equal(view.host.querySelectorAll('.knott-weave-list')[0].children.length, 6);
    await view.click('Selection and labels');
    assert.equal(panel.hidden, false); assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(toggle.querySelector('.loom-selection-chevron'),chevron);
    assert.equal(view.controller.isDirty(), false); assert.equal(view.byId('loom-save').disabled, true);
    await view.edit('selectionMode', 'selected', 'change');
    assert.equal(view.controller.isDirty(), true);
    await view.edit('selectionMode', 'all', 'change');
    assert.equal(view.controller.isDirty(), false); assert.equal(view.byId('loom-save').disabled, true);
    await view.click('Selection and labels');
    assert.equal(panel.hidden, true); assert.deepEqual((await view.saved())[0], configured);
    assert.equal(toggle.getAttribute('aria-expanded'),'false');assert.equal(toggle.querySelector('.loom-selection-chevron'),chevron);
    assert.equal(view.knott.changes().length, 0);
    view.controller.destroy();
  }
});

await test('shortlists and result labels save and reopen through the configured file and retain condition intersections', async () => {
  const view = await setup({ path: 'data/custom-weaves.yaml' });
  await view.edit('type', 'filter', 'change');
  await view.click('Add condition');
  await view.edit('rule-1-field', 'min_players', 'change');
  await view.edit('rule-1-operator', 'lte', 'change');
  await view.edit('rule-1-value', '1');
  await view.click('Selection and labels');
  await view.edit('selectionMode', 'selected', 'change');
  await chooseKnot(view, 'azul'); await chooseKnot(view, 'cascadia');
  await view.edit('display', 'id', 'change');
  assert.deepEqual([...view.host.querySelector('.knott-weave-list').children].map(node => node.textContent), ['cascadia']);
  assert.deepEqual((await view.saved())[0], initial[0]);
  await view.click('Save');
  const saved = await view.saved();
  assert.equal(saved[0].id, 'game-picker'); assert.equal(saved[0].type, 'filter');
  assert.deepEqual(saved[0].selectedIds, ['azul', 'cascadia']); assert.equal(saved[0].display, 'id');
  assert.deepEqual(saved[0].filters, [{ field: 'available', operator: 'eq', value: true }, { field: 'min_players', operator: 'lte', value: 1 }]);
  assert.deepEqual(saved[1], initial[1]);
  assert.deepEqual(view.knott.changes().map(item => item.path), ['data/custom-weaves.yaml']);
  await view.click('Copy embed'); assert.match(copied.at(-1), /data-knott-weave="game-picker"/);
  await view.edit('weave', 'game-count', 'change');
  await view.edit('weave', 'game-picker', 'change');
  assert.equal(view.input('selectionMode').value, 'selected'); assert.equal(view.input('display').value, 'id');
  assert.equal(view.byId('loom-selection-options').hidden, false);
  assert.equal(knotCheckbox(view, 'azul').checked, true); assert.equal(knotCheckbox(view, 'cascadia').checked, true);
  assert.equal(knotCheckbox(view, 'root').checked, false);
  assert.equal(view.controller.isDirty(), false);
  assert.deepEqual([...view.host.querySelector('.knott-weave-list').children].map(node => node.textContent), ['cascadia']);
  view.controller.destroy();
});

await test('an unfinished empty shortlist cannot silently become unrestricted or be lost on navigation', async () => {
  const configured = { ...initial[0], type: 'counter', filters: [], selectedIds: [] };
  const view = await setup({ items: [configured, initial[1]] });
  await view.click('Selection and labels'); await view.edit('selectionMode', 'selected', 'change');
  assert.equal(view.controller.isDirty(), true); assert.equal(view.byId('loom-discard').hidden, false);
  assert.equal(view.byId('loom-save').disabled, true); assert.equal(view.byId('loom-copy').disabled, true);
  assert.equal(view.host.querySelector('.knott-weave-count'), null);
  assert.match(view.byId('loom-preview').textContent, /(?:choose|select).*(?:knot|record)/i);
  assert.equal(await view.controller.save(), false); assert.equal(view.knott.changes().length, 0);
  const mode = view.input('selectionMode');
  await view.controller.refresh(); assert.equal(view.input('selectionMode'), mode);
  confirmation = false; await view.edit('weave', 'game-count', 'change');
  assert.equal(view.byId('loom-weave').value, configured.id); assert.equal(view.input('selectionMode').value, 'selected');
  await view.click('New weave'); assert.equal(view.byId('loom-weave').value, configured.id);
  await view.click('Discard'); assert.equal(view.input('selectionMode').value, 'selected');
  confirmation = true; await view.click('Discard');
  assert.equal(view.input('selectionMode').value, 'all'); assert.equal(view.controller.isDirty(), false);
  assert.equal(view.host.querySelector('.knott-weave-count').textContent, '6');
  await view.click('Selection and labels'); await view.edit('selectionMode', 'selected', 'change');
  await chooseKnot(view, 'azul'); await view.click('Save');
  assert.equal(view.host.querySelector('.knott-weave-count').textContent, '1');
  await chooseKnot(view, 'azul', false);
  assert.equal(view.byId('loom-save').disabled, true); assert.equal(view.host.querySelector('.knott-weave-count'), null);
  await view.click('Clear selection');
  assert.equal(view.input('selectionMode').value, 'all'); assert.equal(view.host.querySelector('.knott-weave-count').textContent, '6');
  await view.click('Save');
  assert.equal((await view.saved())[0].selectedIds?.length || 0, 0);
  view.controller.destroy();
});

await test('search, checkboxes, result labels and type changes preserve focused inputs and unfinished numeric text', async () => {
  const configured = { ...initial[0], type: 'filter', filters: [{ field: 'min_players', operator: 'lte', value: 2 }], selectedIds: ['azul'], display: 'id' };
  const view = await setup({ items: [configured] });
  await view.edit('rule-0-value', '2.0');
  const number = view.input('rule-0-value'), search = view.input('knotSearch'), label = view.input('display');
  search.focus(); await view.edit('knotSearch', 'ROOT');
  assert.equal(view.input('knotSearch'), search); assert.equal(document.activeElement, search);
  assert.equal(view.input('rule-0-value'), number); assert.equal(number.value, '2.0');
  assert.equal(view.controller.isDirty(), false);
  assert.deepEqual(knotCheckboxes(view).filter(node => !hidden(node)).map(node => node.value), ['root']);
  const rootChoice = knotCheckbox(view, 'root'); rootChoice.focus();
  await chooseKnot(view, 'root');
  assert.equal(knotCheckbox(view, 'root'), rootChoice); assert.equal(document.activeElement, rootChoice);
  assert.equal(view.input('rule-0-value'), number); assert.equal(number.value, '2.0');
  for (const type of ['counter', 'randomiser', 'filter']) {
    await view.edit('type', type, 'change');
    assert.equal(view.input('knotSearch'), search); assert.equal(search.value, 'ROOT');
    assert.equal(view.input('display'), label); assert.equal(label.value, 'id');
    assert.equal(hidden(label), type === 'counter');
    assert.equal(knotCheckbox(view, 'root'), rootChoice); assert.equal(rootChoice.checked, true);
    assert.equal(view.input('rule-0-value'), number); assert.equal(number.value, '2.0');
  }
  label.focus(); await view.edit('display', 'title', 'change');
  assert.equal(view.input('display'), label); assert.equal(document.activeElement, label);
  await view.click('Selection and labels'); await view.click('Selection and labels');
  assert.equal(view.input('knotSearch'), search); assert.equal(search.value, 'ROOT');
  await view.edit('knotSearch', 'no record has this title');
  assert.equal(knotCheckboxes(view).filter(node => !hidden(node)).length, 0);
  await view.click('Save');
  const saved = (await view.saved())[0];
  assert.deepEqual(saved.selectedIds, ['azul', 'root']); assert.equal(saved.display, 'title');
  assert.equal(saved.filters[0].value, 2);
  assert.deepEqual([...view.host.querySelector('.knott-weave-list').children].map(node => node.textContent), ['Azul', 'Root']);
  view.controller.destroy();
});

await test('missing selected IDs remain explicit and a missing result label can be repaired even for a Counter', async () => {
  const configured = { ...initial[0], type: 'counter', selectedIds: ['azul', 'removed-record'], display: 'removed-field' };
  const view = await setup({ items: [configured] });
  assert.equal(view.byId('loom-selection-options').hidden, false);
  const missing = knotCheckbox(view, 'removed-record');
  assert.ok(missing); assert.equal(missing.checked, true);
  assert.match(missing.parent.textContent, /removed-record/); assert.match(missing.parent.textContent, /missing/i);
  assert.equal(view.input('display').value, 'removed-field'); assert.equal(hidden(view.input('display')), false);
  assert.equal(view.byId('loom-save').disabled, true); assert.match(view.byId('loom-preview').textContent, /Result field not found/);
  view.input('display').focus();
  await view.edit('display', '', 'change');
  assert.equal(hidden(view.input('display')), true);
  assert.equal(document.activeElement, view.input('selectionMode')); assert.equal(hidden(document.activeElement), false);
  assert.equal(view.host.querySelector('.knott-weave-count').textContent, '1');
  await view.click('Save');
  assert.deepEqual((await view.saved())[0].selectedIds, ['azul', 'removed-record']);
  assert.equal((await view.saved())[0].display, undefined);
  const retainedChoice = knotCheckbox(view, 'azul');
  knotCheckbox(view, 'removed-record').focus();
  await chooseKnot(view, 'removed-record', false);
  assert.equal(knotCheckbox(view, 'removed-record'), undefined);
  assert.equal(knotCheckbox(view, 'azul'), retainedChoice);
  assert.equal(document.activeElement, view.input('knotSearch')); assert.equal(hidden(document.activeElement), false);
  await view.click('Save');
  assert.deepEqual((await view.saved())[0].selectedIds, ['azul']);
  view.controller.destroy();
});

await test('changing String confirms and clears the shortlist and result field while keeping the weave identity', async () => {
  const configured = { ...initial[0], filters: [], selectedIds: ['azul'], display: 'id' };
  const view = await setup({ items: [configured] });
  await view.edit('knotSearch', 'azul');
  confirmation = false; await view.edit('source', 'plays', 'change');
  assert.equal(view.input('source').value, 'games'); assert.equal(view.input('selectionMode').value, 'selected');
  assert.equal(view.input('display').value, 'id'); assert.equal(view.input('knotSearch').value, 'azul');
  assert.equal(view.controller.isDirty(), false);
  confirmation = true; await view.edit('source', 'plays', 'change');
  assert.equal(view.input('source').value, 'plays'); assert.equal(view.input('selectionMode').value, 'all');
  assert.equal(view.input('display').value, '');
  await view.click('Save');
  const saved = (await view.saved())[0];
  assert.equal(saved.id, configured.id); assert.equal(saved.source, 'plays');
  assert.equal(saved.selectedIds, undefined); assert.equal(saved.display, undefined); assert.deepEqual(saved.filters, []);
  view.controller.destroy();
});

await test('a slower shortlist request cannot replace a newer String or its controls', async () => {
  const view = await setup(); view.controller.destroy();
  let block = false, blockedOnce = false, release, started;
  const pause = new Promise(resolve => { release = resolve; });
  const loading = new Promise(resolve => { started = resolve; });
  const delayed = { ...view.knott, subscribe: undefined, get: async (...args) => {
    if (block && !blockedOnce && args[0] === 'games') { blockedOnce = true; started(); await pause; }
    return view.knott.get(...args);
  } };
  const current = await mountLoom({ host: view.host, knott: delayed });
  await view.click('Selection and labels');
  block = true;
  const mode = view.input('selectionMode'); mode.value = 'selected';
  const changing = mode.fire('change'); await loading;
  assert.equal(view.input('source').disabled, false);
  await view.edit('source', 'plays', 'change');
  await view.edit('selectionMode', 'selected', 'change');
  const source = view.input('source'), currentMode = view.input('selectionMode'), choices = knotCheckboxes(view).map(node => node.value);
  assert.equal(source.value, 'plays'); assert.ok(choices.length); assert.ok(!choices.includes('azul'));
  release(); await changing; await settle();
  assert.equal(view.input('source'), source); assert.equal(view.input('selectionMode'), currentMode);
  assert.equal(view.input('source').value, 'plays');
  assert.deepEqual(knotCheckboxes(view).map(node => node.value), choices);
  current.destroy();
});

await test('returning to Choose knots reloads records edited while All matching knots was active', async () => {
  const view = await setup();
  await view.click('Selection and labels'); await view.edit('selectionMode', 'selected', 'change');
  assert.ok(knotCheckbox(view, 'codenames'));
  assert.match(knotCheckbox(view, 'azul').parent.textContent, /Azul/);
  await view.edit('selectionMode', 'all', 'change');
  assert.equal(view.controller.isDirty(), false);
  await view.knott.update('games', 'azul', { title: 'Renamed tiles' });
  await view.knott.add('games', { id: 'new-record', title: 'New catalogue entry', available: true });
  await view.knott.remove('games', 'codenames');
  await settle(); await view.controller.refresh();
  assert.equal(view.input('selectionMode').value, 'all'); assert.equal(view.controller.isDirty(), false);
  await view.edit('selectionMode', 'selected', 'change');
  assert.match(knotCheckbox(view, 'azul').parent.textContent, /Renamed tiles/);
  assert.ok(knotCheckbox(view, 'new-record')); assert.equal(knotCheckbox(view, 'codenames'), undefined);
  assert.equal(knotCheckboxes(view).length, 6);
  await chooseKnot(view, 'new-record'); await view.click('Save');
  assert.deepEqual((await view.saved())[0].selectedIds, ['new-record']);
  view.controller.destroy();
});

const inputFieldChoices = view => [...view.host.querySelectorAll('input')].filter(node => node.name === 'input-field');
const inputFieldChoice = (view, name) => inputFieldChoices(view).find(node => node.value === name);
async function chooseInputField(view, name, checked) {
  const node = inputFieldChoice(view, name); assert.ok(node, `Missing input field choice ${name}`);
  node.checked = checked; await node.fire('change'); await settle();
}

await test('Input form can be configured, saved and reopened without changing content data', async () => {
  const view = await setup();
  const before = await view.knott.get('games');
  await view.click('New weave'); await view.edit('name', 'Add a game'); await view.edit('type', 'form', 'change');
  assert.equal(view.input('mode').value, 'create');
  assert.equal(hidden(view.host.querySelector('.loom-conditions')), true);
  assert.equal(hidden(view.host.querySelector('.loom-selection')), true);
  assert.equal(hidden(view.input('targetId')), true);
  assert.equal(hidden(view.input('mode')), false);
  assert.equal(inputFieldChoice(view, 'title').checked, true);
  assert.equal(inputFieldChoice(view, 'title').disabled, true);
  assert.ok(inputFieldChoices(view).every(node => node.checked));
  await chooseInputField(view, 'notes', false);
  assert.equal(inputFieldChoice(view, 'notes').checked, false);
  await view.click('Save');
  const saved = (await view.saved()).at(-1);
  assert.equal(saved.type, 'form'); assert.equal(saved.mode, 'create'); assert.equal(saved.id, 'add-a-game');
  assert.deepEqual(saved.fields, ['title', 'min_players', 'max_players', 'categories', 'available']);
  await view.click('Copy embed'); assert.match(copied.at(-1), /data-knott-weave="add-a-game"/);
  assert.deepEqual(await view.knott.get('games'), before);
  assert.deepEqual(view.knott.changes().map(item => item.path), ['data/weaves.yaml']);
  view.controller.destroy();
  view.controller = await mountLoom({host: view.host, knott: view.knott});
  await view.edit('weave', 'add-a-game', 'change');
  assert.equal(view.input('type').value, 'form'); assert.equal(view.input('mode').value, 'create');
  assert.equal(inputFieldChoice(view, 'notes').checked, false);
  assert.equal(view.controller.isDirty(), false);
  view.controller.destroy();
});

await test('Input form update action loads fixed targets and preserves its choices through type changes', async () => {
  const view = await setup({items: [{id: 'edit-notes', name: 'Edit notes', type: 'form', mode: 'update', source: 'games', fields: ['notes'], targetId: 'azul'}]});
  assert.equal(view.input('targetId').value, 'azul');
  assert.equal(view.input('targetId').children[0].textContent, 'Choose in form');
  assert.ok(view.input('targetId').children.some(node => node.value === 'cascadia'));
  assert.equal(hidden(view.input('targetId')), false);
  assert.equal(hidden(view.host.querySelector('.loom-conditions')), false);
  assert.equal(hidden(view.host.querySelector('.loom-selection')), false);
  assert.equal(inputFieldChoice(view, 'title').checked, false);
  assert.equal(inputFieldChoice(view, 'title').disabled, false);
  const type = view.input('type'), name = view.input('name'), target = view.input('targetId');
  await view.edit('type', 'counter', 'change');
  assert.equal(hidden(view.input('mode')), true);
  await view.edit('type', 'form', 'change');
  assert.equal(view.input('type'), type); assert.equal(view.input('name'), name); assert.equal(view.input('targetId'), target);
  assert.equal(view.input('mode').value, 'update'); assert.equal(view.input('targetId').value, 'azul');
  assert.equal(inputFieldChoice(view, 'notes').checked, true); assert.equal(inputFieldChoice(view, 'title').checked, false);
  assert.equal(view.controller.isDirty(), false);
  await view.edit('targetId', 'cascadia', 'change'); await view.click('Save');
  assert.equal((await view.saved())[0].targetId, 'cascadia');
  await view.edit('mode', 'create', 'change');
  assert.equal(inputFieldChoice(view, 'title').checked, true); assert.equal(inputFieldChoice(view, 'title').disabled, true);
  assert.equal(hidden(view.host.querySelector('.loom-conditions')), true);
  await view.click('Save');
  assert.deepEqual((await view.saved())[0].fields, ['notes', 'title']);
  assert.equal((await view.saved())[0].targetId, 'cascadia');
  view.controller.destroy();
});

await test('changing Input form String resets field and target choices to the new structure', async () => {
  const view = await setup({items: [{id: 'edit-notes', name: 'Edit notes', type: 'form', mode: 'update', source: 'games', fields: ['notes'], targetId: 'azul'}]});
  confirmation = false; await view.edit('source', 'plays', 'change');
  assert.equal(view.input('source').value, 'games'); assert.equal(view.input('targetId').value, 'azul');
  confirmation = true; await view.edit('source', 'plays', 'change');
  assert.equal(view.input('source').value, 'plays'); assert.equal(view.input('targetId').value, '');
  assert.deepEqual(inputFieldChoices(view).map(node => node.value), ['game_id', 'date', 'players']);
  assert.ok(inputFieldChoices(view).every(node => node.checked));
  assert.ok(!view.input('targetId').children.some(node => node.value === 'azul'));
  await view.click('Save');
  const saved = (await view.saved())[0]; assert.equal(saved.source, 'plays'); assert.equal(saved.fields, undefined); assert.equal(saved.targetId, undefined);
  view.controller.destroy();
});

await test('Input form preview validates without saving and keeps entered text across unrelated refreshes', async () => {
  const view = await setup({items: [{id: 'add-game', name: 'Add game', type: 'form', source: 'games', fields: ['title']}]});
  const preview = view.byId('loom-preview');
  const form = preview.querySelector('form'); assert.ok(form, preview.textContent);
  const title = [...preview.querySelectorAll('input')].find(node => node.name === 'title'); assert.ok(title);
  assert.ok([...preview.querySelectorAll('button')].some(node => node.textContent === 'Check input'));
  const before = view.knott.changes();
  title.value = 'Preview only'; await title.fire('input'); await form.fire('submit'); await settle();
  assert.deepEqual(view.knott.changes(), before);
  assert.ok(!(await view.knott.get('games')).some(record => record.title === 'Preview only'));
  await view.controller.refresh();
  assert.equal([...preview.querySelectorAll('input')].find(node => node.name === 'title'), title);
  assert.equal(title.value, 'Preview only');
  assert.ok([...view.host.querySelectorAll('p')].some(node => node.textContent.includes('without saving')));
  view.controller.destroy();
});

await test('a required field missing from a saved Input form can be restored in Loom', async () => {
  const view = await setup({items: [{id: 'add-game', name: 'Add game', type: 'form', source: 'games', fields: ['notes']}]});
  assert.equal(view.byId('loom-save').disabled, true);
  assert.equal(inputFieldChoice(view, 'title').checked, false);
  assert.equal(inputFieldChoice(view, 'title').disabled, false);
  await chooseInputField(view, 'title', true);
  assert.equal(inputFieldChoice(view, 'title').checked, true);
  assert.equal(inputFieldChoice(view, 'title').disabled, true);
  assert.equal(view.byId('loom-save').disabled, false);
  await view.click('Save');
  assert.deepEqual((await view.saved())[0].fields, ['notes', 'title']);
  view.controller.destroy();
});

await test('fixed Input form targets must remain inside conditions and the selected shortlist', async () => {
  const view = await setup({items: [{id: 'edit-notes', name: 'Edit notes', type: 'form', mode: 'update', source: 'games', fields: ['notes'], targetId: 'azul', filters: [{field: 'min_players', operator: 'gt', value: 10}]}]});
  await view.edit('name', 'Edit game notes');
  assert.deepEqual(view.input('targetId').children.map(node => [node.value, node.textContent]), [['', 'Choose in form'], ['azul', 'azul — unavailable']]);
  assert.equal(view.input('targetId').value, 'azul');
  assert.equal(view.byId('loom-save').disabled, true);
  assert.match(view.byId('loom-preview').textContent, /chosen entry is unavailable/);
  await view.edit('rule-0-value', 1);
  assert.equal(view.input('targetId').value, 'azul');
  assert.equal(view.input('targetId').children.find(node => node.value === 'azul').textContent, 'Azul');
  assert.equal(view.byId('loom-save').disabled, false);
  await view.edit('rule-0-value', 0);
  await view.click('Selection and labels'); await view.edit('selectionMode', 'selected', 'change');
  await chooseKnot(view, 'cascadia');
  assert.deepEqual(view.input('targetId').children.map(node => node.value), ['', 'azul', 'cascadia']);
  assert.equal(view.input('targetId').children.find(node => node.value === 'azul').textContent, 'azul — unavailable');
  assert.equal(view.byId('loom-save').disabled, true);
  await chooseKnot(view, 'azul');
  assert.equal(view.input('targetId').value, 'azul');
  assert.equal(view.input('targetId').children.find(node => node.value === 'azul').textContent, 'Azul');
  assert.equal(view.byId('loom-save').disabled, false);
  await view.click('Save');
  assert.equal((await view.saved())[0].targetId, 'azul');
  assert.deepEqual((await view.saved())[0].selectedIds, ['cascadia', 'azul']);
  view.controller.destroy();
});

await test('create Input forms retain inactive invalid conditions and labels without blocking the form', async () => {
  const configured = {id: 'new-games', name: 'New games', type: 'counter', source: 'games', display: 'removed_field', filters: [{field: 'min_players', operator: 'gte', value: 2}]};
  const view = await setup({items: [configured]});
  await view.edit('rule-0-value', '');
  const number = view.input('rule-0-value');
  assert.equal(view.byId('loom-save').disabled, true);
  await view.edit('type', 'form', 'change');
  assert.equal(view.input('mode').value, 'create');
  assert.equal(view.input('rule-0-value'), number); assert.equal(number.value, '');
  assert.equal(view.input('display').value, 'removed_field');
  assert.equal(hidden(view.host.querySelector('.loom-conditions')), true);
  assert.equal(hidden(view.host.querySelector('.loom-selection')), true);
  assert.ok(view.byId('loom-preview').querySelector('form'));
  assert.equal(view.byId('loom-save').disabled, false);
  await view.click('Save');
  const saved = (await view.saved())[0];
  assert.equal(saved.type, 'form'); assert.equal(saved.display, 'removed_field');
  assert.deepEqual(saved.filters, [{field: 'min_players', operator: 'gte', value: null}]);
  view.controller.destroy();
  view.controller = await mountLoom({host: view.host, knott: view.knott});
  assert.ok(view.byId('loom-preview').querySelector('form'));
  await view.edit('mode', 'update', 'change');
  assert.equal(view.byId('loom-save').disabled, true);
  assert.equal(hidden(view.host.querySelector('.loom-conditions')), false);
  assert.match(view.byId('loom-preview').textContent, /Result field not found/);
  await view.edit('display', '', 'change');
  assert.match(view.byId('loom-preview').textContent, /Enter a value for min_players/);
  assert.equal(view.input('rule-0-value').value, '');
  view.controller.destroy();
});

async function addInputValue(view, name) {
  if (hidden(view.input('valueField'))) await view.click('Values');
  await view.edit('valueField', name, 'change');
  await view.click('Add value');
}

await test('compact Input controls choose one compatible field and preserve the existing weave identity', async () => {
  const view = await setup();
  await view.click('New weave'); await view.edit('name', 'Edit one value'); await view.edit('type', 'form', 'change');
  assert.deepEqual(view.input('control').children.map(node => [node.value, node.textContent]), [['form', 'Form'], ['button', 'Button'], ['number', 'Number'], ['textarea', 'Text area'], ['toggle', 'Toggle']]);
  assert.equal(view.byId('loom-input-values-panel').hidden, true);
  const name = view.input('name'), control = view.input('control');
  for (const [kind, choices, selected] of [
    ['number', ['min_players', 'max_players'], 'max_players'],
    ['textarea', ['title', 'notes'], 'notes'],
    ['toggle', ['available'], 'available']
  ]) {
    await view.edit('control', kind, 'change');
    assert.equal(view.input('mode').value, 'update'); assert.equal(hidden(view.input('mode')), true);
    assert.equal(hidden(view.host.querySelector('.loom-input-fields')), true);
    assert.equal(view.input('targetId').children[0].textContent, 'Choose on website');
    assert.deepEqual(view.input('inputField').children.map(node => node.value).filter(Boolean), choices);
    await view.edit('inputField', selected, 'change'); await view.edit('targetId', 'azul', 'change');
    await view.click('Save');
    const saved = (await view.saved()).at(-1);
    assert.equal(saved.id, 'edit-one-value'); assert.equal(saved.type, 'form'); assert.equal(saved.control, kind);
    assert.equal(saved.mode, 'update'); assert.deepEqual(saved.fields, [selected]); assert.equal(saved.targetId, 'azul');
    assert.equal(saved.buttonLabel, undefined);
    assert.equal(view.input('name'), name); assert.equal(view.input('control'), control);
    assert.equal(view.controller.isDirty(), false); assert.equal(view.byId('loom-copy').disabled, false);
  }
  view.controller.destroy();
  view.controller = await mountLoom({host: view.host, knott: view.knott});
  await view.edit('weave', 'edit-one-value', 'change');
  assert.equal(view.input('control').value, 'toggle'); assert.equal(view.input('inputField').value, 'available');
  assert.equal(view.input('targetId').value, 'azul'); assert.equal(view.controller.isDirty(), false);
  view.controller.destroy();
});

await test('button adjustment keeps unfinished step text and rejects zero without losing its settings', async () => {
  const view = await setup({items: [{id: 'adjust', name: 'Adjust players', type: 'form', source: 'games', control: 'button', mode: 'update', fields: ['min_players'], targetId: 'azul'}]});
  assert.deepEqual(view.input('mode').children.map(node => [node.value, node.textContent]), [['create', 'Add entry'], ['update', 'Adjust number']]);
  assert.equal(hidden(view.input('step')), false); assert.equal(view.input('step').value, 1);
  const step = view.input('step'); step.focus();
  await view.edit('step', '-1.0');
  assert.equal(view.input('step'), step); assert.equal(step.value, '-1.0'); assert.equal(document.activeElement, step);
  await view.edit('inputButtonLabel', 'One fewer');
  await view.edit('type', 'counter', 'change'); await view.edit('type', 'form', 'change');
  assert.equal(view.input('step'), step); assert.equal(step.value, '-1.0');
  await view.edit('step', '0'); assert.equal(view.byId('loom-save').disabled, true);
  assert.match(view.byId('loom-preview').textContent, /other than zero/);
  await view.edit('step', '-1.0'); await view.click('Save');
  const saved = (await view.saved())[0]; assert.equal(saved.step, -1); assert.equal(saved.buttonLabel, 'One fewer');
  assert.deepEqual(saved.fields, ['min_players']); assert.equal(saved.targetId, 'azul');
  assert.equal(view.input('step').value, '-1.0');
  view.controller.destroy();
});

await test('page targets save and copy without preview values, which stay temporary through refresh', async () => {
  const view = await setup({items: [{id: 'edit-note', name: 'Edit note', type: 'form', source: 'games', control: 'textarea', fields: ['notes'], targetId: 'azul'}]});
  const switcher = view.input('targetFromPage'); switcher.checked = true; await switcher.fire('change'); await settle();
  assert.equal(hidden(view.input('targetId')), true); assert.equal(hidden(view.input('targetContext')), false);
  await view.edit('targetContext', 'entryId');
  assert.ok(view.input('preview-entryId')); assert.equal(view.byId('loom-save').disabled, false);
  assert.match(view.byId('loom-preview').textContent, /page value.*entryId/i);
  await view.click('Save'); await view.click('Copy embed');
  let saved = (await view.saved())[0]; assert.equal(saved.targetId, undefined); assert.equal(saved.targetContext, 'entryId');
  assert.ok(!copied.at(-1).includes('data-knott-context')); assert.ok(!copied.at(-1).includes('azul'));
  const previewValue = view.input('preview-entryId'); previewValue.focus();
  await view.edit('preview-entryId', 'azul');
  assert.equal(view.controller.isDirty(), false); assert.equal(view.byId('loom-copy').disabled, false);
  const before = view.knott.changes();
  await view.controller.refresh();
  assert.equal(view.input('preview-entryId'), previewValue); assert.equal(previewValue.value, 'azul');
  assert.equal(document.activeElement, previewValue); assert.deepEqual(view.knott.changes(), before);
  saved = (await view.saved())[0]; assert.equal(saved.context, undefined); assert.equal(saved.previewContext, undefined);
  await view.click('Copy embed'); assert.ok(!copied.at(-1).includes('azul'));
  await view.edit('weave', 'edit-note', 'change');
  assert.equal(view.input('preview-entryId').value, ''); assert.match(view.byId('loom-preview').textContent, /page value.*entryId/i);
  view.controller.destroy();
});

await test('Add entry buttons use fixed, Today and page values without saving preview context or content', async () => {
  const view = await setup({items: [{id: 'log-play', name: 'Log play', type: 'form', source: 'plays', fields: ['players']}]});
  await view.edit('control', 'button', 'change');
  assert.equal(view.input('mode').value, 'create'); assert.equal(view.byId('loom-input-values-panel').hidden, false);
  assert.equal(hidden(view.input('inputField')), true); assert.equal(view.byId('loom-save').disabled, true);
  assert.equal([...view.host.querySelectorAll('.loom-input-value')].filter(node => !hidden(node)).length, 0);
  await addInputValue(view, 'game_id');
  await view.edit('value-source-game_id', 'context', 'change'); await view.edit('value-context-game_id', 'gameId');
  await addInputValue(view, 'date'); await view.edit('value-source-date', 'today', 'change');
  await addInputValue(view, 'players'); await view.edit('value-fixed-players', '2.5');
  await view.edit('inputButtonLabel', 'Log a play');
  assert.equal(view.byId('loom-save').disabled, false);
  assert.match(view.byId('loom-preview').textContent, /page value.*gameId/i);
  await view.click('Save');
  const saved = (await view.saved())[0];
  assert.equal(saved.type, 'form'); assert.equal(saved.control, 'button'); assert.equal(saved.mode, 'create');
  assert.deepEqual(saved.fields, ['players']); assert.equal(saved.buttonLabel, 'Log a play');
  assert.deepEqual(saved.values, {game_id: {context: 'gameId'}, date: {preset: 'today'}, players: 2.5});
  assert.equal(view.input('value-fixed-players').value, '2.5');
  assert.deepEqual([...view.host.querySelectorAll('.loom-input-value')].filter(node => !hidden(node)).length, 3);
  assert.equal(view.input('preview-gameId').tagName, 'SELECT');
  const beforeRecords = await view.knott.get('plays'), beforeChanges = view.knott.changes();
  await view.edit('preview-gameId', 'azul', 'change');
  assert.equal(view.controller.isDirty(), false);
  await view.click('Log a play');
  assert.deepEqual(await view.knott.get('plays'), beforeRecords); assert.deepEqual(view.knott.changes(), beforeChanges);
  await view.click('Copy embed'); assert.ok(!copied.at(-1).includes('azul')); assert.ok(!copied.at(-1).includes('data-knott-context'));
  assert.deepEqual((await view.saved())[0], saved);
  view.controller.destroy();
});

await test('supplied form values release required checkboxes and removing an override restores the required field', async () => {
  const view = await setup({items: [{id: 'add-game', name: 'Add game', type: 'form', source: 'games', fields: ['title', 'notes']}]});
  assert.equal(inputFieldChoice(view, 'title').disabled, true);
  await addInputValue(view, 'title'); await view.edit('value-fixed-title', 'A new game');
  assert.equal(inputFieldChoice(view, 'title').disabled, false);
  await chooseInputField(view, 'title', false); await view.click('Save');
  let saved = (await view.saved())[0]; assert.deepEqual(saved.fields, ['notes']); assert.deepEqual(saved.values, {title: 'A new game'});
  await view.edit('value-source-title', 'context', 'change'); await view.edit('value-context-title', 'gameTitle');
  assert.equal(view.byId('loom-save').disabled, false); assert.equal(inputFieldChoice(view, 'title').checked, false);
  await view.click('Save'); assert.deepEqual((await view.saved())[0].values, {title: {context: 'gameTitle'}});
  const removeTitle=[...view.host.querySelectorAll('button')].find(b=>b.getAttribute('aria-label')==='Remove value: Title');assert.ok(removeTitle);await removeTitle.fire('click');await settle();
  assert.equal(inputFieldChoice(view, 'title').checked, true); assert.equal(inputFieldChoice(view, 'title').disabled, true);
  assert.equal(hidden(view.input('value-source-title')), true); assert.equal(document.activeElement, view.input('valueField'));
  await view.click('Save'); saved = (await view.saved())[0];
  assert.deepEqual(saved.fields, ['notes', 'title']); assert.equal(saved.values, undefined);
  view.controller.destroy();
});

await test('fixed Values preserve list, Boolean and numeric types without rewriting active input text', async () => {
  const view = await setup({items: [{id: 'add-game', name: 'Add game', type: 'form', source: 'games', fields: ['title']}]});
  await addInputValue(view, 'categories'); await view.edit('value-fixed-categories', 'Tiles\n Abstract \n');
  await addInputValue(view, 'available'); await view.edit('value-fixed-available', 'false', 'change');
  await addInputValue(view, 'min_players'); await view.edit('value-fixed-min_players', '2.50');
  const number = view.input('value-fixed-min_players'); number.focus();
  await view.edit('name', 'Add a new game');
  assert.equal(view.input('value-fixed-min_players'), number); assert.equal(number.value, '2.50');
  await view.click('Save');
  assert.deepEqual((await view.saved())[0].values, {categories: ['Tiles', 'Abstract'], available: false, min_players: 2.5});
  assert.equal(view.input('value-fixed-min_players'), number); assert.equal(number.value, '2.50');
  assert.equal(view.input('value-fixed-categories').value, 'Tiles\n Abstract \n');
  view.controller.destroy();
});

await test('changing the Input String confirms and clears page bindings and presets while choosing a compatible field', async () => {
  const view = await setup({items: [{id: 'edit-value', name: 'Edit value', type: 'form', source: 'games', control: 'number', fields: ['min_players'], targetContext: 'entryId', values: {title: 'Retained create default'}}]});
  await view.edit('preview-entryId', 'azul');
  confirmation = false; await view.edit('source', 'plays', 'change');
  assert.equal(view.input('source').value, 'games'); assert.equal(view.input('targetContext').value, 'entryId');
  assert.equal(view.input('preview-entryId').value, 'azul');
  confirmation = true; await view.edit('source', 'plays', 'change');
  assert.equal(view.input('source').value, 'plays'); assert.equal(view.input('inputField').value, 'players');
  assert.equal(view.input('targetFromPage').checked, false); assert.equal(hidden(view.host.querySelector('.loom-preview-values')), true);
  await view.click('Save');
  const saved = (await view.saved())[0];
  assert.equal(saved.id, 'edit-value'); assert.deepEqual(saved.fields, ['players']); assert.equal(saved.targetContext, undefined);
  assert.equal(saved.values, undefined); assert.equal(saved.targetId, undefined);
  view.controller.destroy();
});

await test('Loom saves a page condition separately from its temporary preview value',async()=>{
 const view=await setup({items:[{id:'related',name:'Related',type:'filter',source:'games',filters:[{field:'id',operator:'eq',value:'azul'}]}]});
 await view.edit('rule-0-source','context','change');
 assert.equal(view.input('rule-0-value').value,'knotId');
 assert.match(view.byId('loom-preview').textContent,/Missing page value/);
 await view.edit('preview-knotId','azul');
 assert.deepEqual([...view.byId('loom-preview').querySelectorAll('li')].map(x=>x.textContent),['Azul']);
 await view.click('Save');
 assert.deepEqual((await view.saved())[0].filters,[{field:'id',operator:'eq',context:'knotId'}]);
 assert.equal(Object.hasOwn((await view.saved())[0],'previewContext'),false);
 view.controller.destroy();
});

await test('Loom compact toolbar keeps a labelled selector and reachable named actions', async () => {
  const view = await setup({items:[{...initial[0],name:'A very long weave title '.repeat(20)},initial[1]]});
  const toolbar=view.host.querySelector('.loom-toolbar');
  const selector=view.byId('loom-weave');
  assert.equal(selector.parent.className,'context-select loom-selector');
  assert.equal(selector.getAttribute('aria-label'),'Weave');
  assert.equal(selector.parent.htmlFor,selector.id);
  assert.equal(view.byId('loom-new').textContent,'New weave');
  for(const [id,label] of [['loom-save','Save'],['loom-discard','Discard'],['loom-delete','Delete']]) {
    const control=view.byId(id);
    assert.equal(control.getAttribute('aria-label'),label);
    assert.equal(control.title,label);
    assert.ok(control.querySelector('.loom-action-label'));
    assert.equal(control.parent.className,'loom-toolbar-actions');
  }
  assert.ok(toolbar.querySelector('.loom-toolbar-actions'));
  selector.value='game-count';await selector.fire('change');await settle();
  assert.equal(selector.value,'game-count');
  await view.edit('name','Changed weave');
  assert.equal(view.byId('loom-discard').hidden,false);
  await view.click('Discard');
  assert.equal(view.controller.isDirty(),false);
  view.controller.destroy?.();
});

await test('hidden Loom defers controller and preview reads; activation catches up once without dropping dirty input', async () => {
  const view = await setup({items:[{id:'count',name:'Count',type:'counter',source:'games',filters:[{field:'available',operator:'eq',value:true}]}]});
  view.controller.destroy();
  const games=await view.knott.get('games');
  view.files.set('data/strings/games.yaml',stringify([...games,...Array.from({length:77-games.length},(_,i)=>({...games[i%games.length],id:`synthetic-${i}`,title:`Synthetic game ${i}`}))]));
  await view.knott.refresh('games');
  const calls={config:0,get:0,schema:0,readFile:0};
  const store={...view.knott};for(const key of Object.keys(calls))store[key]=(...args)=>{calls[key]++;return view.knott[key](...args);};
  const controller=await mountLoom({host:view.host,knott:store});
  const input=view.input('name'), count=()=>view.host.querySelector('.knott-weave-count').textContent;
  const original=count();assert.equal(Number(original),77);
  await view.edit('name','Unfinished name');
  await controller.setActive(false);
  for(const key of Object.keys(calls))calls[key]=0;
  const game=await view.knott.get('games','azul');
  await view.knott.update('games','azul',{available:!game.available});
  await view.knott.update('games','azul',{notes:'Another update while hidden'});
  await settle();
  assert.deepEqual(calls,{config:0,get:0,schema:0,readFile:0});assert.equal(count(),original);
  assert.equal(view.input('name'),input);assert.equal(input.value,'Unfinished name');
  await controller.setActive(true);await settle();
  assert.equal(Number(count()),Number(original)+(game.available?-1:1));
  assert.equal(view.input('name'),input);assert.equal(controller.isDirty(),true);
  const after={...calls};await controller.setActive(false);await controller.setActive(true);await settle();assert.deepEqual(calls,after);
  controller.destroy();
});

await test('unrelated String updates do not rebuild the visible Loom preview or fetch its records',async()=>{
  const view=await setup();view.controller.destroy();
  let reads=0;const store={...view.knott,get:(...args)=>{reads++;return view.knott.get(...args);}};
  const controller=await mountLoom({host:view.host,knott:store});
  await view.click('Pick a game');const result=view.host.querySelector('.knott-weave-selection').textContent;
  reads=0;
  await view.knott.refresh('plays');await settle();
  assert.equal(reads,0);assert.equal(view.host.querySelector('.knott-weave-selection').textContent,result);
  controller.destroy();
});

await test('Filter editor creates grouped schema-aware controls, previews actual knots without drafts, and round-trips independently',async()=>{
  const view=await setup();await view.click('New weave');await view.edit('name','Game filters');await view.edit('type','filter-controls','change');
  assert.equal(view.input('thread').value,'games-view');await view.edit('thread','shelf');assert.equal(view.byId('loom-save').disabled,true);
  await view.click('Add control');await view.edit('filter-control-0-kind','range-contains','change');await view.edit('filter-control-0-label','Players');
  assert.deepEqual(view.input('filter-control-0-minField').children.map(node=>node.value),['min_players','max_players']);
  await view.edit('filter-control-0-minField','min_players','change');await view.edit('filter-control-0-maxField','max_players','change');
  await view.click('Add control');await view.edit('filter-control-1-kind','multiselect','change');await view.edit('filter-control-1-field','categories','change');await view.edit('filter-control-1-label','Type');
  assert.match(view.byId('loom-preview').textContent,/6 matching knots/);const before=view.knott.changes();
  const player=[...view.byId('loom-preview').querySelectorAll('input')].find(n=>n.name==='filter-control-1');assert.ok(player);player.value='4';await player.fire('input');await settle();assert.match(view.byId('loom-preview').textContent,/6 matching knots/);
  const category=[...view.byId('loom-preview').querySelectorAll('input')].find(n=>n.value==='Engine building');assert.ok(category);category.checked=true;await category.fire('change');await settle();assert.match(view.byId('loom-preview').textContent,/1 matching knot/);assert.deepEqual(view.knott.changes(),before);
  await view.click('Clear filters');assert.match(view.byId('loom-preview').textContent,/6 matching knots/);
  assert.equal(view.byId('loom-save').disabled,false);await view.click('Save');const saved=await view.saved();assert.deepEqual(saved.slice(0,2),initial);const filter=saved.at(-1);assert.equal(filter.type,'filter-controls');assert.equal(filter.thread,'shelf');assert.deepEqual(filter.controls.map(c=>c.kind),['range-contains','multiselect']);assert.equal(filter.controls[0].minField,'min_players');assert.ok(!Object.hasOwn(filter.controls[0],'value'));await view.click('View code');assert.match(view.host.querySelector('.loom-code textarea')?.value||[...view.host.querySelectorAll('textarea')].find(n=>n.getAttribute('aria-label')==='Embed code').value,/data-knott-weave="game-filters"/);
  await view.edit('type','randomiser','change');assert.equal(view.input('type').value,'randomiser');await view.edit('type','filter-controls','change');assert.equal(view.input('filter-control-0-kind').value,'range-contains');view.controller.destroy();
});

await test('connected Randomiser settings round-trip and preview several unique results without data writes',async()=>{
  const view=await setup();await view.click('New weave');await view.edit('name','Connected picker');await view.edit('fromThread','shelf');await view.edit('resultCount','3');
  assert.equal(view.byId('loom-save').disabled,false);const before=view.knott.changes();await view.click('Pick a knot');assert.equal(view.byId('loom-preview').querySelector('.knott-weave-list').children.length,3);assert.deepEqual(view.knott.changes(),before);
  await view.click('Save');const saved=(await view.saved()).at(-1);assert.equal(saved.fromThread,'shelf');assert.equal(saved.resultCount,3);
  await view.edit('weave','game-count','change');await view.edit('weave',saved.id,'change');assert.equal(view.input('fromThread').value,'shelf');assert.equal(view.input('resultCount').value,'3');
  await view.edit('resultCount','0');assert.equal(view.byId('loom-save').disabled,true);await view.edit('resultCount','1');await view.edit('fromThread','');assert.equal(view.byId('loom-save').disabled,false);view.controller.destroy();
});

await test('Loom presentation previews and saves independently of behaviour, Block remains the legacy default',async()=>{
  const view=await setup();assert.equal(view.input('presentation').value,'block');assert.equal(view.controller.isDirty(),false);
  await view.edit('presentation','inline','change');assert.equal(view.byId('loom-preview').querySelector('.knott-weave').dataset.knottPresentationResolved,'inline');
  const before=view.knott.changes();await view.click('Pick a game');assert.deepEqual(view.knott.changes(),before);
  await view.click('Save');assert.equal((await view.saved())[0].presentation,'inline');assert.equal((await view.saved())[0].type,initial[0].type);
  await view.edit('weave','game-count','change');assert.equal(view.input('presentation').value,'block');await view.edit('weave','game-picker','change');assert.equal(view.input('presentation').value,'inline');
  await view.edit('presentation','block','change');await view.click('Save');assert.equal(Object.hasOwn((await view.saved())[0],'presentation'),false);assert.deepEqual((await view.saved())[0],initial[0]);view.controller.destroy();
});

await test('Loom discovers theme and saved Threads by source and retains manual naming',async()=>{
 const view=await setup({items:[...initial,{id:'other',name:'Sessions',type:'counter',source:'plays',fromThread:'sessions'}]});
 const contract={format:1,name:'Reference shelf',threads:[{id:'shelf',label:'Catalogue',source:'games'}]};
 view.files.set('fabric/themes/index/theme.yaml',stringify(contract));
 // Reopen with a fresh client to avoid a previously cached missing contract.
 view.controller.destroy();await view.knott.readFile('fabric/themes/index/theme.yaml',{fresh:true});view.controller=await mountLoom({host:view.host,knott:view.knott});
 const choices=view.input('fromThread-choice');assert.ok(choices);assert.ok(Array.from(choices.querySelectorAll('option')).some(o=>o.value==='shelf'));assert.ok(!Array.from(choices.querySelectorAll('option')).some(o=>o.value==='sessions'));
 await view.edit('fromThread-choice','shelf','change');assert.equal(view.input('fromThread').value,'shelf');assert.match(view.host.textContent,/Reference shelf \(theme\)/);assert.equal(view.controller.isDirty(),true);
 await view.edit('fromThread-choice',':custom','change');await view.edit('fromThread','tonight');assert.equal(view.input('fromThread').value,'tonight');await view.byId('loom-save').fire('click');await settle();assert.equal((await view.saved()).find(w=>w.id==='game-picker').fromThread,'tonight');view.controller.destroy();
});

await test('Loom configures a Reference matcher from schema fields and saves its mode',async()=>{
  const view=await setup({items:[{id:'play-match',name:'Match games',type:'reference-matcher',source:'plays',matchField:'game_id'}]});
  assert.equal(view.input('matchField').value,'game_id');
  assert.ok(view.input('matchField').children.some(node=>node.value==='game_id'));
  assert.match(view.host.textContent,/Select references/);
  await view.edit('matchMode','complete','change');await view.click('Save');
  assert.equal((await view.saved())[0].matchMode,'complete');assert.equal((await view.saved())[0].matchField,'game_id');
  view.controller.destroy();
});

await test('Chain view authors independent stages, maps typed inputs, reorders and persists only Chain YAML',async()=>{
  const items=[...initial,{id:'eligible',name:'Eligible games',type:'filter',source:'games',filters:[{field:'min_players',operator:'lte',context:'players'}]}];
  const view=await setup({items});const panel=()=>view.byId('loom-chain-panel');
  const buttonIn=async(label)=>{const b=[...panel().querySelectorAll('button')].find(n=>n.textContent===label||n.getAttribute('aria-label')===label);assert.ok(b,label);await b.fire('click');await settle();};
  const selectIn=async(label,value)=>{const s=[...panel().querySelectorAll('select')].find(n=>n.getAttribute('aria-label')===label);assert.ok(s,label);s.value=value;await s.fire('change');await settle();};
  await view.byId('loom-chains-toggle').fire('click');assert.equal(panel().hidden,false);await buttonIn('New Chain');await view.edit('chain-name','Game night','change');await buttonIn('Add input');assert.ok(panel().querySelector('dialog').open);await view.edit('new-chain-stage-name','Players','change');await buttonIn('Add stage');assert.equal(panel().querySelector('dialog'),null);const originalName=view.input('name').value;await buttonIn('Add saved Weave');await selectIn('Add saved Weave','eligible');await buttonIn('Add stage');assert.equal(view.input('name').value,originalName);await buttonIn('Configure Eligible games');assert.equal(view.input('name').value,originalName);assert.equal(panel().querySelector('.loom-chain-menu'),null);assert.ok(panel().querySelector('dialog').open);
  assert.match(panel().textContent,/players · number/);assert.match(panel().textContent,/connect every input/);
  await selectIn('Connect players','input.value');assert.match(panel().textContent,/Connections valid/);
  await buttonIn('Done');await buttonIn('Open Weave: Eligible games');assert.equal(view.input('name').value,'Eligible games');await view.edit('name','Eligible games for Chain');assert.equal(view.controller.isDirty(),true);await view.byId('loom-save').fire('click');await settle();
  assert.equal((await view.saved()).find(w=>w.id==='eligible').name,'Eligible games');
  const down=[...panel().querySelectorAll('button')].find(n=>n.getAttribute('aria-label')==='Move down: Players');assert.ok(down);await down.fire('click');await settle();assert.match(panel().textContent,/depends on a later stage/);
  await buttonIn('Save Chain');assert.deepEqual(view.knott.changes().map(c=>c.path),['fabric/weaves/chains.yaml']);
  const [chain]=parse(await view.knott.readFile('fabric/weaves/chains.yaml'));assert.equal(chain.name,'Game night');assert.equal(chain.stages[0].weave.name,'Eligible games for Chain');assert.deepEqual(chain.stages[0].connections.players,{stage:'input',port:'value'});assert.equal(chain.stages[1].id,'input');assert.equal(view.controller.isDirty(),false);assert.match([...panel().querySelectorAll('textarea')].find(n=>n.getAttribute('aria-label')==='Headless stage IDs').value,/Players: input/);
  const {createWeaveChain}=await import('../../fabric/weaves/chain.js');const context=await createWeaveChain({knott:view.knott,stages:chain.stages});context.setInput('input',{value:3});assert.ok((await context.run(chain.stages[0].id)).count>0);context.dispose();
  await view.byId('loom-chains-toggle').fire('click');await view.byId('loom-chains-toggle').fire('click');assert.match(panel().textContent,/Game night/);assert.equal(view.controller.isDirty(),false);view.controller.destroy();
});

await test('Chain authoring prevents incompatible connections and retains dirty form across refresh',async()=>{
  const view=await setup({items:[...initial,{id:'eligible',name:'Eligible games',type:'filter',source:'games',filters:[{field:'min_players',operator:'lte',context:'players'}]}]});const panel=()=>view.byId('loom-chain-panel');
  const click=async text=>{const node=[...panel().querySelectorAll('button')].find(n=>n.textContent===text||n.getAttribute('aria-label')===text);assert.ok(node,text);await node.fire('click');await settle();};
  const choose=async(label,value)=>{const node=[...panel().querySelectorAll('select')].find(n=>n.getAttribute('aria-label')===label);assert.ok(node,label);node.value=value;await node.fire('change');await settle();};
  await view.byId('loom-chains-toggle').fire('click');await click('New Chain');await click('Add input');await choose('Input type','text');await click('Add stage');await click('Add saved Weave');await choose('Add saved Weave','eligible');await click('Add stage');await click('Configure Eligible games');
  const connection=[...panel().querySelectorAll('select')].find(n=>n.getAttribute('aria-label')==='Connect players');assert.deepEqual(connection.children.map(n=>n.value),['']);assert.equal([...panel().querySelectorAll('button')].find(n=>n.textContent==='Save Chain').disabled,true);assert.deepEqual(view.knott.changes(),[]);
  await view.controller.refresh();assert.equal(view.controller.isDirty(),true);assert.match(panel().textContent,/Eligible games/);await click('Done');await view.byId('loom-chains-toggle').fire('click');assert.equal(view.controller.isDirty(),true);await view.byId('loom-chains-toggle').fire('click');await click('Discard Chain');assert.equal(view.controller.isDirty(),false);view.controller.destroy();
});

await test('Loom authors and previews a complete Record play Chain, then stages a record only in an explicit session',async()=>{
  const items=[...initial,{id:'eligible',name:'Eligible games',type:'filter',source:'games',filters:[{field:'min_players',operator:'lte',context:'players'},{field:'max_players',operator:'gte',context:'players'}]},{id:'draw',name:'Draw games',type:'randomiser',source:'games',resultCount:2},{id:'record-play',name:'Record play',type:'form',source:'plays',control:'button',mode:'create',buttonLabel:'Record play',values:{game_id:{context:'game'},date:{context:'day'},players:{context:'players'}}}];
  const v=await setup({items}),panel=()=>v.byId('loom-chain-panel'),preview=()=>v.byId('loom-chain-preview');
  const control=(host,label)=>[...host.querySelectorAll('input,select')].find(n=>n.getAttribute('aria-label')===label);
  const btn=(host,label)=>[...host.querySelectorAll('button')].find(n=>n.textContent===label||n.getAttribute('aria-label')===label);
  const click=async(host,label)=>{const b=btn(host,label);assert.ok(b,`Missing ${label}`);assert.equal(b.disabled,false,`${label} disabled`);await b.fire('click');await settle();};
  const change=async(host,label,value,event='change')=>{const n=control(host,label);assert.ok(n,label);assert.equal(n.disabled,false,label);n.value=value;await n.fire(event);await settle();};
  const check=async label=>{const n=[...panel().querySelectorAll('label')].find(n=>n.textContent===label)?.querySelector('input');assert.ok(n,label);n.checked=true;await n.fire('change');await settle();};
  const toggle=v.byId('loom-chains-toggle');assert.equal(toggle.querySelector('.icon').dataset.icon,'waypoints');assert.equal(toggle.parent.children[0],toggle);assert.equal(toggle.parent.parent.children[1].querySelector('select'),v.byId('loom-weave'));
  await toggle.fire('click');await click(panel(),'New Chain');await v.edit('chain-name','Record a play','change');await click(panel(),'Add input');await v.edit('new-chain-stage-name','Players','change');await click(panel(),'Add stage');await click(panel(),'Add input');await v.edit('new-chain-stage-name','Date played','change');await change(panel(),'Input type','date');await click(panel(),'Add stage');
  await click(panel(),'Add saved Weave');await change(panel(),'Add saved Weave','eligible');await click(panel(),'Add stage');await click(panel(),'Configure Eligible games');await change(panel(),'Connect players','input.value');await click(panel(),'Done');
  await click(panel(),'Add saved Weave');await change(panel(),'Add saved Weave','draw');await click(panel(),'Add stage');await click(panel(),'Configure Draw games');await check('Connect collection output');await change(panel(),'Connect collection','eligible-games.records');await click(panel(),'Done');
  await click(panel(),'Add selection');await v.edit('new-chain-stage-name','Choose game','change');await change(panel(),'Selection String','games');await click(panel(),'Add stage');await click(panel(),'Configure Choose game');await change(panel(),'Connect collection','draw-games.records');await click(panel(),'Done');
  await click(panel(),'Add saved Weave');await change(panel(),'Add saved Weave','record-play');await click(panel(),'Add stage');await click(panel(),'Configure Record play');await change(panel(),'Connect game','selection.id');await change(panel(),'Connect day','input-2.value');await change(panel(),'Connect players','input.value');await click(panel(),'Done');assert.match(panel().textContent,/Connections valid/);
  await click(panel(),'Save Chain');assert.deepEqual(v.knott.changes().map(c=>c.path),['fabric/weaves/chains.yaml']);
  await v.byId('loom-preview-chain').fire('click');await settle();assert.equal(preview().hidden,false);assert.equal(v.host.querySelector('.loom-weave-preview').hidden,true);assert.equal(btn(panel(),'Configure Players').disabled,false);assert.ok(!btn(panel(),'Preview Chain'));assert.match(preview().textContent,/Test session/);
  const runStage=async(name,button)=>{const card=[...preview().querySelectorAll('.loom-chain-run-stage')].find(c=>c.querySelector('h3').textContent===name);assert.ok(card,name);await click(card,button);};
  async function fill(){await change(preview(),'Players','5','input');await change(preview(),'Date played','2026-12-26','input');await runStage('Eligible games','Run');await runStage('Draw games','Draw');const selection=control(preview(),'Choose game');assert.equal(selection.children.length,3);assert.ok([...selection.children].slice(1).every(n=>['carcassonne','codenames','wingspan'].includes(n.value)));const id=selection.children[1].value;await change(preview(),'Choose game',id);return id;}
  await fill();await runStage('Record play','Test Action');assert.match(preview().textContent,/Validated · not saved/);assert.deepEqual(v.knott.changes().map(c=>c.path),['fabric/weaves/chains.yaml']);
  await change(preview(),'Chain execution mode','stage');const game=await fill();confirmation=false;await runStage('Record play','Record play');assert.equal((await v.knott.get('plays')).length,3);confirmation=true;await runStage('Record play','Record play');assert.match(preview().textContent,/Record staged/);const plays=await v.knott.get('plays');assert.equal(plays.length,4);assert.ok(plays.some(p=>p.game_id===game&&p.date==='2026-12-26'&&p.players===5));assert.ok(btn(preview(),'Record play').disabled);assert.equal(v.knott.changes().length,2);
  await v.byId('loom-preview-weave').fire('click');await settle();assert.equal(preview().hidden,true);assert.equal(v.host.querySelector('.loom-weave-preview').hidden,false);v.controller.destroy();
});

await test('Condition removal is visible at the card head and persists',async()=>{const v=await setup();await v.click('Add condition');const card=v.host.querySelector('.loom-rule');assert.equal(card.children[0].className,'loom-rule-head');const remove=card.querySelector('button');assert.equal(remove.textContent,'');assert.equal(remove.getAttribute('aria-label'),'Remove condition');assert.equal(remove.querySelector('.icon').dataset.icon,'trash');await remove.fire('click');await settle();assert.equal(v.host.querySelectorAll('.loom-rule').length,1);await v.click('Save');assert.equal((await v.saved())[0].filters.length,1);v.controller.destroy();});
await test('Cancelled stage creation leaves the Chain overview untouched',async()=>{const v=await setup();const click=async text=>{await [...v.host.querySelectorAll('button')].find(b=>b.textContent===text).fire('click');await settle();};await v.byId('loom-chains-toggle').fire('click');await click('New Chain');await click('Add input');await v.edit('new-chain-stage-name','Cancelled stage','change');assert.equal(v.host.querySelectorAll('.loom-chain-row').length,0);await click('Cancel');assert.equal(v.host.querySelector('dialog'),null);assert.equal(v.host.querySelectorAll('.loom-chain-row').length,0);v.controller.destroy();});

await test('Adaptive Loom hides panes without discarding unsaved Weave edits and restores the last local layout',async()=>{
  const storage=new Map(),previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}});
  let v;
  try{
    v=await setup();const chain=v.byId('loom-chains-toggle'),weave=v.byId('loom-weaves-toggle'),preview=v.byId('loom-preview-toggle'),body=v.host.querySelector('.loom-body');
    assert.equal(body.dataset.panelCount,'2');assert.match(body.style.values['--loom-grid'],/60fr.*40fr/);
    await v.edit('name','Unfinished Weave');assert.equal(v.controller.isDirty(),true);confirmation=false;
    await weave.fire('click');assert.equal(v.byId('loom-config').hidden,true);assert.equal(v.input('name').value,'Unfinished Weave');assert.equal(v.controller.isDirty(),true);assert.equal(preview.disabled,true);
    await chain.fire('click');await preview.fire('click');assert.equal(body.dataset.panelCount,'1');assert.equal(chain.disabled,true);assert.equal(v.byId('loom-test').hidden,true);
    await weave.fire('click');assert.equal(v.input('name').value,'Unfinished Weave');assert.equal(v.controller.isDirty(),true);assert.match(body.style.values['--loom-grid'],/40fr.*60fr/);
    const handle=[...body.querySelectorAll('.loom-resize')].find(n=>!n.hidden);assert.equal(handle.getAttribute('role'),'separator');body.getBoundingClientRect=()=>({width:1000});
    await handle.fire('keydown',{key:'ArrowRight'});assert.match(body.style.values['--loom-grid'],/42fr.*58fr/);
    await handle.fire('pointerdown',{button:0,pointerId:1,clientX:400});await handle.fire('pointermove',{pointerId:1,clientX:480});await handle.fire('pointerup',{pointerId:1});assert.ok(Number(handle.getAttribute('aria-valuenow'))>42);
    const resized=body.style.values['--loom-grid'];v.controller.destroy();v.controller=await mountLoom({host:v.host,knott:v.knott});assert.equal(v.byId('loom-test').hidden,true);assert.equal(v.byId('loom-chain-panel').hidden,false);assert.equal(v.host.querySelector('.loom-body').style.values['--loom-grid'],resized);assert.deepEqual(v.knott.changes(),[]);
  }finally{v?.controller.destroy();if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;confirmation=true;}
});
await test('Adaptive Loom preserves the selected stage and Chain execution session across region toggles',async()=>{
  const items=[...initial,{id:'eligible',name:'Eligible games',type:'filter',source:'games',filters:[{field:'min_players',operator:'lte',context:'players'}]}];const v=await setup({items}),panel=()=>v.byId('loom-chain-panel');
  const btn=(host,label)=>[...host.querySelectorAll('button')].find(n=>n.textContent===label||n.getAttribute('aria-label')===label);
  const click=async(host,label)=>{const b=btn(host,label);assert.ok(b,label);assert.equal(b.disabled,false,label);await b.fire('click');await settle();};
  const select=async(label,value)=>{const s=[...panel().querySelectorAll('select')].find(n=>n.getAttribute('aria-label')===label);s.value=value;await s.fire('change');await settle();};
  await v.byId('loom-chains-toggle').fire('click');await click(panel(),'New Chain');await click(panel(),'Add input');await v.edit('new-chain-stage-name','Players','change');await click(panel(),'Add stage');await click(panel(),'Add saved Weave');await select('Add saved Weave','eligible');await click(panel(),'Add stage');await click(panel(),'Configure Eligible games');await select('Connect players','input.value');await click(panel(),'Done');await click(panel(),'Open Weave: Eligible games');
  await v.edit('name','Edited stage');confirmation=false;await v.byId('loom-chains-toggle').fire('click');assert.equal(panel().hidden,true);assert.equal(v.input('name').value,'Edited stage');assert.equal(v.controller.isDirty(),true);await v.byId('loom-chains-toggle').fire('click');assert.equal(v.input('name').value,'Edited stage');await v.byId('loom-save').fire('click');await settle();await click(panel(),'Save Chain');
  await v.byId('loom-preview-toggle').fire('click');assert.equal(v.byId('loom-test').hidden,true);await v.byId('loom-preview-toggle').fire('click');await v.byId('loom-preview-chain').fire('click');await settle();assert.equal(v.byId('loom-test').hidden,false);const preview=v.byId('loom-chain-preview');const input=[...preview.querySelectorAll('input')].find(n=>n.getAttribute('aria-label')==='Players');input.value='3';await input.fire('input');await settle();const run=[...preview.querySelectorAll('button')].find(n=>n.textContent==='Run');await run.fire('click');await settle();const before=preview.textContent;
  await v.byId('loom-preview-weave').fire('click');await settle();assert.equal(preview.hidden,true);await v.byId('loom-preview-chain').fire('click');await settle();assert.equal(preview.hidden,false);assert.equal(preview.textContent,before);assert.equal([...preview.querySelectorAll('input')].find(n=>n.getAttribute('aria-label')==='Players'),input);
  await v.byId('loom-preview-toggle').fire('click');await v.byId('loom-chains-toggle').fire('click');await v.byId('loom-preview-toggle').fire('click');assert.equal(preview.hidden,false);assert.equal(preview.textContent,before);assert.equal([...preview.querySelectorAll('input')].find(n=>n.getAttribute('aria-label')==='Players').value,'3');assert.equal(v.controller.isDirty(),false);v.controller.destroy();confirmation=true;
});

await test('Standard published Chain has no diagnostic mode or mappings; explicit confirmation stages a record',async()=>{
  const {mountSavedChain}=await import('../../fabric/weaves/chain-embed.js');const {saveChain}=await import('../workbench/loom-chains.js');
  const view=await setup(),k=view.knott;
  const input=(id,name,type,source)=>({id,name,kind:'input',outputs:{value:source?{type,source}:{type}},connections:{}});
  const chain={id:'direct-play',name:'Direct play',stages:[input('game','Game','reference','games'),input('players','Players','number'),input('day','Date','date'),{id:'save',name:'Record play',kind:'action',weave:{type:'form',source:'plays',control:'button',mode:'create',buttonLabel:'Record play',values:{game_id:{context:'game'},date:{context:'day'},players:{context:'players'}}},connections:{game:{stage:'game',port:'value'},players:{stage:'players',port:'value'},day:{stage:'day',port:'value'}}}]};
  await saveChain(k,chain,null);const host=new Element('section');host.setAttribute('data-knott-chain','direct-play');
  const dispose=await mountSavedChain(host,{knott:k,writer:k});assert.ok(host.querySelector('.knott-chain-standard'));
  assert.ok(!host.textContent.includes('Test without saving'));assert.ok(!host.textContent.includes('Staging session'));assert.ok(!host.querySelector('.loom-chain-mapped-values'));assert.equal((await k.get('plays')).length,3);
  async function fill(){for(const [label,v,event] of [['Game','azul','change'],['Players','3','input'],['Date','2026-12-26','input']]){const n=[...host.querySelectorAll('input,select')].find(n=>n.getAttribute('aria-label')===label);assert.ok(n,label);n.value=v;await n.fire(event);}await settle();}
  await fill();const action=()=>[...host.querySelectorAll('button')].find(n=>n.textContent==='Record play');assert.equal(action().disabled,false);
  confirmation=false;await action().fire('click');assert.equal((await k.get('plays')).length,3);
  confirmation=true;await action().fire('click');await settle();assert.equal((await k.get('plays')).length,4);assert.match(host.textContent,/Record saved locally/);assert.equal(action().disabled,true);dispose();
  const noWrite=await mountSavedChain(host,{knott:k,writer:k,initialMode:'test'});await fill();assert.equal(action().disabled,true);assert.equal((await k.get('plays')).length,4);assert.match(host.textContent,/Recording unavailable/);noWrite();
  const readOnly=await mountSavedChain(host,{knott:k});await fill();assert.equal(action().disabled,true);readOnly();view.controller.destroy();
});

await test('Preview type is in the preview header and missing Chain or Weave has an explicit empty state',async()=>{
  const v=await setup({items:[]});const chain=v.byId('loom-preview-chain'),weave=v.byId('loom-preview-weave');
  assert.equal(weave.getAttribute('aria-pressed'),'true');assert.match(v.byId('loom-preview').textContent,/No Weave selected/);assert.ok(v.byId('loom-test').querySelector('.loom-preview-switch'));assert.equal(v.byId('loom-chains-toggle').getAttribute('aria-pressed'),'false');
  await chain.fire('click');await settle();assert.equal(chain.getAttribute('aria-pressed'),'true');assert.match(v.byId('loom-chain-preview').textContent,/No Chain selected/);assert.equal(v.byId('loom-chain-panel').hidden,true);
  await weave.fire('click');await settle();assert.equal(weave.getAttribute('aria-pressed'),'true');assert.match(v.byId('loom-preview').textContent,/No Weave selected/);v.controller.destroy();
});

await test('Mobile Loom switches exclusively, preserves dirty forms and restores the independent desktop arrangement',async()=>{
  const previousMedia=Object.getOwnPropertyDescriptor(globalThis,'matchMedia'),previousStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const listeners=new Set(),data=new Map(),media={matches:false,addEventListener(type,fn){assert.equal(type,'change');listeners.add(fn);},removeEventListener(type,fn){listeners.delete(fn);}};
  Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:query=>{assert.equal(query,'(max-width: 900px)');return media;}});
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}});
  let v;
  const resize=async value=>{media.matches=value;for(const fn of listeners)fn({matches:value});await settle();};
  try{
    v=await setup();const body=v.host.querySelector('.loom-body'),select=async key=>{await v.byId(`loom-${key}-toggle`).fire('click');await settle();},ids={chains:'loom-chain-panel',weaves:'loom-config',preview:'loom-test'};
    const assertSingle=key=>{assert.equal(body.dataset.panelCount,'1');assert.equal(body.dataset.layout,'single');for(const k of Object.keys(ids)){assert.equal(v.byId(ids[k]).hidden,k!==key);assert.equal(v.byId(`loom-${k}-toggle`).getAttribute('aria-pressed'),String(k===key));}assert.ok([...body.querySelectorAll('.loom-resize')].every(n=>n.hidden&&n.tabIndex===-1));};
    await select('chains');assert.equal(body.dataset.panelCount,'3');body.getBoundingClientRect=()=>({width:1200});const handle=[...body.querySelectorAll('.loom-resize')].find(n=>!n.hidden);await handle.fire('keydown',{key:'ArrowRight'});const desktop=body.style.values['--loom-grid'];
    await v.edit('name','Unsaved mobile edit');const input=v.input('name');confirmation=false;
    await resize(true);assertSingle('weaves');await select('chains');assertSingle('chains');assert.equal(v.byId('loom-save').hidden,true);assert.equal(v.byId('loom-discard').hidden,true);assert.equal(v.byId('loom-weave').parent.hidden,true);
    await select('chains');assertSingle('chains');await select('preview');assertSingle('preview');assert.equal(v.controller.isDirty(),true);await select('weaves');assertSingle('weaves');assert.equal(v.input('name'),input);assert.equal(input.value,'Unsaved mobile edit');assert.equal(v.byId('loom-save').hidden,false);assert.equal(v.byId('loom-discard').hidden,false);
    await select('preview');await resize(false);assert.equal(body.dataset.panelCount,'3');assert.equal(body.style.values['--loom-grid'],desktop);assert.equal(v.input('name'),input);await resize(true);assertSingle('preview');assert.equal(v.controller.isDirty(),true);assert.deepEqual(v.knott.changes(),[]);
    v.controller.destroy();assert.equal(listeners.size,0);v.controller=await mountLoom({host:v.host,knott:v.knott});assert.equal(v.byId('loom-test').hidden,false);assert.equal(v.host.querySelector('.loom-body').dataset.panelCount,'1');assert.equal(v.byId('loom-config').hidden,true);assert.equal(v.byId('loom-chain-panel').hidden,true);
  }finally{v?.controller.destroy();for(const [name,descriptor] of [['matchMedia',previousMedia],['localStorage',previousStorage]]){if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];}confirmation=true;}
});

await test('Mobile Open Weave selects its editor and Chain preview retains its input and output across switches',async()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'matchMedia');Object.defineProperty(globalThis,'matchMedia',{configurable:true,value:()=>({matches:true,addEventListener(){},removeEventListener(){}})});let v;
  try{
    const items=[...initial,{id:'eligible',name:'Eligible games',type:'filter',source:'games',filters:[{field:'min_players',operator:'lte',context:'players'}]}];v=await setup({items});const panel=()=>v.byId('loom-chain-panel');
    const click=async(host,label)=>{const b=[...host.querySelectorAll('button')].find(n=>n.textContent===label||n.getAttribute('aria-label')===label);assert.ok(b,label);assert.equal(b.disabled,false,label);await b.fire('click');await settle();};
    const select=async(label,value)=>{const s=[...panel().querySelectorAll('select')].find(n=>n.getAttribute('aria-label')===label);assert.ok(s,label);s.value=value;await s.fire('change');await settle();};
    await v.byId('loom-chains-toggle').fire('click');await click(panel(),'New Chain');await click(panel(),'Add input');await v.edit('new-chain-stage-name','Players','change');await click(panel(),'Add stage');await click(panel(),'Add saved Weave');await select('Add saved Weave','eligible');await click(panel(),'Add stage');await click(panel(),'Configure Eligible games');await select('Connect players','input.value');await click(panel(),'Done');await click(panel(),'Open Weave: Eligible games');
    assert.equal(panel().hidden,true);assert.equal(v.byId('loom-config').hidden,false);assert.equal(v.byId('loom-test').hidden,true);await v.edit('name','Edited mobile stage');await v.byId('loom-chains-toggle').fire('click');assert.equal(v.byId('loom-config').hidden,true);assert.equal(v.input('name').value,'Edited mobile stage');await v.byId('loom-weaves-toggle').fire('click');await v.byId('loom-save').fire('click');await settle();await v.byId('loom-chains-toggle').fire('click');await click(panel(),'Save Chain');
    await v.byId('loom-preview-toggle').fire('click');await v.byId('loom-preview-chain').fire('click');await settle();const preview=v.byId('loom-chain-preview');const input=[...preview.querySelectorAll('input')].find(n=>n.getAttribute('aria-label')==='Players');assert.ok(input);input.value='3';await input.fire('input');await settle();await click(preview,'Run');const before=preview.textContent;
    await v.byId('loom-chains-toggle').fire('click');assert.equal(v.byId('loom-test').hidden,true);await v.byId('loom-weaves-toggle').fire('click');await v.byId('loom-preview-toggle').fire('click');await settle();assert.equal(v.byId('loom-config').hidden,true);assert.equal(panel().hidden,true);assert.equal(v.byId('loom-test').hidden,false);assert.equal(preview.textContent,before);assert.equal([...preview.querySelectorAll('input')].find(n=>n.getAttribute('aria-label')==='Players'),input);assert.equal(input.value,'3');assert.equal(v.controller.isDirty(),false);
  }finally{v?.controller.destroy();if(previous)Object.defineProperty(globalThis,'matchMedia',previous);else delete globalThis.matchMedia;}
});

await test('Aggregate editor saves a typed calculation separately from chart presentation, and previews without writes', async()=>{
  const view=await setup();await view.click('New weave');await view.edit('name','Play statistics');await view.edit('type','aggregate','change');await view.edit('source','plays','change');
  await view.edit('aggregateOperation','mean','change');await view.edit('aggregateField','players','change');await view.edit('aggregateGroup','game_id','change');
  assert.equal(view.input('aggregateChart').value,'bar');assert.ok(view.host.querySelector('.knott-aggregate-bars'));assert.match(view.host.querySelector('.knott-aggregate-bars').textContent,/Azul2.5/);
  assert.deepEqual(view.knott.changes(),[]);await view.edit('aggregateChart','table','change');assert.ok(view.host.querySelector('.knott-aggregate-table'));await view.click('Save');
  const item=(await view.saved()).find(w=>w.name==='Play statistics');assert.deepEqual(item.aggregate,{operation:'mean',field:'players',groupBy:'game_id'});assert.equal(item.chart,'table');
  await view.edit('aggregateGroup','date','change');await view.edit('aggregateChart','line','change');assert.equal(view.input('aggregateOrder').value,'group-asc');assert.ok(view.host.querySelector('.knott-aggregate-line'));view.controller.destroy();
});

await test('Loom saves an Aggregate Thread and calendar interval, then clears the interval on changing grouping Field',async()=>{
 const view=await setup({items:[{id:'history-count',name:'History counter',type:'counter',source:'plays',fromThread:'history'},{id:'monthly',name:'Monthly plays',type:'aggregate',source:'plays',aggregate:{operation:'count',groupBy:'date'},chart:'bar'}]});
 await view.edit('weave','monthly','change');
 await view.edit('aggregateInterval','month','change');await view.edit('fromThread-choice','history','change');
 assert.equal(view.input('fromThread').value,'history');assert.match(view.host.querySelector('.knott-aggregate-bars').textContent,/2026-09/);assert.deepEqual(view.knott.changes(),[]);
 await view.click('Save');const item=(await view.saved()).find(w=>w.id==='monthly');assert.equal(item.aggregate.interval,'month');assert.equal(item.fromThread,'history');
 await view.edit('aggregateGroup','players','change');assert.equal(view.input('aggregateInterval'),undefined);await view.click('Save');assert.equal((await view.saved()).find(w=>w.id==='monthly').aggregate.interval,undefined);view.controller.destroy();
});

await test('Loom authors relational aggregates using related schema fields and coverage',async()=>{
 const view=await setup({relation:true});await view.click('New weave');await view.edit('name','Collection coverage');await view.edit('type','aggregate','change');await view.edit('source','games','change');await view.edit('aggregateRelation','play_records','change');assert.match(view.host.querySelector('.knott-aggregate-bars').textContent,/Azul2/);assert.match(view.host.querySelector('.knott-aggregate-bars').textContent,/Cascadia0/);
 await view.edit('aggregateOperation','mean','change');await view.edit('aggregateField','players','change');assert.match(view.host.querySelector('.knott-aggregate-bars').textContent,/Azul2.5/);
 await view.edit('aggregateRelationMode','coverage','change');assert.ok(view.host.querySelector('.knott-aggregate-donut'));assert.deepEqual(view.knott.changes(),[]);await view.click('Save');const item=(await view.saved()).find(w=>w.name==='Collection coverage');assert.deepEqual(item.aggregate,{operation:'count',relation:'play_records',relationMode:'coverage'});assert.equal(item.chart,'donut');view.controller.destroy();
});

await test('Grouped Weave picker retains IDs without a redundant toolbar icon',async()=>{
  const v=await setup({items:[...initial,{id:'other-count',name:'Another count',type:'counter',source:'games'}]});
  const picker=v.byId('loom-weave');const groups=Array.from(picker.querySelectorAll('optgroup'));
  assert.deepEqual(groups.map(g=>g.label),['Counter','Randomiser']);
  assert.deepEqual(Array.from(groups[0].querySelectorAll('option')).map(o=>o.value),['other-count','game-count']);
  assert.equal(v.host.querySelector('.loom-selected-kind'),null);assert.equal(v.host.querySelector('.loom-weave-head')?.querySelector('h2')?.textContent,'Weaves');
  await v.edit('weave','other-count','change');assert.equal(v.byId('loom-weave').value,'other-count');
  assert.equal(v.host.querySelector('.loom-selected-kind'),null);assert.equal(v.controller.isDirty(),false);v.controller.destroy();
});


await test('Basic Loom retains advanced definitions, previews and existing known connections',async()=>{
  let level='basic';
  const aggregate={id:'stats',name:'Play statistics',type:'aggregate',source:'plays',aggregate:{operation:'mean',field:'players',groupBy:'game_id'},chart:'bar',custom:{keep:true}};
  const context={id:'page-input',name:'Page input',type:'filter',source:'games',filters:[{field:'min_players',operator:'lte',context:'players'}]};
  const items=[...initial,{id:'linked',name:'Linked counter',type:'counter',source:'games',fromThread:'shelf'},aggregate,context];
  const v=await setup({items,getAuthoringLevel:()=>level});
  try{
    assert.equal(v.byId('loom-chains-toggle').hidden,true);assert.equal(v.byId('loom-chain-panel').hidden,true);assert.ok(hidden(v.byId('loom-preview-chain')));
    assert.deepEqual(v.input('type').children.map(n=>n.value),['randomiser','filter','counter','form','filter-controls']);
    assert.ok(hidden(v.byId('loom-code-toggle')));assert.equal(v.byId('loom-copy').disabled,false);
    assert.equal(v.input('rule-0-source'),undefined);
    await v.edit('weave','stats','change');assert.equal(v.input('aggregateOperation'),undefined);assert.equal(v.byId('loom-save').disabled,true);assert.equal(v.byId('loom-delete').disabled,true);assert.ok(v.host.querySelector('.knott-aggregate-bars'));assert.match(v.byId('loom-config').textContent,/Switch to Advanced/);
    assert.equal(await v.controller.save(),false);assert.deepEqual(v.knott.changes(),[]);
    await v.edit('weave','page-input','change');assert.equal(v.input('type'),undefined);assert.ok(v.input('preview-players'));assert.equal(await v.controller.save(),false);
    await v.edit('weave','linked','change');assert.equal(v.input('fromThread-choice').value,'shelf');assert.equal(v.input('fromThread'),undefined);
    await v.edit('name','Renamed counter');await v.click('Save');const saved=await v.saved();assert.deepEqual(saved.find(w=>w.id==='stats'),aggregate);assert.deepEqual(saved.find(w=>w.id==='page-input'),context);assert.equal(saved.find(w=>w.id==='linked').fromThread,'shelf');
    await v.edit('weave','stats','change');level='advanced';await v.controller.setActive(true);await settle();assert.equal(v.input('aggregateOperation').value,'mean');assert.equal(v.byId('loom-chains-toggle').hidden,false);
  }finally{v.controller.destroy();}
});

await test('Basic Loom keeps common Input and Filter creation usable without page-value configuration',async()=>{
  const v=await setup({getAuthoringLevel:()=> 'basic'});
  try{
    await v.click('New weave');await v.edit('name','Simple Filter');await v.edit('type','filter-controls','change');assert.ok(v.input('thread'));assert.equal(v.input('thread').value,'games-view');
    await v.edit('type','form','change');await v.edit('source','plays','change');assert.equal(v.input('targetFromPage'),undefined);
    assert.ok(v.input('value-source-players'));assert.ok(!v.input('value-source-players').children.some(n=>n.value==='context'));
    assert.equal(v.controller.isDirty(),true);assert.deepEqual(v.knott.changes(),[]);
  }finally{v.controller.destroy();}
});

await test('Switching experience preserves unfinished Weaves and Chains, then restores the independent Advanced layout',async()=>{
  let level='advanced';const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');const store=new Map();Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}});
  const v=await setup({getAuthoringLevel:()=>level});
  try{
    await v.byId('loom-chains-toggle').fire('click');await settle();assert.equal(v.host.querySelector('.loom-body').dataset.panelCount,'3');
    await v.edit('name','Unfinished weave');const name=v.input('name');await v.controller.setActive(false);level='basic';await v.controller.setActive(true);await settle();assert.equal(v.input('name'),name);assert.equal(name.value,'Unfinished weave');assert.equal(v.byId('loom-chains-toggle').hidden,false);assert.deepEqual(v.knott.changes(),[]);
    await v.click('Discard');await settle();assert.equal(v.byId('loom-chains-toggle').hidden,true);assert.equal(v.host.querySelector('.loom-body').dataset.panelCount,'2');assert.equal(v.controller.isDirty(),false);
    level='advanced';await v.controller.setActive(true);await settle();assert.equal(v.host.querySelector('.loom-body').dataset.panelCount,'3');
    await v.click('New Chain');await v.edit('chain-name','Unfinished chain','change');level='basic';await v.controller.setActive(true);await settle();assert.equal(v.byId('loom-chains-toggle').hidden,false);assert.equal(v.input('chain-name').value,'Unfinished chain');assert.equal(v.controller.isDirty(),true);
    await v.click('Discard Chain');await settle();assert.equal(v.byId('loom-chains-toggle').hidden,true);assert.deepEqual(v.knott.changes(),[]);assert.equal(v.controller.isDirty(),false);
  }finally{v.controller.destroy();if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;}
});

await test('Loom authors a Watcher and simulates it without writes; placed Watcher requires explicit activation',async()=>{
  const {mountSavedChain}=await import('../../fabric/weaves/chain-embed.js');
  const items=[...initial,{id:'follow-up',name:'Follow up',type:'form',source:'plays',control:'button',values:{game_id:{context:'game'},date:'2026-12-31',players:2}}];
  const v=await setup({items}),panel=()=>v.byId('loom-chain-panel'),preview=()=>v.byId('loom-chain-preview');
  const btn=(host,label)=>[...host.querySelectorAll('button')].find(n=>n.textContent===label||n.getAttribute('aria-label')===label);
  const click=async(host,label)=>{const b=btn(host,label);assert.ok(b,label);assert.equal(b.disabled,false,label);await b.fire('click');await settle();};
  const choose=async(host,label,value)=>{const n=[...host.querySelectorAll('select,input')].find(n=>n.getAttribute('aria-label')===label);assert.ok(n,label);n.value=String(value);await n.fire('change');await settle();};
  try{
    await v.byId('loom-chains-toggle').fire('click');await click(panel(),'New Chain');await click(panel(),'Add Watcher');await choose(panel(),'Watch String','plays');await click(panel(),'Add stage');await click(panel(),'Configure Watcher');await choose(panel(),'Watch event','created');await choose(panel(),'Output value','game_id');await choose(panel(),'Condition Field','players');await choose(panel(),'Comparison','gte');await choose(panel(),'Condition value','2');await click(panel(),'Done');
    await click(panel(),'Add saved Weave');await choose(panel(),'Add saved Weave','follow-up');await click(panel(),'Add stage');await click(panel(),'Configure Follow up');await choose(panel(),'Connect game','watcher.value');await click(panel(),'Done');assert.match(panel().textContent,/Connections valid/);await click(panel(),'Save Chain');
    const [c]=parse(await v.knott.readFile('fabric/weaves/chains.yaml'));assert.equal(c.stages[0].kind,'watcher');assert.deepEqual(c.stages[0].weave.filters,[{field:'players',operator:'gte',value:2}]);
    await v.byId('loom-preview-chain').fire('click');await settle();const rows=await v.knott.get('plays'),matching=rows.find(r=>r.players>=2);assert.ok(matching);await choose(preview(),'Sample Knot',matching.id);await click(preview(),'Test event');assert.match(preview().textContent,/Validated 1 Action/);assert.equal((await v.knott.get('plays')).length,3);
    const host=new Element('section');host.setAttribute('data-knott-chain',c.id);const dispose=await mountSavedChain(host,{knott:v.knott,writer:v.knott});
    confirmation=false;await click(host,'Enable Watcher');assert.match(host.textContent,/Not watching/);confirmation=true;await click(host,'Enable Watcher');assert.match(host.textContent,/Watching this session/);
    await v.knott.add('plays',{id:'watcher-ui-example',game_id:'azul',date:'2026-12-31',players:3});for(let i=0;i<25&&!host.textContent.includes('created · completed');i++)await settle();assert.match(host.textContent,/created · completed/);assert.equal((await v.knott.get('plays')).length,5);await click(host,'Stop Watcher');await v.knott.add('plays',{id:'watcher-ui-disabled',game_id:'azul',date:'2026-12-31',players:3});await settle();assert.equal((await v.knott.get('plays')).length,6);dispose();
  }finally{confirmation=true;v.controller.destroy();}
});
