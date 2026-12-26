// Actual theme controller + Knott/Input integration with test-owned data and DOM.
// These tests do not establish browser layout or fetch external cover images.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createKnott} from '../core/knott.js?v=0.6.0-rc.5';
import {parse, stringify} from '../core/yaml.js';
import {mountBoardgames} from '../../fabric/themes/boardgames/assets/app.js';
import {mountBoardgames as mountFromStableEntry} from '../../fabric/themes/boardgames/app.js';
import {boardgameDocument} from './boardgames-dom.js';

const base = new URL('https://boardgames.test/renamed-fork/');
const fixture = new URL('./fixtures/project/', import.meta.url);
const options = {title: 'Test shelf.', games: 'games', plays: 'plays', recentPlays: 5, weaves: {picker: 'test-picker', played: 'test-played'}};
const games = [
  {id: 'azul', slug: 'blue-tiles', title: 'Azul', min_players: 2, max_players: 4, categories: ['Abstract', 'Strategy'], available: true, image: 'https://covers.test/azul.jpg', notes: '<script>not markup</script>'},
  {id: 'root', title: 'Root', min_players: 2, max_players: 4, categories: ['Strategy'], available: false, image: 'javascript:alert(1)', notes: ''},
  {id: 'solo', title: 'Solo', min_players: 1, max_players: 1, categories: ['Solo'], available: true, notes: ''},
  {id: 'spare', entryOnly: true, title: 'Spare', min_players: 2, max_players: 4, categories: ['Strategy'], available: true, image: 'fabric/media/missing.jpg', notes: ''},
  {id: 'unknown', title: 'Unknown range', max_players: 4, categories: ['Strategy'], available: true, notes: ''}
];
const plays = [
  {id: 'one', game_id: 'azul', date: '2000-01-01'},
  {id: 'two', game_id: 'root', date: '2000-01-02'},
  {id: 'three', game_id: 'azul', date: '2000-01-03'}
];
const weaves = [
  {id: 'test-picker', name: 'Pick from saved rules', type: 'randomiser', source: 'games', display: 'title', selectedIds: ['azul', 'root'], filters: [{field: 'available', operator: 'eq', value: true}], buttonLabel: 'Choose tonight'},
  {id: 'test-played', name: 'Record a play', type: 'form', source: 'plays', control: 'button', mode: 'create', buttonLabel: 'Played', values: {game_id: {context: 'gameId'}, date: {preset: 'today'}}},
  {id: 'test-total', name: 'Recorded plays', type: 'counter', source: 'plays'}
];

async function project() {
  const names = ['knott.yaml', 'data/schemas/games.yaml', 'data/schemas/plays.yaml'];
  const files = new Map(await Promise.all(names.map(async name => [name, await readFile(new URL(name, fixture), 'utf8')])));
  const manifest = parse(files.get('knott.yaml'));
  manifest.strings.games.publish = {enabled: true, path: 'library'};
  files.set('knott.yaml', stringify(manifest));
  files.set('data/strings/games.yaml', stringify(games)); files.set('data/strings/plays.yaml', stringify(plays));
  files.set('fabric/weaves/saved.yaml', stringify(weaves));
  const values = new Map();
  const storage = {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key)};
  const fetcher = async url => {
    const path = new URL(url).pathname.slice(base.pathname.length), value = files.get(path);
    return {ok: value !== undefined, status: value === undefined ? 404 : 200, text: async () => value ?? ''};
  };
  const create = (extra = {}) => createKnott({base, storage, fetcher, ...extra});
  const store = create(); let subscriptions = 0;
  const client = {...store, subscribe(...args) { subscriptions++; const off = store.subscribe(...args); return () => { subscriptions--; off(); }; }};
  return {files, storage, create, client, subscriptions: () => subscriptions};
}

async function mount(t, {page = 'catalog', built = false, path, settings = options, extraWeave, prepare, prepareDocument} = {}) {
  const state = await project(); await prepare?.(state);
  const {doc, hooks} = boardgameDocument({page, built, extraWeave});
  prepareDocument?.(doc, hooks);
  const location = {href: new URL(path || 'fabric/themes/boardgames/', base).href};
  const dispose = await mountBoardgames({document: doc, location, base, client: state.client, options: structuredClone(settings), storage: state.storage});
  t.after(dispose);
  return {...state, doc, hooks, dispose};
}
async function until(predicate) {
  for (let i = 0; i < 100; i++) { if (predicate()) return; await new Promise(resolve => setImmediate(resolve)); }
  assert.fail('Theme state did not settle.');
}
const button = (node, label) => node.querySelectorAll('button').find(item => item.textContent === label);
const shelfNames = hooks => hooks.collection.querySelectorAll('.bg-card-title').map(node => node.textContent);
const tableNames = hooks => hooks.collection.querySelector('tbody').querySelectorAll('tr').map(row => row.children[0].textContent);
const logButton = (hooks, title) => hooks.collection.querySelectorAll('button').find(node => node.getAttribute('aria-label') === `Log a play of ${title}`);
async function chooseDrawnGame(hooks) {
  await hooks.pick.fire('click');
  const shortlist=hooks.pick.ownerDocument.querySelector('.bg-shortlist');
  assert.equal(shortlist.hidden,false);
  const choice=button(shortlist,'Choose');assert.ok(choice);await choice.fire('click');
}
async function change(hooks, name, value, event = 'input') {
  if (name === 'neglected') hooks[name].checked = value; else hooks[name].value = value;
  await hooks[name].fire(event);
}

test('the stable entry retains the controller and moved assets keep the original default project base', async t => {
  const state = await project(), {doc, hooks} = boardgameDocument();
  const expected = new URL('../../', import.meta.url), keys = [];
  const dispose = await mountFromStableEntry({document: doc, client: state.client, options,
    location: {href: expected.href}, storage: {getItem(key) { keys.push(key); return null; }}});
  t.after(dispose);
  assert.equal(hooks.home.href, expected.href);
  assert.ok(keys.includes(`knott:boardgames:appearance:${expected.href}`));
  assert.ok(keys.includes(`knott:boardgames:view:${expected.href}`));
  assert.deepEqual(shelfNames(hooks), ['Azul', 'Root', 'Solo', 'Spare', 'Unknown range']);
});

test('appearance mounts on catalogue and game pages without writing content or replacing a Played input', async t => {
  for (const page of ['catalog', 'detail']) {
    const state = await mount(t, {page, path: page === 'detail' ? 'fabric/themes/boardgames/knot.html?game=azul' : '',
      prepareDocument(doc, hooks) {
        const heading = doc.createElement('header'); heading.className = 'bg-heading';
        const workbench = doc.createElement('a'); workbench.setAttribute('data-bg-workbench', '');
        workbench.setAttribute('href', 'knott/'); workbench.textContent = 'Workbench';
        heading.append(hooks.title, workbench); hooks.page.prepend(heading);
      }
    });
    const {doc, hooks, client, storage} = state;
    if (page === 'catalog') await logButton(hooks, 'Azul').fire('click');
    await until(() => !!button(hooks.played, 'Played'));
    const input = button(hooks.played, 'Played'), menu = doc.querySelector('[data-bg-appearance]');
    const total = page === 'catalog' ? shelfNames(hooks) : hooks.stats.textContent;
    const workbench=doc.querySelector('[data-bg-workbench]');assert.equal(workbench.getAttribute('aria-label'),'Workbench');assert.equal(workbench.textContent,'');assert.ok(workbench.querySelector('svg'));assert.equal(workbench.getAttribute('href'),'knott/');
    assert.ok(menu); menu.open = true;
    await menu.querySelector('[data-bg-mode="light"]').fire('click');
    assert.equal(doc.documentElement.getAttribute('data-bg-mode'), 'light');
    assert.equal(storage.getItem(`knott:boardgames:appearance:${base.href}`), 'light');
    assert.equal(menu.open, false);
    assert.equal(button(hooks.played, 'Played'), input, 'Appearance leaves the mounted Input intact.');
    assert.deepEqual(page === 'catalog' ? shelfNames(hooks) : hooks.stats.textContent, total);
    assert.equal(client.changes().length, 0, 'A colour preference does not stage content.');
    state.dispose();
    assert.equal(doc.querySelector('[data-bg-appearance]'), null);
  }
});

test('shelf and table retain the same live filters, accessible headings and project-relative routes', async t => {
  const {hooks, doc, client} = await mount(t, {built: true, path: 'library/'});
  assert.equal(hooks.status.textContent, '');
  assert.deepEqual(shelfNames(hooks), ['Azul', 'Root', 'Solo', 'Spare', 'Unknown range']);
  assert.equal(hooks.catalog.hidden, false); assert.equal(hooks.static.hidden, true);
  const face = hooks.collection.querySelector('.bg-card-link');
  assert.equal(face.href, '/renamed-fork/library/blue-tiles/');
  assert.equal(hooks.collection.querySelectorAll('.bg-card-link')[3].tagName, 'DIV', 'Entry only is not linked.');
  await change(hooks, 'players', '3'); await change(hooks, 'category', 'Strategy', 'change');
  assert.deepEqual(shelfNames(hooks), ['Azul', 'Root', 'Spare']);
  await doc.querySelector('[data-bg-view="table"]').fire('click');
  assert.deepEqual(tableNames(hooks), ['Azul', 'Root', 'Spare']);
  assert.deepEqual(hooks.collection.querySelector('thead').querySelectorAll('th').map(node => node.textContent), ['Game', 'Players', 'Type', 'Plays', 'Last played', 'Status', 'Play']);
  assert.ok(hooks.collection.querySelector('thead').querySelectorAll('th').every(node => node.scope === 'col'));
  assert.equal(hooks.collection.querySelector('.bg-table-wrap').tabIndex, 0);
  assert.match(hooks.collection.querySelector('.bg-table-wrap').getAttribute('aria-label'), /scroll horizontally/);
  await change(hooks, 'search', 'azu'); assert.deepEqual(tableNames(hooks), ['Azul']);
  await doc.querySelector('[data-bg-view="shelf"]').fire('click'); assert.deepEqual(shelfNames(hooks), ['Azul']);
  assert.equal(doc.querySelector('[data-bg-view="shelf"]').getAttribute('aria-pressed'), 'true');
  await change(hooks, 'players', '2.5'); assert.match(hooks.collection.textContent, /No games match/);
  assert.equal(hooks.pick.disabled, true); assert.equal(client.changes().length, 0);
});

test('source links use the game ID preview while published links use clean slugs and Entry only stays plain', async t => {
  const {hooks, doc} = await mount(t);
  const links = hooks.collection.querySelectorAll('.bg-card-link');
  assert.equal(links[0].href, 'https://boardgames.test/renamed-fork/fabric/themes/boardgames/knot.html?game=azul');
  assert.equal(links[3].tagName, 'DIV');
  assert.equal(links[3].href, undefined);
  assert.equal(doc.title, 'Test shelf.');
  assert.equal(hooks.home.href, new URL('fabric/themes/boardgames/', base).href);
  const home = await mount(t, {path: 'index.html'});
  assert.equal(home.hooks.home.href, base.href, 'The source homepage keeps its own project-root Home link.');
});

test('source title is readable before data resolves and when the catalogue cannot load', async t => {
  const state = await project(), {doc, hooks} = boardgameDocument();
  doc.title = '<!--knott:title-->Old shelf<!--/knott:title-->';
  let rejectConfig;
  const config = new Promise((resolve, reject) => { rejectConfig = reject; });
  const loading = mountBoardgames({document: doc, location: {href: base.href}, base,
    client: {...state.client, config: () => config}, options, storage: state.storage});
  assert.equal(doc.title, 'Test shelf.');
  rejectConfig(new Error('Fixture loading failure'));
  const dispose = await loading; t.after(dispose);
  assert.equal(doc.title, 'Test shelf.');
  assert.match(hooks.status.textContent, /Fixture loading failure/);
});

test('compact shelf statistics and icon actions retain full accessible names and status information', async t => {
  const {hooks} = await mount(t);
  const cards = hooks.collection.querySelectorAll('.bg-card');
  for (const card of cards) {
    const title = card.querySelector('.bg-card-title');
    assert.equal(title.title, title.textContent);
    assert.equal(card.querySelector('.bg-cover-name').title, title.textContent);
    assert.equal(card.querySelector('.bg-card-link').getAttribute('aria-label'), title.textContent);
    assert.equal(card.querySelectorAll('.bg-card-meta').length, 1);
    const action = card.querySelector('.bg-log-play');
    assert.equal(action.getAttribute('aria-label'), `Log a play of ${title.textContent}`);
    assert.equal(action.title, action.getAttribute('aria-label'));
    assert.equal(action.textContent, '');
    assert.equal(action.querySelector('svg').getAttribute('aria-hidden'), 'true');
    for (const item of card.querySelectorAll('.bg-stat')) {
      assert.equal(item.getAttribute('role'), 'img');
      assert.ok(item.getAttribute('aria-label'));
      assert.equal(item.querySelector('svg').getAttribute('focusable'), 'false');
    }
  }
  const stats = cards[0].querySelectorAll('.bg-stat');
  assert.equal(stats[0].getAttribute('aria-label'), '2–4 players');
  assert.match(stats[1].getAttribute('aria-label'), /2 plays · Recent/);
  assert.equal(cards[0].querySelector('.bg-badge'), null, 'Shelf status is included in its count rather than another row.');
  assert.equal(cards[1].querySelector('.bg-card-availability').getAttribute('aria-label'), 'Unavailable');
  assert.match(cards[2].querySelector('[data-state="unplayed"]').getAttribute('aria-label'), /0 plays · Unplayed/);
  assert.doesNotMatch(cards[0].textContent, /Abstract|Strategy/);
});

test('clear selection disposes its Input without writing and restores focus to the invoking control', async t => {
  const {hooks, doc, client} = await mount(t);
  const trigger = logButton(hooks, 'Root');
  await trigger.fire('click'); await until(() => button(hooks.played, 'Played')?.disabled === false);
  const action = button(hooks.played, 'Played');
  await doc.querySelector('[data-bg-clear]').fire('click');
  assert.equal(hooks.selection.hidden, true); assert.equal(hooks.played.children.length, 0);
  assert.equal(doc.activeElement, trigger);
  await action.fire('click');
  assert.equal((await client.get('plays')).length, 3);
  await chooseDrawnGame(hooks); await until(() => button(hooks.played, 'Played')?.disabled === false);
  await doc.querySelector('[data-bg-clear]').fire('click');
  assert.equal(doc.activeElement, hooks.pick);
});

test('Filters reports active controls, closes on Escape or outside press, and preserves their values', async t => {
  const {hooks, doc} = await mount(t, {prepareDocument(doc, hooks) {
    const menu = doc.createElement('details'); menu.dataset.bgFilters = '';
    const summary = doc.createElement('summary'); summary.textContent = 'Filters';
    const count = doc.createElement('span'); count.dataset.bgFilterCount = ''; summary.append(count);
    menu.append(summary, hooks.players, hooks.category, hooks.neglected); hooks.catalog.append(menu);
  }});
  const menu = doc.querySelector('[data-bg-filters]'), summary = menu.querySelector('summary'), count = doc.querySelector('[data-bg-filter-count]');
  assert.equal(count.hidden, true);
  await change(hooks, 'players', '3'); await change(hooks, 'category', 'Strategy', 'change');
  assert.equal(count.textContent, '2'); assert.equal(count.hidden, false);
  assert.equal(summary.getAttribute('aria-label'), 'Filters, 2 active');
  menu.open = true;
  const event = await menu.fire('keydown', {key: 'Escape'});
  assert.equal(event.defaultPrevented, true); assert.equal(menu.open, false); assert.equal(doc.activeElement, summary);
  assert.equal(hooks.players.value, '3'); assert.equal(hooks.category.value, 'Strategy');
  menu.open = true;
  await doc.documentElement.fire('pointerdown', {target: hooks.players}); assert.equal(menu.open, true);
  await doc.documentElement.fire('pointerdown', {target: hooks.pick}); assert.equal(menu.open, false);
  assert.match(hooks['picker-status'].textContent, /eligible game/);
  await change(hooks, 'search', 'no such game');
  assert.doesNotMatch(hooks['picker-status'].className, /bg-sr-only/);
  assert.match(hooks['picker-status'].textContent, /No eligible games/);
});

test('cover images keep title fallbacks for missing, unsafe and failed loads', async t => {
  const {hooks} = await mount(t);
  const cards = hooks.collection.querySelectorAll('.bg-card');
  const azul = cards[0].querySelector('.bg-cover'), image = azul.querySelector('img'), fallback = azul.querySelector('.bg-cover-name');
  assert.equal(image.src, 'https://covers.test/azul.jpg'); assert.equal(image.alt, '');
  assert.equal(image.referrerPolicy, 'no-referrer'); assert.equal(image.loading, 'lazy');
  assert.equal(image.hidden, false); assert.equal(fallback.hidden, false);
  await image.fire('load'); assert.equal(fallback.hidden, true);
  await image.fire('error'); assert.equal(image.hidden, true); assert.equal(fallback.hidden, false);
  assert.equal(cards[1].querySelector('img'), null, 'javascript URLs are never image sources.');
  assert.equal(cards[1].querySelector('.bg-cover-name').textContent, 'Root');
  assert.equal(cards[2].querySelector('img'), null, 'Missing URLs retain the title.');
  const missing = cards[3].querySelector('img');
  assert.equal(missing.src, '/renamed-fork/fabric/media/missing.jpg');
  await missing.fire('error'); assert.equal(cards[3].querySelector('.bg-cover-name').hidden, false);
});

test('picker combines saved conditions and shortlist with live filters without logging or widening an empty pool', async t => {
  const {hooks, client} = await mount(t);
  assert.equal(hooks.pick.textContent, 'Choose tonight');
  assert.equal(hooks['picker-status'].textContent, '1 eligible game');
  await chooseDrawnGame(hooks); await until(() => !!button(hooks.played, 'Played'));
  assert.equal(hooks['selected-title'].textContent, 'Azul'); assert.equal(client.changes().length, 0);
  await change(hooks, 'search', 'Root');
  assert.deepEqual(shelfNames(hooks), ['Root']); assert.equal(hooks.pick.disabled, true);
  assert.equal(hooks.selection.hidden, true); assert.match(hooks['picker-status'].textContent, /No eligible games/);
  await hooks.pick.fire('click'); assert.equal(hooks.selection.hidden, true); assert.equal(client.changes().length, 0);
  await change(hooks, 'search', ''); await change(hooks, 'neglected', true, 'change');
  assert.deepEqual(shelfNames(hooks), ['Solo', 'Spare', 'Unknown range']);
  assert.equal(hooks.pick.disabled, true, 'The saved shortlist is not replaced with other neglected games.');
  await change(hooks, 'neglected', false, 'change');
  const saved = structuredClone(weaves); saved[0].selectedIds = ['spare']; saved[0].buttonLabel = 'Choose spare';
  await client.stageFile('fabric/weaves/saved.yaml', stringify(saved));
  await until(() => hooks.pick.textContent === 'Choose spare' && hooks.pick.disabled === false);
  await chooseDrawnGame(hooks); await until(() => hooks['selected-title'].textContent === 'Spare');
  assert.equal(hooks['selected-link'].hidden, true, 'Entry-only results can be logged without a detail link.');
});

test('Played uses page context, saves one history draft and updates shared counts without replacing its completed Input', async t => {
  const {hooks, client, create, subscriptions, dispose} = await mount(t, {extraWeave: 'test-total'});
  assert.equal(hooks['extra-weaves'].querySelector('.knott-weave-count').textContent, '3');
  await logButton(hooks, 'Azul').fire('click'); await until(() => button(hooks.played, 'Played')?.disabled === false);
  const section = hooks.played.querySelector('[data-knott-weave]'), form = section.querySelector('form');
  const played = button(section, 'Played');
  assert.deepEqual(JSON.parse(section.dataset.knottContext), {gameId: 'azul'});
  const now = new Date(), localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  await Promise.all([played.fire('click'), played.fire('click')]);
  await until(() => hooks['selected-meta'].textContent.includes('3 plays') && hooks['extra-weaves'].querySelector('.knott-weave-count')?.textContent === '4');
  const saved = await client.get('plays'); assert.equal(saved.length, 4);
  assert.equal(saved.at(-1).game_id, 'azul'); assert.equal(saved.at(-1).date, localToday);
  assert.equal(saved.at(-1).players, undefined); assert.equal((await client.get('games', 'azul')).play_count, undefined);
  assert.equal(hooks.played.querySelector('[data-knott-weave]'), section); assert.equal(section.querySelector('form'), form);
  assert.equal(button(section, 'Played'), played); assert.equal(played.disabled, true);
  assert.equal(button(section, 'New entry').hidden, false); assert.match(hooks.drafts.textContent, /1 file with local changes/);
  await form.fire('submit'); assert.equal((await client.get('plays')).length, 4);
  assert.equal((await create().get('plays')).length, 4, 'A same-project client sees the draft.');
  assert.equal((await create({storage: null}).get('plays')).length, 3, 'The published reader still sees source history.');
  await button(section, 'New entry').fire('click'); await played.fire('click');
  await until(() => hooks['selected-meta'].textContent.includes('4 plays'));
  assert.equal((await client.get('plays')).length, 5);
  dispose(); assert.equal(subscriptions(), 0, 'The page, saved Input and extra weave all unsubscribe.');
});

test('source detail previews and published slug routes resolve the same game with safe draft-aware details', async t => {
  const preview = await mount(t, {page: 'detail', path: 'fabric/themes/boardgames/knot.html?game=azul'});
  await until(() => !!button(preview.hooks.played, 'Played'));
  assert.equal(preview.hooks.title.textContent, 'Azul'); assert.equal(preview.hooks.detail.hidden, false);
  assert.match(preview.hooks.stats.textContent, /Plays2/);
  assert.match(preview.hooks.static.innerHTML, /&lt;script&gt;not markup&lt;\/script&gt;/);
  assert.equal(preview.hooks.back.href, 'https://boardgames.test/renamed-fork/fabric/themes/boardgames/');
  const built = await mount(t, {page: 'detail', built: true, path: 'library/blue-tiles/'});
  await until(() => !!button(built.hooks.played, 'Played'));
  assert.equal(built.hooks.title.textContent, 'Azul'); assert.equal(built.hooks.detail.hidden, false);
  assert.match(built.hooks.static.innerHTML, /&lt;script&gt;not markup&lt;\/script&gt;/);
  await built.client.update('games', 'azul', {notes: 'Draft note'});
  await until(() => built.hooks.static.innerHTML.includes('Draft note'));
  assert.equal(built.hooks.back.href, '/renamed-fork/library/');
  const entryOnly = await mount(t, {page: 'detail', path: 'fabric/themes/boardgames/knot.html?game=spare'});
  assert.equal(entryOnly.hooks.detail.hidden, true); assert.match(entryOnly.hooks.status.textContent, /page-enabled game/);
  assert.equal(entryOnly.hooks.played.querySelector('form'), null);
});

test('missing weave IDs leave a usable catalog, explicit setup/errors and recover when a configuration is saved', async t => {
  const {hooks, client} = await mount(t, {settings: {...options, weaves: {picker: 'missing-picker', played: 'missing-played'}}});
  assert.equal(hooks.catalog.hidden, false); assert.equal(hooks.pick.disabled, true);
  assert.match(hooks['picker-status'].textContent, /could not be found.*Set up picker/);
  await logButton(hooks, 'Azul').fire('click'); await until(() => hooks.played.textContent.includes('Set up Played'));
  assert.equal(hooks.played.querySelector('form'), null); assert.equal(client.changes().length, 0);
  const replacement = structuredClone(weaves[1]); replacement.id = 'missing-played';
  await client.stageFile('fabric/weaves/saved.yaml', stringify([...weaves, replacement]));
  await until(() => !!button(hooks.played, 'Played'));
  assert.equal(button(hooks.played, 'Played').disabled, false);
  const unconfigured = await mount(t, {settings: {...options, weaves: {picker: '', played: ''}}});
  assert.match(unconfigured.hooks['picker-status'].textContent, /Set up picker/);
  await logButton(unconfigured.hooks, 'Azul').fire('click');
  assert.equal(unconfigured.hooks.played.querySelector('a').textContent, 'Set up Played');
  assert.equal(unconfigured.client.changes().length, 0);
});

test('Played rejects a fixed game binding and disposes its former action before accepting the corrected weave', async t => {
  const {hooks, client} = await mount(t);
  await logButton(hooks, 'Root').fire('click');
  await until(() => button(hooks.played, 'Played')?.disabled === false);
  const oldAction = button(hooks.played, 'Played');
  const invalid = structuredClone(weaves); invalid[1].values.game_id = 'azul';
  await client.stageFile('fabric/weaves/saved.yaml', stringify(invalid));
  await until(() => hooks.played.textContent.includes('Values → Game to Page value'));
  assert.equal(hooks.played.querySelector('form'), null); assert.match(hooks.played.textContent, /Set up Played/);
  await oldAction.fire('click'); assert.equal((await client.get('plays')).length, 3);
  await client.stageFile('fabric/weaves/saved.yaml', stringify(weaves));
  await until(() => button(hooks.played, 'Played')?.disabled === false);
  await button(hooks.played, 'Played').fire('click');
  assert.equal((await client.get('plays')).at(-1).game_id, 'root');
  assert.equal((await client.get('plays')).length, 4);
});

test('Played supplies the selected game through the page-value name saved in Loom', async t => {
  const renamed = structuredClone(weaves);
  renamed[1].values.game_id = {context: 'game_id'};
  // Loom's preview data is separate from the saved configuration. The live
  // theme must supply Root here, irrespective of the game used for testing.
  const {hooks, client} = await mount(t, {prepare: ({files}) => {
    files.set('fabric/weaves/saved.yaml', stringify(renamed));
  }});
  await logButton(hooks, 'Root').fire('click');
  await until(() => button(hooks.played, 'Played')?.disabled === false);
  const section = hooks.played.querySelector('[data-knott-weave]');
  assert.deepEqual(JSON.parse(section.dataset.knottContext), {game_id: 'root'});
  const action = button(section, 'Played');
  await Promise.all([action.fire('click'), action.fire('click')]);
  await until(() => hooks['selected-meta'].textContent.includes('2 plays'));
  assert.equal((await client.get('plays')).length, 4);
  assert.equal((await client.get('plays')).at(-1).game_id, 'root');
  assert.equal(hooks.played.querySelector('[data-knott-weave]'), section);
  assert.equal(action.disabled, true);
});

test('Played identifies incompatible settings without changing a weave or saving history', async t => {
  const cases = [
    {name: 'type', edit: item => { item.type = 'counter'; }, message: /Type → Input/},
    {name: 'source', edit: item => { item.source = 'games'; }, message: /Play history String \(plays\)/},
    {name: 'control', edit: item => { item.control = 'form'; }, message: /Control → Button/},
    {name: 'action', edit: item => { item.mode = 'update'; }, message: /Action → Add entry/},
    {name: 'fixed Game', edit: item => { item.values.game_id = 'azul'; }, message: /Values → Game to Page value/},
    {name: 'fixed Date', edit: item => { item.values.date = '2000-01-01'; }, message: /Values → Date to Today/},
    {name: 'colliding page value', edit: item => { item.values.players = {context: 'gameId'}; }, message: /Players must be entered separately/}
  ];
  for (const entry of cases) await t.test(entry.name, async child => {
    const saved = structuredClone(weaves); entry.edit(saved[1]);
    const yaml = stringify(saved);
    const {hooks, client} = await mount(child, {prepare: ({files}) => files.set('fabric/weaves/saved.yaml', yaml)});
    await logButton(hooks, 'Root').fire('click');
    assert.match(hooks.played.textContent, entry.message);
    assert.equal(hooks.played.querySelector('form'), null);
    assert.equal(client.changes().length, 0);
    assert.equal((await client.get('plays')).length, 3);
    assert.equal(await client.readFile('fabric/weaves/saved.yaml'), yaml);
  });
});

const customSettings = {
  ...options, games: 'library', plays: 'sessions',
  fields: {
    games: {title: 'name', minPlayers: 'players_from', maxPlayers: 'players_to', categories: 'genres', available: 'owned', image: 'cover'},
    plays: {game: 'game', date: 'played_on'}
  }
};

function customProject({files}) {
  const manifest = parse(files.get('knott.yaml'));
  manifest.strings = {library: manifest.strings.games, sessions: manifest.strings.plays};
  manifest.fabric.string = 'library';
  files.set('knott.yaml', stringify(manifest));
  files.set('data/schemas/games.yaml', stringify({
    presentation: {primary: 'name', secondary: ['genres'], detail: ['notes', 'cover']},
    fields: [
      {name: 'name', label: 'Game name', type: 'text', required: true},
      {name: 'players_from', label: 'From', type: 'number', min: 1},
      {name: 'players_to', label: 'To', type: 'number', min: 1},
      {name: 'genres', label: 'Genre', type: 'list'},
      {name: 'owned', label: 'Owned', type: 'boolean', default: true},
      {name: 'cover', label: 'Cover', type: 'image'},
      {name: 'notes', label: 'Notes', type: 'textarea'}
    ]
  }));
  files.set('data/schemas/plays.yaml', stringify({
    presentation: {primary: 'game', secondary: ['played_on']},
    fields: [
      {name: 'game', label: 'Game played', type: 'reference', string: 'library', display: 'name', required: true},
      {name: 'played_on', label: 'Played on', type: 'date', required: true}
    ]
  }));
  const renamedGames = games.map(({title, min_players, max_players, categories, available, image, ...rest}) => ({
    ...rest, name: title, ...(min_players !== undefined ? {players_from: min_players} : {}),
    ...(max_players !== undefined ? {players_to: max_players} : {}), genres: categories, owned: available,
    ...(image && !image.startsWith('javascript:') ? {cover: image} : {})
  }));
  const renamedPlays = plays.map(({game_id, date, ...rest}) => ({...rest, game: game_id, played_on: date}));
  files.set('data/strings/games.yaml', stringify(renamedGames));
  files.set('data/strings/plays.yaml', stringify(renamedPlays));
  files.set('fabric/weaves/saved.yaml', stringify([
    {...weaves[0], source: 'library', display: 'name', filters: [{field: 'owned', operator: 'eq', value: true}]},
    {...weaves[1], source: 'sessions', values: {game: {context: 'selectedGame'}, played_on: {preset: 'today'}}}
  ]));
}

test('mapped schema fields drive the shelf, filters, picker and actual Played writes without adding old keys', async t => {
  const {hooks, doc, client} = await mount(t, {settings: customSettings, prepare: customProject, built: true, path: 'library/'});
  assert.equal(hooks.status.textContent, '');
  assert.deepEqual(shelfNames(hooks), ['Azul', 'Root', 'Solo', 'Spare', 'Unknown range']);
  const beforeGames = await client.readFile('data/strings/games.yaml');
  const beforeWeaves = await client.readFile('fabric/weaves/saved.yaml');
  const cards = hooks.collection.querySelectorAll('.bg-card');
  assert.equal(cards[0].querySelector('img').src, 'https://covers.test/azul.jpg');
  assert.equal(cards[0].querySelector('.bg-card-link').href, '/renamed-fork/library/blue-tiles/');
  assert.equal(cards[0].querySelectorAll('.bg-stat')[0].getAttribute('aria-label'), '2–4 players');
  assert.match(cards[0].querySelectorAll('.bg-stat')[1].getAttribute('aria-label'), /2 plays/);
  assert.equal(cards[1].querySelector('.bg-card-availability').getAttribute('aria-label'), 'Unavailable');
  await change(hooks, 'players', '3'); await change(hooks, 'category', 'Strategy', 'change');
  assert.deepEqual(shelfNames(hooks), ['Azul', 'Root', 'Spare']);
  await doc.querySelector('[data-bg-view="table"]').fire('click');
  assert.deepEqual(tableNames(hooks), ['Azul', 'Root', 'Spare']);
  const firstRow = hooks.collection.querySelector('tbody').querySelector('tr');
  assert.equal(firstRow.children[1].textContent, '2–4');
  assert.equal(firstRow.children[2].textContent, 'Abstract / Strategy');
  assert.equal(firstRow.children[3].textContent, '2');
  await change(hooks, 'search', 'azu');
  assert.deepEqual(tableNames(hooks), ['Azul']);
  await chooseDrawnGame(hooks);
  await until(() => button(hooks.played, 'Played')?.disabled === false);
  assert.equal(hooks['selected-title'].textContent, 'Azul');
  const section = hooks.played.querySelector('[data-knott-weave]');
  assert.deepEqual(JSON.parse(section.dataset.knottContext), {selectedGame: 'azul'});
  await button(section, 'Played').fire('click');
  await until(() => hooks['selected-meta'].textContent.includes('3 plays'));
  const history = await client.get('sessions'), record = history.at(-1), now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  assert.equal(history.length, 4); assert.equal(record.game, 'azul'); assert.equal(record.played_on, today);
  assert.equal(Object.hasOwn(record, 'game_id'), false); assert.equal(Object.hasOwn(record, 'date'), false);
  assert.equal(await client.readFile('data/strings/games.yaml'), beforeGames);
  assert.equal(await client.readFile('fabric/weaves/saved.yaml'), beforeWeaves);
});

test('mapped detail fields preserve original records and render the mapped cover once', async t => {
  const {hooks, client} = await mount(t, {settings: customSettings, prepare: customProject,
    page: 'detail', built: true, path: 'library/blue-tiles/'});
  await until(() => button(hooks.played, 'Played')?.disabled === false);
  assert.equal(hooks.title.textContent, 'Azul'); assert.equal(hooks.detail.hidden, false);
  assert.equal(hooks.cover.querySelector('img').src, 'https://covers.test/azul.jpg');
  assert.match(hooks.static.innerHTML, /&lt;script&gt;not markup&lt;\/script&gt;/);
  assert.equal(hooks.static.innerHTML.includes('https://covers.test/azul.jpg'), false);
  assert.equal(hooks.back.href, '/renamed-fork/library/');
  await client.update('library', 'azul', {notes: 'Mapped draft note'});
  await until(() => hooks.static.innerHTML.includes('Mapped draft note'));
  const record = await client.get('library', 'azul');
  assert.equal(record.name, 'Azul'); assert.equal(record.slug, 'blue-tiles');
  assert.equal(record.title, undefined); assert.equal(record.image, undefined);
});

test('data load failures retain the static fallback, report the error and cannot write a play', async t => {
  const {hooks, client} = await mount(t, {prepare: ({files}) => files.delete('data/strings/plays.yaml')});
  assert.equal(hooks.catalog.hidden, true); assert.equal(hooks.static.hidden, false);
  assert.equal(hooks.static.textContent, 'Published fallback content');
  assert.match(hooks.status.textContent, /Could not load the catalog/);
  assert.equal(hooks.pick.disabled, true); assert.equal(hooks.played.querySelector('form'), null);
  assert.equal(client.changes().length, 0);
});

test('detail extras receive stable game ID and update inverse lists from entry-only draft records',async t=>{
 const state=await mount(t,{page:'detail',built:true,path:'library/blue-tiles/',extraWeave:'owned-expansions',prepare:({files})=>{
  const schema=parse(files.get('data/schemas/games.yaml'));schema.fields.push({name:'expansion',type:'boolean'},{name:'base_game',type:'reference',string:'games'});files.set('data/schemas/games.yaml',stringify(schema));
  files.set('data/strings/games.yaml',stringify([...games,{id:'exp',title:'Owned expansion',entryOnly:true,expansion:true,base_game:'azul',min_players:2,max_players:4,available:true,categories:[]}]));
  files.set('fabric/weaves/saved.yaml',stringify([...weaves,{id:'owned-expansions',name:'Owned expansions',source:'games',type:'filter',hideEmpty:true,filters:[{field:'expansion',operator:'eq',value:true},{field:'base_game',operator:'eq',context:'knotId'}]}]));
 }});
 const section=state.hooks['extra-weaves'].querySelector('[data-knott-weave]');
 assert.deepEqual(section.querySelectorAll('li').map(x=>x.textContent),['Owned expansion']);assert.equal(section.querySelectorAll('a').length,0);
 await state.client.update('games','exp',{base_game:'root'});await until(()=>section.hidden===true);
 await state.client.update('games','exp',{base_game:'azul'});await until(()=>section.hidden===false && section.querySelectorAll('li').length===1);
});


test('native relations render entry-only expansions and follow browser drafts without a weave',async t=>{
 const state=await mount(t,{page:'detail',built:true,path:'library/blue-tiles/',prepare:({files})=>{
  const schema=parse(files.get('data/schemas/games.yaml'));schema.fields.push({name:'expansion',type:'boolean'},{name:'base_game',type:'reference',string:'games'},{name:'expansions',label:'Expansions',type:'relation',string:'games',reference:'base_game',display:'title',filters:[{field:'expansion',operator:'eq',value:true}],perKnot:true,visibleWhen:[{field:'expansion',operator:'neq',value:true}]});
  if(schema.presentation?.detail) schema.presentation.detail.push('expansions');
  files.set('data/schemas/games.yaml',stringify(schema));
  files.set('data/strings/games.yaml',stringify([...games,{id:'exp',title:'Owned expansion',entryOnly:true,expansion:true,base_game:'azul',min_players:2,max_players:4,available:true,categories:[]}]));
 }});
 const content=()=>state.hooks.static.innerHTML;
 assert.match(content(),/data-field="expansions"/);assert.match(content(),/<li>Owned expansion<\/li>/);
 await state.client.update('games','exp',{base_game:'root'});await until(()=>!content().includes('data-field="expansions"'));
 await state.client.update('games','exp',{base_game:'azul'});await until(()=>content().includes('<li>Owned expansion</li>'));
 await state.client.update('games','azul',{relationVisibility:{expansions:false}});await until(()=>!content().includes('data-field="expansions"'));
 assert.equal((await state.client.get('games','azul')).expansions,undefined);
});

test('Played keeps the isolated draft and shows Push failure if the opt-in destination has no access key',async t=>{
  const {directPublishingPreference}=await import('../core/site-publisher.js');
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage'), data=new Map();
  const browser={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  Object.defineProperty(globalThis,'localStorage',{value:browser,configurable:true});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;});
  directPublishingPreference(new URL('../../',import.meta.url).href,browser).set({owner:'owner',repo:'shelf',branch:'main'});
  const {hooks,client}=await mount(t);await logButton(hooks,'Azul').fire('click');await until(()=>button(hooks.played,'Played')?.disabled===false);
  await button(hooks.played,'Played').fire('click');await until(()=>button(hooks.played,'Push')?.hidden===false);
  await button(hooks.played,'Push').fire('click');assert.match(hooks.played.textContent,/Failed: No access key/);assert.equal(client.changes().length,1);
});

// Gate optional network reads instead of relying on arbitrary wall-clock delays.
// This proves that an actual 77-card controller render no longer waits on either.
test('77-game shelf is usable before picker or Played configuration finishes; picker does not wait for Played schema', async t => {
  const state = await project(), {doc, hooks} = boardgameDocument();
  const catalogue = [...games, ...Array.from({length:72}, (_, i) => ({id:`game-${i}`,title:`Game ${i}`,min_players:1,max_players:4,categories:['Strategy'],available:true}))];
  state.files.set('data/strings/games.yaml', stringify(catalogue));
  let releaseWeaves, releaseSchema;
  const savedGate = new Promise(resolve => { releaseWeaves = resolve; });
  const schemaGate = new Promise(resolve => { releaseSchema = resolve; });
  const calls = [];
  const client = {...state.client,
    readFile: async (...args) => { if (args[0] === 'fabric/weaves/saved.yaml') { calls.push('weaves'); await savedGate; } return state.client.readFile(...args); },
    schema: async name => { if (name === 'plays') { calls.push('plays schema'); await schemaGate; } return state.client.schema(name); }
  };
  const mounted = mountBoardgames({document:doc, location:{href:base.href}, base, client, options, storage:state.storage});
  t.after(async () => { releaseWeaves(); releaseSchema(); (await mounted)(); });
  await until(() => !hooks.catalog.hidden);
  assert.equal(shelfNames(hooks).length, 77); assert.equal(hooks.pick.disabled, true);
  assert.match(hooks['picker-status'].textContent, /Loading picker/);
  assert.ok(calls.includes('weaves') && calls.includes('plays schema'), 'Optional reads already started');
  const firstShelf = hooks.collection.children[0];
  await logButton(hooks,'Azul').fire('click');
  assert.match(hooks.played.textContent, /Loading Played/); assert.equal(hooks.played.querySelector('form'),null);
  releaseWeaves();
  await until(() => !hooks.pick.disabled);
  assert.equal(hooks.collection.children[0], firstShelf, 'Picker readiness must not recreate the shelf');
  assert.match(hooks.played.textContent, /Loading Played/);
  releaseSchema(); await mounted;
  await until(() => button(hooks.played,'Played')?.disabled === false);
  assert.equal(hooks.collection.children[0],firstShelf, 'Played readiness must not recreate covers');
  assert.deepEqual(JSON.parse(hooks.played.querySelector('[data-knott-weave]').dataset.knottContext),{gameId:'azul'});
  assert.equal(state.client.changes().length,0);
});

test('weave-only updates retain existing cards and search filters; failed optional reads keep catalogue visible', async t => {
  const state = await mount(t), {hooks, client} = state;
  await change(hooks,'search','Azul');
  const shelf = hooks.collection.children[0], card = shelf.children[0];
  const updated = structuredClone(weaves); updated[0].buttonLabel = 'Pick anew';
  await client.stageFile('fabric/weaves/saved.yaml', stringify(updated));
  await until(() => hooks.pick.textContent === 'Pick anew');
  assert.equal(hooks.collection.children[0],shelf); assert.equal(hooks.collection.children[0].children[0],card);
  assert.equal(hooks.search.value,'Azul');
  const failed = await mount(t,{prepare:({files})=>files.set('fabric/weaves/saved.yaml','not a list')});
  assert.equal(failed.hooks.catalog.hidden,false); assert.equal(failed.hooks.pick.disabled,true);
  assert.match(failed.hooks['picker-status'].textContent,/Saved weaves/);
  await logButton(failed.hooks,'Azul').fire('click'); await until(()=>failed.hooks.played.textContent.includes('Set up Played'));
  assert.equal(failed.hooks.played.querySelector('form'),null);
});

test('newer weave configuration wins an older progressive refresh', async t => {
  const state=await project(), {doc,hooks}=boardgameDocument();
  let releaseOld, captured=false;
  const gate=new Promise(resolve=>{releaseOld=resolve;});
  const client={...state.client,readFile:async(...args)=>{
    const value=await state.client.readFile(...args);
    if(args[0]==='fabric/weaves/saved.yaml' && !captured){captured=true;await gate;}
    return value;
  }};
  const mounted=mountBoardgames({document:doc,location:{href:base.href},base,client,options,storage:state.storage});
  t.after(async()=>{releaseOld();(await mounted)();});
  await until(()=>!hooks.catalog.hidden && captured);
  const updated=structuredClone(weaves);updated[0].buttonLabel='New configuration';
  await state.client.stageFile('fabric/weaves/saved.yaml',stringify(updated));
  await until(()=>hooks.pick.textContent==='New configuration');
  releaseOld();await mounted;
  assert.equal(hooks.pick.textContent,'New configuration');
  assert.equal(hooks.catalog.hidden,false);
});

test('detail cover uses eager loading while shelf covers remain lazy', async t => {
  const {hooks}=await mount(t,{page:'detail',path:'fabric/themes/boardgames/knot.html?game=azul'});
  const image=hooks.cover.querySelector('img');assert.equal(image.loading,'eager');assert.equal(image.decoding,'async');
});

test('extra Filter on the shared Thread restricts the catalogue and picker without writing data',async t=>{
  const extra={id:'game-filters',name:'Game filters',type:'filter-controls',source:'games',thread:'shelf',controls:[{id:'players',label:'Players',kind:'range-contains',minField:'min_players',maxField:'max_players'}]};
  const state=await mount(t,{extraWeave:'game-filters',prepare:({files})=>files.set('fabric/weaves/saved.yaml',stringify([...weaves,extra]))});
  const {hooks,client,dispose,subscriptions}=state;await until(()=>hooks['extra-weaves'].querySelector('.knott-filter-fields')?.querySelector('input'));
  const before=shelfNames(hooks);assert.equal(hooks.pick.textContent,'Choose tonight');const input=hooks['extra-weaves'].querySelector('.knott-filter-fields').querySelector('input');input.value='1';await input.fire('input');
  assert.deepEqual(shelfNames(hooks),['Solo']);assert.equal(hooks.pick.disabled,true);assert.equal(client.changes().length,0);input.value='';await input.fire('input');assert.deepEqual(shelfNames(hooks),before);assert.equal(hooks.pick.disabled,false);
  await chooseDrawnGame(hooks);await until(()=>button(hooks.played,'Played')?.disabled===false);assert.equal(hooks['selected-title'].textContent,'Azul');await button(hooks.played,'Played').fire('click');await until(()=>hooks['selected-meta'].textContent.includes('3 plays'));assert.equal((await client.get('plays')).length,4);
  dispose();assert.equal(subscriptions(),0);
});

test('a saved multi-result connected Randomiser supplies a shortlist and choosing does not log',async t=>{
  const updated=structuredClone(weaves);updated[0].resultCount=3;updated[0].fromThread='shelf';
  const {hooks,client,doc}=await mount(t,{prepare:({files})=>files.set('fabric/weaves/saved.yaml',stringify(updated))});
  assert.equal(hooks.pick.disabled,false);await hooks.pick.fire('click');const shortlist=doc.querySelector('.bg-shortlist');assert.equal(shortlist.hidden,false);assert.equal(shortlist.querySelectorAll('.bg-shortlist-row').length,1);assert.equal(hooks.selection.hidden,true);await button(shortlist,'Choose').fire('click');await until(()=>hooks['selected-title'].textContent==='Azul');assert.equal(client.changes().length,0);
});

test('a compact extra Weave uses the new presentation while the legacy picker and Played remain available',async t=>{
  const updated=structuredClone(weaves);updated[2].presentation='compact';
  const {hooks,client,subscriptions,dispose}=await mount(t,{extraWeave:'test-total',prepare:({files})=>files.set('fabric/weaves/saved.yaml',stringify(updated))});
  const section=hooks['extra-weaves'].querySelector('[data-knott-weave]');assert.equal(section.dataset.knottPresentationResolved,'compact');assert.equal(section.querySelector('.knott-weave-count').textContent,'3');
  const before=shelfNames(hooks);await chooseDrawnGame(hooks);await until(()=>button(hooks.played,'Played')?.disabled===false);assert.equal(hooks['selected-title'].textContent,'Azul');
  await button(hooks.played,'Played').fire('click');await until(()=>section.querySelector('.knott-weave-count')?.textContent==='4');assert.equal((await client.get('plays')).length,4);assert.deepEqual(shelfNames(hooks),before);
  dispose();assert.equal(subscriptions(),0);
});


const connectedFilters={id:'shelf-filters',name:'Game filters',type:'filter-controls',source:'games',thread:'shelf',controls:[{id:'players',label:'Players',kind:'range-contains',minField:'min_players',maxField:'max_players'},{id:'time',label:'Time',kind:'maximum',field:'minutes'},{id:'type',label:'Type',kind:'multiselect',field:'categories'}]};
function withDurations(files, saved=weaves){const structure=parse(files.get('data/schemas/games.yaml'));structure.fields.push({name:'minutes',label:'Minutes',type:'number'});files.set('data/schemas/games.yaml',stringify(structure));files.set('data/strings/games.yaml',stringify(games.map((g,i)=>({...g,...(i===4?{}:{minutes:[45,90,20,30][i]})}))));files.set('fabric/weaves/saved.yaml',stringify(saved));}
test('mapped numeric duration filter and sorting work without a saved Filter; unknown times stay last',async t=>{
  const {doc,hooks,client}=await mount(t,{settings:{...options,fields:{games:{duration:'minutes'}}},prepare:({files})=>withDurations(files)});
  const duration=doc.querySelector('[data-bg-duration]'),sort=doc.querySelector('[data-bg-sort]');assert.equal(duration.parentElement.hidden,false);assert.match(hooks.collection.textContent,/45m/);
  sort.value='shortest';await sort.fire('change');assert.deepEqual(shelfNames(hooks),['Solo','Spare','Azul','Root','Unknown range']);
  duration.value='30';await duration.fire('input');assert.deepEqual(shelfNames(hooks),['Solo','Spare']);assert.equal(hooks.pick.disabled,true);
  await doc.querySelector('[data-bg-view="table"]').fire('click');assert.ok(hooks.collection.querySelector('thead').textContent.includes('Time'));assert.deepEqual(tableNames(hooks),['Solo','Spare']);
  duration.value='';await duration.fire('input');assert.deepEqual(tableNames(hooks),['Solo','Spare','Azul','Root','Unknown range']);assert.equal(client.changes().length,0);
});
test('configured Filter and connected Counter share the Shelf Thread with the catalogue and multi-result picker',async t=>{
 const updated=structuredClone(weaves);updated[0].selectedIds=[];updated[0].resultCount=3;updated.push(connectedFilters,{id:'matching-games',name:'Matches',type:'counter',source:'games',fromThread:'shelf'});
 const {doc,hooks,client,dispose,subscriptions}=await mount(t,{settings:{...options,fields:{games:{duration:'minutes'}},weaves:{...options.weaves,filters:'shelf-filters'}},extraWeave:'matching-games',prepare:({files})=>withDurations(files,updated)});
 const host=doc.querySelector('.bg-connected-filter');assert.equal(host.hidden,false);assert.equal(hooks.players.hidden,true);const player=host.querySelector('[aria-label="Players"]'),time=host.querySelector('[aria-label="Time"]');assert.ok(player&&time);player.value='3';await player.fire('input');time.value='45';await time.fire('input');
 await until(()=>hooks['extra-weaves'].querySelector('.knott-weave-count')?.textContent==='2');assert.deepEqual(shelfNames(hooks),['Azul','Spare']);await hooks.pick.fire('click');assert.equal(doc.querySelectorAll('.bg-shortlist-row').length,2);assert.equal(client.changes().length,0);
 await doc.querySelector('[data-bg-reset]').fire('click');await until(()=>shelfNames(hooks).length===5);assert.equal(doc.querySelector('.bg-shortlist').hidden,true);dispose();assert.equal(subscriptions(),0);
});
test('invalid configured Filter reports the mismatch and preserves the built-in controls',async t=>{
 const {doc,hooks}=await mount(t,{settings:{...options,weaves:{...options.weaves,filters:'wrong'}},prepare:({files})=>files.set('fabric/weaves/saved.yaml',stringify([...weaves,{...connectedFilters,id:'wrong',thread:'different'}]))});
 assert.match(doc.querySelector('.bg-filter-message').textContent,/Using built-in filters/);assert.equal(hooks.players.hidden,false);await change(hooks,'players','1');assert.deepEqual(shelfNames(hooks),['Solo']);
});


test('filter interactions reuse the Thread snapshot without fresh collection/schema reads',async t=>{
  const state=await project(), {doc,hooks}=boardgameDocument({extraWeave:'matching-games'}), counters={get:0,schema:0};
  const updated=[...weaves,connectedFilters,{id:'matching-games',name:'Matches',type:'counter',source:'games',fromThread:'shelf'}];withDurations(state.files,updated);
  const original=parse(state.files.get('data/strings/games.yaml'));state.files.set('data/strings/games.yaml',stringify([...original,...Array.from({length:72},(_,i)=>({id:`long-${i}`,title:`Long ${i}`,min_players:1,max_players:5,categories:['Strategy'],available:true,minutes:120}))]));
  const client={...state.client,get(...args){counters.get++;return state.client.get(...args);},schema(...args){counters.schema++;return state.client.schema(...args);}};
  const dispose=await mountBoardgames({document:doc,location:{href:base.href},base,client,storage:state.storage,options:{...options,weaves:{...options.weaves,filters:'shelf-filters'}}});t.after(dispose);
  const before={...counters},host=doc.querySelector('.bg-connected-filter'),time=host.querySelector('[aria-label="Time"]');time.value='30';await time.fire('input');await until(()=>hooks['extra-weaves'].querySelector('.knott-weave-count')?.textContent==='2');
  await change(hooks,'search','Solo');await until(()=>hooks['extra-weaves'].querySelector('.knott-weave-count')?.textContent==='1');assert.deepEqual(counters,before);assert.deepEqual(shelfNames(hooks),['Solo']);assert.equal(client.changes().length,0);
});
test('playing an unplayed game refreshes the shared history contribution without losing the completed Played input',async t=>{
 const {doc,hooks,client}=await mount(t);const history=doc.querySelector('[data-bg-history]');history.value='unplayed';await history.fire('change');assert.deepEqual(shelfNames(hooks),['Solo','Spare','Unknown range']);
 await logButton(hooks,'Solo').fire('click');await until(()=>button(hooks.played,'Played')?.disabled===false);const played=button(hooks.played,'Played');await played.fire('click');await until(()=>!shelfNames(hooks).includes('Solo'));assert.equal(hooks.selection.hidden,false);assert.equal(button(hooks.played,'Played'),played);assert.equal((await client.get('plays')).length,4);
});


test('an unavailable Games schema leaves the legacy catalogue usable with a visible Thread error',async t=>{
 const state=await project(),{doc,hooks}=boardgameDocument();const client={...state.client,schema(name){if(name==='games')return Promise.reject(new Error('Schema unavailable'));return state.client.schema(name);}};
 const dispose=await mountBoardgames({document:doc,location:{href:base.href},base,client,options,storage:state.storage});t.after(dispose);
 assert.deepEqual(shelfNames(hooks),['Azul','Root','Solo','Spare','Unknown range']);assert.match(doc.querySelector('.bg-active-filters').textContent,/Thread unavailable/);assert.equal(hooks.pick.disabled,true);await change(hooks,'players','1');assert.deepEqual(shelfNames(hooks),['Solo']);
});


test('fixed saved Filter conditions survive clearing and presentation-only updates retain active controls',async t=>{
 const fixed={...connectedFilters,filters:[{field:'available',operator:'eq',value:true}]};const saved=[...weaves,fixed];
 const {doc,hooks,client}=await mount(t,{settings:{...options,weaves:{...options.weaves,filters:fixed.id}},prepare:({files})=>withDurations(files,saved)});
 const host=doc.querySelector('.bg-connected-filter');assert.deepEqual(shelfNames(hooks),['Azul','Solo','Spare','Unknown range']);const time=host.querySelector('[aria-label="Time"]');time.value='30';await time.fire('input');assert.deepEqual(shelfNames(hooks),['Solo','Spare']);
 await client.stageFile('fabric/weaves/saved.yaml',stringify([...weaves,{...fixed,presentation:'inline'}]));await until(()=>!hooks.pick.disabled||hooks['picker-status'].textContent.includes('No eligible games'));assert.equal(host.querySelector('[aria-label="Time"]'),time);assert.equal(time.value,'30');
 await doc.querySelector('[data-bg-reset]').fire('click');await until(()=>shelfNames(hooks).length===4);assert.ok(!shelfNames(hooks).includes('Root'));assert.equal(client.changes().length,1);
});


const contextualRecipe = () => ({...structuredClone(weaves[1]),control:'form',fields:['players']});
const withPlayed = (files, recipe) => files.set('fabric/weaves/saved.yaml', stringify([weaves[0],recipe,weaves[2]]));
const contextualReady = hooks => button(hooks.played,'Save draft')?.disabled === false;

test('contextual Played prompts for actual count independently of catalogue filters, checks bounds and keeps draft and completed state', async t => {
  const {hooks,doc,client,create,subscriptions,dispose} = await mount(t,{extraWeave:'test-total',prepare:({files})=>withPlayed(files,contextualRecipe())});
  await change(hooks,'players','4');
  await logButton(hooks,'Azul').fire('click'); await until(()=>contextualReady(hooks));
  const section=hooks.played.querySelector('[data-knott-weave]'), input=section.querySelector('input'), form=section.querySelector('form');
  assert.equal(input.name,'players'); assert.equal(input.value,''); assert.equal(doc.activeElement,input);
  assert.equal(client.changes().length,0); assert.equal((await client.get('plays')).length,3);
  for (const value of ['0','2.5','5','1']) {
    input.value=value; await input.fire('input'); await form.fire('submit');
    assert.match(section.querySelector('.knott-weave-status').textContent,/whole number|supported range|at least/);
    assert.equal(input.value,value); assert.equal((await client.get('plays')).length,3);
  }
  input.value='3'; await input.fire('input'); await Promise.all([form.fire('submit'),form.fire('submit')]);
  await until(()=>hooks['selected-meta'].textContent.includes('3 plays') && hooks['extra-weaves'].querySelector('.knott-weave-count')?.textContent==='4');
  const stored=await client.get('plays'); assert.equal(stored.length,4); assert.equal(stored.at(-1).players,3); assert.equal(stored.at(-1).game_id,'azul');
  const now=new Date(); assert.equal(stored.at(-1).date,`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`);
  assert.deepEqual(stored.slice(0,3),plays); assert.equal(hooks.played.querySelector('[data-knott-weave]'),section);
  assert.equal(input.disabled,true); assert.equal(button(section,'Save draft').disabled,true);
  assert.equal((await create({storage:null}).get('plays')).length,3);
  await button(section,'New entry').fire('click'); await until(()=>contextualReady(hooks));
  assert.equal(section.querySelector('input').value,''); await form.fire('submit');
  await until(()=>hooks['selected-meta'].textContent.includes('4 plays'));
  assert.equal((await client.get('plays')).at(-1).players,null);
  dispose(); assert.equal(subscriptions(),0);
});

test('mapped player Page value button becomes a contextual form without rewriting saved configuration', async t=>{
  const saved=structuredClone(weaves[1]); saved.values.party_size={context:'partySize'};
  const {hooks,client}=await mount(t,{settings:{...options,fields:{plays:{players:'party_size'}}},prepare:({files})=>{
    const schema=parse(files.get('data/schemas/plays.yaml')); schema.fields.find(f=>f.name==='players').name='party_size';schema.presentation.secondary=['date','party_size'];
    files.set('data/schemas/plays.yaml',stringify(schema));withPlayed(files,saved);
  }});
  await logButton(hooks,'Root').fire('click');await until(()=>contextualReady(hooks));
  const input=hooks.played.querySelector('input');assert.equal(input.name,'party_size');input.value='4';await input.fire('input');await hooks.played.querySelector('form').fire('submit');
  const history=await client.get('plays');assert.equal(history.at(-1).party_size,4);assert.equal(history.at(-1).game_id,'root');assert.equal(history.at(-1).players,undefined);
  assert.deepEqual(parse(await client.readFile('fabric/weaves/saved.yaml'))[1],saved);
});

test('detail contextual Played refreshes recent sessions with known and unknown counts',async t=>{
  const {hooks,client}=await mount(t,{page:'detail',path:'fabric/themes/boardgames/knot.html?game=azul',prepare:({files})=>withPlayed(files,contextualRecipe())});
  await until(()=>contextualReady(hooks));const panel=hooks.stats.querySelector('.bg-recent-plays'); assert.match(panel.textContent,/Players not recorded/);panel.open=true;
  const input=hooks.played.querySelector('input');input.value='2';await input.fire('input');await hooks.played.querySelector('form').fire('submit');
  await until(()=>hooks.stats.querySelector('.bg-recent-plays')?.textContent.includes('2 players'));
  assert.equal(hooks.stats.querySelector('.bg-recent-plays').open,true);assert.equal(hooks.stats.querySelector('.bg-recent-plays').querySelectorAll('li').length,3);
  assert.equal((await client.get('plays')).at(-1).players,2);assert.equal(input.disabled,true);
});

test('contextual Played retains the draft and reports a missing Direct Push key',async t=>{
  const {directPublishingPreference}=await import('../core/site-publisher.js');
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage'), data=new Map();
  const browser={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  Object.defineProperty(globalThis,'localStorage',{value:browser,configurable:true});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;});
  directPublishingPreference(new URL('../../',import.meta.url).href,browser).set({owner:'owner',repo:'shelf',branch:'main'});
  const {hooks,client}=await mount(t,{prepare:({files})=>withPlayed(files,contextualRecipe())});
  await logButton(hooks,'Azul').fire('click');await until(()=>contextualReady(hooks));
  const input=hooks.played.querySelector('input');input.value='4';await input.fire('input');await hooks.played.querySelector('form').fire('submit');
  await until(()=>button(hooks.played,'Push')?.hidden===false);await button(hooks.played,'Push').fire('click');
  assert.match(hooks.played.textContent,/Failed: No access key/);assert.equal(client.changes().length,1);assert.equal((await client.get('plays')).at(-1).players,4);
});

test('Boardgame Shelf applies explicit theme contract overrides, mapped duration and custom Thread while preserving Played',async t=>{
 const contract=await readFile(new URL('../../fabric/themes/boardgames/theme.yaml',import.meta.url),'utf8');
 const saved=[...structuredClone(weaves),{...connectedFilters,thread:'evening'},{id:'matching-games',name:'Matches',type:'counter',source:'games',fromThread:'evening'}];
 const {doc,hooks,client}=await mount(t,{extraWeave:'matching-games',prepare:({files})=>{
  withDurations(files,saved);files.set('fabric/themes/boardgames/theme.yaml',contract);const manifest=parse(files.get('knott.yaml'));manifest.fabric.themeSettings={boardgames:{settings:{title:'Configured shelf',thread:'evening',filters:'shelf-filters'},roles:{duration:'minutes'}}};files.set('knott.yaml',stringify(manifest));
 }});
 assert.equal(doc.title,'Configured shelf');assert.equal(hooks.title.textContent,'Configured shelf');const host=doc.querySelector('.bg-connected-filter');assert.equal(host.hidden,false);assert.deepEqual(shelfNames(hooks),['Azul','Root','Solo','Spare','Unknown range']);
 const time=host.querySelector('[aria-label="Time"]');time.value='30';await time.fire('input');assert.deepEqual(shelfNames(hooks),['Solo','Spare']);assert.match(hooks.collection.textContent,/30m/);
 await logButton(hooks,'Solo').fire('click');await until(()=>button(hooks.played,'Played')?.disabled===false);await button(hooks.played,'Played').fire('click');assert.equal((await client.get('plays')).length,4);
});

test('configured Collection extras preserve authored Weaves and share the Shelf Thread',async t=>{
 const contract=await readFile(new URL('../../fabric/themes/boardgames/theme.yaml',import.meta.url),'utf8');
 const {hooks,client}=await mount(t,{extraWeave:'test-total',prepare:({files})=>{
  files.set('fabric/themes/boardgames/theme.yaml',contract);const manifest=parse(files.get('knott.yaml'));manifest.fabric.themeSettings={boardgames:{regions:{collection_extras:['region-count']}}};files.set('knott.yaml',stringify(manifest));
  files.set('fabric/weaves/saved.yaml',stringify([...weaves,{id:'region-count',name:'Matching games',type:'counter',source:'games',fromThread:'shelf'}]));
 }});
 const extra=hooks['extra-weaves'],authored=extra.querySelector('[data-knott-weave="test-total"]'),region=extra.querySelector('[data-knott-region="collection_extras"]');assert.ok(authored&&region);
 const counter=region.querySelector('[data-knott-weave="region-count"]');await until(()=>counter.querySelector('.knott-weave-count')?.textContent==='5');assert.equal(authored.querySelector('.knott-weave-count').textContent,'3');
 await change(hooks,'search','Solo');await until(()=>counter.querySelector('.knott-weave-count')?.textContent==='1');assert.equal(extra.querySelector('[data-knott-weave="test-total"]'),authored);assert.equal(authored.querySelector('.knott-weave-count').textContent,'3');assert.equal(client.changes().length,0);
});

 test('one-game picker uses the same shortlist and explicit choice as multi-game draws',async t=>{
 const {hooks,client,doc}=await mount(t);await hooks.pick.fire('click');const shortlist=doc.querySelector('.bg-shortlist');assert.equal(shortlist.hidden,false);assert.equal(shortlist.querySelectorAll('.bg-shortlist-row').length,1);assert.equal(hooks.selection.hidden,true);assert.equal(client.changes().length,0);await button(shortlist,'Choose').fire('click');await until(()=>hooks['selected-title'].textContent==='Azul');assert.equal(client.changes().length,0);
 });

const recordPlayChain={id:'record-a-play',name:'Record a play',stages:[
  {id:'players',name:'Player count',kind:'input',outputs:{value:{type:'number'}},connections:{}},
  {id:'day',name:'Date played',kind:'input',outputs:{value:{type:'date'}},connections:{}},
  {id:'eligible',name:'Eligible games',kind:'read',weave:{name:'Eligible games',type:'filter',source:'games',filters:[{field:'min_players',operator:'lte',context:'players'},{field:'max_players',operator:'gte',context:'players'},{field:'available',operator:'eq',value:true}]},connections:{players:{stage:'players',port:'value'}}},
  {id:'draw',name:'Draw games',kind:'read',weave:{name:'Draw games',type:'randomiser',source:'games',resultCount:1},connections:{collection:{stage:'eligible',port:'records'}}},
  {id:'choose',name:'Choose game',kind:'selection',weave:{type:'selection',source:'games'},connections:{collection:{stage:'draw',port:'records'}}},
  {id:'record',name:'Record play',kind:'action',weave:{name:'Record play',type:'form',source:'plays',control:'button',mode:'create',buttonLabel:'Record play',values:{game_id:{context:'game'},date:{context:'day'},players:{context:'players'}}},connections:{game:{stage:'choose',port:'id'},day:{stage:'day',port:'value'},players:{stage:'players',port:'value'}}}
]};
const directPlayChain={id:'direct-log',name:'Log a known game',stages:[
  {id:'my-game',name:'Known game',kind:'input',outputs:{value:{type:'reference',source:'games'}},connections:{}},
  {id:'my-count',name:'Players',kind:'input',outputs:{value:{type:'number'}},connections:{}},
  {id:'my-day',name:'Date',kind:'input',outputs:{value:{type:'date'}},connections:{}},
  {...structuredClone(recordPlayChain.stages.at(-1)),connections:{game:{stage:'my-game',port:'value'},players:{stage:'my-count',port:'value'},day:{stage:'my-day',port:'value'}}}
]};
const savedChains=({files})=>files.set('fabric/weaves/chains.yaml',stringify([directPlayChain,recordPlayChain]));
test('headless direct play is lazy, compact and stages exactly one contextual play',async t=>{
  let chainReads=0;const state=await mount(t,{settings:{...options,playChain:'direct-log'},prepare(state){savedChains(state);const original=state.client.readFile;state.client.readFile=async(...args)=>{if(args[0]==='fabric/weaves/chains.yaml')chainReads++;return original(...args);};}});
  const {doc,hooks,client}=state;assert.equal(doc.querySelector('[data-bg-play-chain]'),null);assert.equal(chainReads,0);assert.ok(hooks.pick);
  await logButton(hooks,'Azul').fire('click');const form=hooks.played.querySelector('form'),input=form.querySelector('input'),save=button(form,'Record play');assert.ok(form);assert.equal(chainReads,0);assert.equal(client.changes().length,0);
  input.value='9';await form.fire('submit');assert.match(hooks.played.textContent,/supported range/);assert.equal(client.changes().length,0);
  input.value='3';await form.fire('submit');assert.equal(chainReads,2);assert.equal((await client.get('plays')).length,4);const entry=(await client.get('plays')).at(-1);assert.equal(entry.game_id,'azul');assert.equal(entry.players,3);assert.match(entry.date,/^\d{4}-\d{2}-\d{2}$/);assert.match(hooks.played.textContent,/recorded locally/);assert.equal(save.disabled,true);await form.fire('submit');assert.equal((await client.get('plays')).length,4);
  assert.ok(!doc.querySelector('.knott-chain-view'));assert.equal(client.changes().length,1);
});
test('headless direct play rejects longer or missing Chains without silently staging through the fallback',async t=>{
  for(const id of ['record-a-play','missing']){const {hooks,client}=await mount(t,{settings:{...options,playChain:id},prepare:savedChains});await logButton(hooks,'Azul').fire('click');const form=hooks.played.querySelector('form');form.querySelector('input').value='3';await form.fire('submit');assert.match(hooks.played.textContent,/Direct play needs|Saved Chain not found/);assert.equal(client.changes().length,0);}
});
test('headless picker runs authored filter, draw and selection against the current shelf; never writes',async t=>{
  const {hooks,doc,client}=await mount(t,{settings:{...options,pickerChain:'record-a-play',playChain:'direct-log'},prepare:savedChains});assert.equal(doc.querySelector('[data-bg-play-chain]'),null);assert.equal(client.changes().length,0);
  await hooks.pick.fire('click');const players=doc.querySelector('[data-bg-picker-players]');assert.equal(players.hidden,false);assert.match(hooks['picker-status'].textContent,/Choose players/);
  players.value='3';await players.fire('input');await change(hooks,'search','Azul');await hooks.pick.fire('click');const shortlist=doc.querySelector('.bg-shortlist');assert.equal(shortlist.hidden,false);assert.match(shortlist.textContent,/Azul/);assert.doesNotMatch(shortlist.textContent,/Root|Spare/);assert.equal(client.changes().length,0);
  await button(shortlist,'Choose').fire('click');assert.equal(hooks['selected-title'].textContent,'Azul');assert.equal(client.changes().length,0);const form=hooks.played.querySelector('form');assert.equal(form.querySelector('input').value,'3');await form.fire('submit');assert.equal((await client.get('plays')).length,4);
});
test('named contract connections accept both Chain IDs without modifying data',async t=>{
 const contract=await readFile(new URL('../../fabric/themes/boardgames/theme.yaml',import.meta.url),'utf8');
 const {hooks,doc,client}=await mount(t,{prepare(state){savedChains(state);state.files.set('fabric/themes/boardgames/theme.yaml',contract);const m=parse(state.files.get('knott.yaml'));m.fabric={...m.fabric,themeSettings:{boardgames:{settings:{play_chain:'direct-log',picker_chain:'record-a-play'}}}};state.files.set('knott.yaml',stringify(m));}});
 assert.equal(doc.querySelector('[data-bg-play-chain]'),null);await logButton(hooks,'Azul').fire('click');assert.ok(hooks.played.querySelector('.bg-chain-play-form'));assert.equal(client.changes().length,0);
});
test('headless direct logging works on a game detail page and uses the local date',async t=>{
 const {hooks,client}=await mount(t,{page:'detail',path:'fabric/themes/boardgames/knot.html?game=azul',settings:{...options,playChain:'direct-log'},prepare:savedChains});
 await until(()=>!!hooks.played.querySelector('form'));const form=hooks.played.querySelector('form');form.querySelector('input').value='4';await form.fire('submit');const entry=(await client.get('plays')).at(-1),d=new Date();assert.equal(entry.game_id,'azul');assert.equal(entry.players,4);assert.equal(entry.date,`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`);
});
test('headless picker supports connected draw quantity and invalidates old shortlists on filter changes',async t=>{
 const chain=structuredClone(recordPlayChain);chain.stages.unshift({id:'quantity',name:'Quantity',kind:'input',outputs:{value:{type:'number'}},connections:{}});chain.stages.find(s=>s.id==='draw').connections.quantity={stage:'quantity',port:'value'};
 const {hooks,doc,client}=await mount(t,{settings:{...options,pickerChain:chain.id},prepare:({files})=>files.set('fabric/weaves/chains.yaml',stringify([chain]))});
 await hooks.pick.fire('click');const players=doc.querySelector('[data-bg-picker-players]'),count=doc.querySelector('[data-bg-draw-count]');assert.equal(count.hidden,false);players.value='3';await players.fire('input');count.value='3';await count.fire('change');await hooks.pick.fire('click');const list=doc.querySelector('.bg-shortlist');assert.equal(list.hidden,false);assert.equal(list.querySelectorAll('.bg-shortlist-row').length,2);const old=button(list,'Choose');await change(hooks,'search','Azul');assert.equal(list.hidden,true);await old.fire('click');assert.equal(hooks.selection.hidden,true);assert.equal(client.changes().length,0);
});
test('headless direct logging rejects storage-unavailable writers',async t=>{
 const {hooks,client}=await mount(t,{settings:{...options,playChain:'direct-log'},prepare(state){savedChains(state);state.client.status=()=>({storageAvailable:false,dirtyCount:0});}});
 await logButton(hooks,'Azul').fire('click');const form=hooks.played.querySelector('form');form.querySelector('input').value='3';await form.fire('submit');assert.match(hooks.played.textContent,/durable project draft writer/);assert.equal(client.changes().length,0);
});
