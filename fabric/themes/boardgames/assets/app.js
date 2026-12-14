// Board-game presentation only. Knott supplies data, saved rules and Input writes.
import {createKnott} from '../../../../knott/core/knott.js?v=0.6.0-rc.5&patch=04.11';
import {knotHref, stringPath} from '../../../../knott/core/routes.js';
import {resolveContentURL, renderKnotDetails} from '../../../../knott/core/content.js?v=04.7';
import {resolveRelations} from '../../../../knott/core/relations.js?v=04.7';
import {loadWeaves, validateWeave, select, runWeave, mountWeave, mountWeaves} from '../../../weaves/runtime.js?v=0.6.0-rc.5&patch=04.12.3';
import {playStats, filterGames, playerLabel, resolveGame} from './model.js?v=boardgames-01.9.1';
import {resolveFields} from './fields.js?v=boardgames-01.9.1';
import {settings} from '../settings.js?v=boardgames-01.9.1';
import {icon} from './icons.js?v=boardgames-01.9.1';
import {prepareLayout} from './layout.js?v=boardgames-01.9.1';
import {mountAppearance} from './appearance.js?v=boardgames-01.9.1';

const siteRoot = new URL('../../../../', import.meta.url);
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const dates = new Intl.DateTimeFormat('en', {dateStyle: 'medium', timeZone: 'UTC'});
const dateLabel = value => value ? dates.format(new Date(`${value}T00:00:00Z`)) : 'Not yet';

function checkPlayedWeave(config, schema, source, fields) {
  if (config.type !== 'form') throw new Error('Played: choose Type → Input in Loom.');
  if (config.source !== source) throw new Error(`Played: choose the Play history String (${source}) in Loom.`);
  if (config.control !== 'button') throw new Error('Played: choose Control → Button in Loom.');
  if ((config.mode || 'create') !== 'create') throw new Error('Played: choose Action → Add entry in Loom.');
  validateWeave(config, schema);
  const label = name => schema.fields.find(field => field.name === name)?.label || name;
  const gameKey = config.values?.[fields.plays.game]?.context;
  if (!gameKey) throw new Error(`Played: set Values → ${label(fields.plays.game)} to Page value, with a name such as gameId.`);
  if (config.values?.[fields.plays.date]?.preset !== 'today') throw new Error(`Played: set Values → ${label(fields.plays.date)} to Today.`);
  for (const [field, value] of Object.entries(config.values || {})) {
    if (field !== fields.plays.game && value?.context && value.context !== gameKey) {
      throw new Error(`Played: the theme supplies Game only. Set ${field} to a fixed value or remove its page value.`);
    }
  }
}

/** Kept exportable so the actual page controller can be checked without a server. */
export async function mountBoardgames({
  document: doc = globalThis.document,
  location = globalThis.location,
  base = siteRoot,
  client = createKnott({base}),
  options = settings,
  storage
} = {}) {
  const main = doc.querySelector('[data-bg-page]');
  if (!main) return () => {};
  const layout = prepareLayout(doc);
  const fields = resolveFields(options.fields), modelOptions = {fields};
  const titleOf = game => String(game[fields.games.title] || game.id);
  const typesOf = game => Array.isArray(game[fields.games.categories]) ? game[fields.games.categories] : [];
  base = new URL(base); const basePath = base.pathname;
  const disposeAppearance = mountAppearance({document: doc, base, storage});
  const $ = hook => doc.querySelector(`[data-bg-${hook}]`);
  const make = (tag, text, className) => {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const page = main.dataset.bgPage, sourcePreview = !doc.querySelector('meta[name="knott-built"]');
  // A source homepage is usable before publication. In <title>, HTML comment
  // slots are literal text, so replace the fallback before loading any data.
  const siteTitle = String(options.title || 'The boardgame shelf');
  if (sourcePreview) doc.title = page === 'detail' ? `Game · ${siteTitle}` : siteTitle;
  const currentURL = new URL(location.href, base);
  const guideURL = new URL('fabric/themes/boardgames/docs/WALKTHROUGH.md', base).href;
  const previewURL = new URL('fabric/themes/boardgames/', base).href;
  const homeURL = sourcePreview && currentURL.pathname.startsWith(new URL(previewURL).pathname) ? previewURL : base.href;
  const listeners = [];
  let alive = true, loading = 0, inputTicket = 0, inputKey = null;
  let disposeInput = () => {}, disposeExtras = () => {}, extrasStarted = false;
  let manifest, games = [], stats = new Map(), schema, picker, played, pickerError = '', playedError = '', chosen = null, choiceTrigger = null;
  let pickerPending = !!options.weaves?.picker, playedPending = !!options.weaves?.played;
  let catalogSnapshot = null, pendingPlayedFocus = null;
  let view = 'shelf';
  const preferenceKey = `knott:boardgames:view:${base.href}`;
  try { storage ??= globalThis.localStorage; if (storage?.getItem(preferenceKey) === 'table') view = 'table'; } catch {}

  function listen(node, event, handler) {
    if (!node) return;
    node.addEventListener(event, handler);
    listeners.push(() => node.removeEventListener(event, handler));
  }
  function setupLink(host, label) {
    const link = make('a', label, 'bg-button bg-button-quiet');
    link.href = guideURL; link.target = '_blank'; link.rel = 'noopener';
    host.replaceChildren(link);
  }
  for (const link of doc.querySelectorAll('[data-bg-home]')) link.href = homeURL;

  function hrefFor(game) {
    const href = knotHref(manifest, options.games, game, {basePath});
    if (!href || !sourcePreview) return href;
    const preview = new URL('fabric/themes/boardgames/knot.html', base);
    preview.searchParams.set('game', game.id);
    return preview.href;
  }
  function cover(game, className = 'bg-cover') {
    const frame = make('div', undefined, className);
    const fallback = make('span', titleOf(game), 'bg-cover-name');
    fallback.title = titleOf(game);
    frame.append(fallback);
    const url = resolveContentURL(game[fields.games.image], {basePath, image: true});
    if (url) {
      const image = make('img');
      image.alt = ''; image.loading = page === 'detail' ? 'eager' : 'lazy'; image.decoding = 'async';
      image.referrerPolicy = 'no-referrer';
      // Keep a real layout box for native lazy loading; the name stays visible
      // until the cover has loaded, and returns if the image fails.
      image.addEventListener('load', () => { fallback.hidden = true; });
      image.addEventListener('error', () => { image.hidden = true; fallback.hidden = false; });
      frame.append(image); image.src = url;
    }
    return frame;
  }
  function badge(game) {
    const record = stats.get(game.id);
    const value = record.unplayed ? 'Unplayed' : record.neglected ? 'Neglected' : 'Recent';
    const node = make('span', value, 'bg-badge');
    node.dataset.state = record.unplayed ? 'unplayed' : record.neglected ? 'neglected' : 'recent';
    return node;
  }
  function gameTitle(game, tag = 'span') {
    const href = hrefFor(game), node = make(href ? 'a' : tag, titleOf(game));
    if (href) node.href = href;
    return node;
  }
  function filters() {
    return {query: $('search')?.value || '', players: $('players')?.value || '', category: $('category')?.value || '', neglected: !!$('neglected')?.checked};
  }
  function visibleGames() {
    const values = filters();
    if (values.players && (!Number.isInteger(Number(values.players)) || Number(values.players) < 1)) return [];
    return filterGames(games, stats, values, modelOptions);
  }
  function candidates() { return picker ? select(visibleGames(), picker) : []; }
  function draftStatus() {
    const state = client.status();
    const node = $('drafts'); if (!node) return;
    if (!state.storageAvailable || state.storageWarning) {
      node.textContent = state.storageWarning || 'Changes last for this visit only. Open Workbench to export them.';
    } else node.textContent = state.dirtyCount ? `${plural(state.dirtyCount, 'file')} with local changes. Open Workbench to publish.` : '';
  }
  async function bindPlayed(game) {
    const host = $('played'); if (!host) return;
    const id = options.weaves?.played || '', key = JSON.stringify([game.id, id, played, playedError, playedPending]);
    if (key === inputKey) return; // Preserve the Input's completed state on history refresh.
    inputKey = key;
    const ticket = ++inputTicket;
    disposeInput(); disposeInput = () => {};
    if (playedPending) {
      const message = make('p', 'Loading Played…', 'knott-weave-status'); message.setAttribute('role', 'status');
      host.replaceChildren(message); return;
    }
    if (!played) {
      setupLink(host, 'Set up Played');
      if (playedError) { const message = make('p', playedError, 'knott-weave-status'); message.setAttribute('role', 'status'); host.prepend(message); }
      return;
    }
    const section = make('section', undefined, 'knott-weave');
    // Loom lets the author name this page value. The selected game supplies it;
    // preview values and fixed game IDs are never substituted into live writes.
    const context = {[played.values[fields.plays.game].context]: game.id};
    section.dataset.knottWeave = id;
    section.dataset.knottContext = JSON.stringify(context);
    host.replaceChildren(section);
    const dispose = await mountWeave(section, {knott: client, writer: client, config: played, context, basePath});
    if (!alive || ticket !== inputTicket) dispose();
    else disposeInput = dispose;
  }
  function clearChoice({restoreFocus = false} = {}) {
    const trigger = choiceTrigger;
    choiceTrigger = null; pendingPlayedFocus = null;
    chosen = null; inputKey = null; inputTicket++;
    disposeInput(); disposeInput = () => {};
    if ($('selection')) $('selection').hidden = true;
    $('played')?.replaceChildren();
    if (restoreFocus) (trigger && doc.documentElement.contains(trigger) ? trigger : $('pick'))?.focus();
  }
  async function showChoice(game, focus = false, trigger = null) {
    chosen = game;
    if (trigger) choiceTrigger = trigger;
    const record = stats.get(game.id);
    $('selection').hidden = false;
    $('selected-title').textContent = titleOf(game);
    $('selected-meta').textContent = `${playerLabel(game, modelOptions)} players · ${plural(record.count, 'play')} · ${record.lastPlayed ? `Last ${dateLabel(record.lastPlayed)}` : 'Not yet played'}`;
    const link = $('selected-link'), href = hrefFor(game);
    link.hidden = !href; if (href) link.href = href;
    await bindPlayed(game);
    if (focus && chosen?.id === game.id) {
      if (playedPending) pendingPlayedFocus = {id: game.id, trigger};
      else $('played')?.querySelector('button, a')?.focus();
    }
  }
  function chooseButton(game) {
    const button = make('button', undefined, 'bg-button bg-button-quiet bg-log-play');
    button.type = 'button'; button.setAttribute('aria-label', `Log a play of ${titleOf(game)}`); button.title = `Log a play of ${titleOf(game)}`;
    button.append(icon(doc, 'plus'));
    button.addEventListener('click', () => { showChoice(game, true, button).catch(showError); });
    return button;
  }
  function statistic(symbol, value, description) {
    const node = make('span', undefined, 'bg-stat');
    node.setAttribute('role', 'img'); node.setAttribute('aria-label', description); node.title = description;
    node.append(icon(doc, symbol), make('span', value));
    return node;
  }
  function renderShelf(records) {
    const list = make('ul', undefined, 'bg-shelf');
    for (const game of records) {
      const card = make('li', undefined, 'bg-card'), href = hrefFor(game);
      const face = make(href ? 'a' : 'div', undefined, 'bg-card-link');
      face.title = titleOf(game); face.setAttribute('aria-label', titleOf(game));
      if (href) face.href = href;
      face.append(cover(game));
      const heading = make('h2', titleOf(game), 'bg-card-title'); heading.title = titleOf(game);
      const record = stats.get(game.id);
      const meta = make('p', undefined, 'bg-card-meta');
      const state = record.unplayed ? 'Unplayed' : record.neglected ? 'Neglected' : 'Recent';
      const total = statistic(record.neglected && !record.unplayed ? 'neglected' : 'plays', String(record.count), `${plural(record.count, 'play')} · ${state}${record.lastPlayed ? ` · Last played ${dateLabel(record.lastPlayed)}` : ''}`);
      total.dataset.state = state.toLowerCase();
      meta.append(statistic('players', playerLabel(game, modelOptions), `${playerLabel(game, modelOptions)} players`), total);
      if (game[fields.games.available] === false) {
        const unavailable = statistic('unavailable', '', 'Unavailable');
        unavailable.setAttribute('class', 'bg-stat bg-card-availability'); meta.append(unavailable);
      }
      const info = make('div', undefined, 'bg-card-info'); info.append(heading, meta);
      const copy = make('div', undefined, 'bg-card-copy'); copy.append(info, chooseButton(game));
      card.append(face, copy); list.append(card);
    }
    return list;
  }
  function renderTable(records) {
    const wrap = make('div', undefined, 'bg-table-wrap'), table = make('table', undefined, 'bg-table');
    wrap.tabIndex = 0; wrap.setAttribute('role', 'region'); wrap.setAttribute('aria-label', 'Games table; scroll horizontally for all columns');
    const caption = make('caption', 'Board-game catalog', 'bg-sr-only');
    const head = make('thead'), headings = make('tr');
    for (const label of ['Game', 'Players', 'Type', 'Plays', 'Last played', 'Status', 'Play']) {
      const cell = make('th', label); cell.scope = 'col'; headings.append(cell);
    }
    head.append(headings);
    const body = make('tbody');
    for (const game of records) {
      const record = stats.get(game.id), row = make('tr'), title = make('th'); title.scope = 'row'; title.append(gameTitle(game)); row.append(title);
      for (const value of [playerLabel(game, modelOptions), typesOf(game).join(' / ') || '—', String(record.count), dateLabel(record.lastPlayed)]) row.append(make('td', value));
      const state = make('td'); state.append(badge(game)); if (game[fields.games.available] === false) state.append(make('span', 'Unavailable', 'bg-meta')); row.append(state);
      const action = make('td'); action.append(chooseButton(game)); row.append(action); body.append(row);
    }
    table.append(caption, head, body); wrap.append(table); return wrap;
  }
  function renderCatalog() {
    const records = visibleGames(), root = $('collection');
    root.replaceChildren(records.length ? (view === 'table' ? renderTable(records) : renderShelf(records)) : make('p', 'No games match these filters.', 'bg-empty'));
    $('summary').textContent = `${records.length} of ${plural(games.length, 'game')}`;
    for (const button of doc.querySelectorAll('[data-bg-view]')) button.setAttribute('aria-pressed', String(button.dataset.bgView === view));
    if (layout.count) {
      const current = filters(), active = [current.players, current.category, current.neglected].filter(Boolean).length;
      layout.count.textContent = String(active); layout.count.hidden = !active;
      layout.summary?.setAttribute('aria-label', active ? `Filters, ${active} active` : 'Filters');
    }
    renderPicker(records);
  }
  function renderPicker(records = visibleGames()) {
    const eligible = picker ? select(records, picker) : [];
    $('pick').disabled = !eligible.length;
    $('picker-status').setAttribute('class', `bg-note bg-picker-status${picker && eligible.length ? ' bg-sr-only' : ''}`);
    if (picker) {
      const icon = $('pick').querySelector('svg');
      const label = picker.buttonLabel || 'Pick a game';
      if ($('pick').textContent !== label) $('pick').replaceChildren(...(icon ? [icon] : []), make('span', label));
      $('picker-status').textContent = eligible.length ? `${plural(eligible.length, 'eligible game')}` : 'No eligible games. Adjust the filters or the picker’s conditions.';
    } else if (pickerPending) {
      $('picker-status').textContent = 'Loading picker…';
    } else {
      const message = make('span', `${pickerError || 'Choose a saved Randomiser in the theme settings.'} `);
      const link = make('a', 'Set up picker'); link.href = guideURL;
      $('picker-status').replaceChildren(message, link);
    }
  }
  async function renderDetail(game, ticket) {
    const detailSchema = {...schema, presentation: {...schema.presentation, detail: schema.presentation?.detail?.filter(key => key !== fields.games.image) || schema.fields.map(field => field.name).filter(key => ![schema.presentation?.primary || fields.games.title, fields.games.image].includes(key))}};
    const referenceFields = {}, related = new Map();
    const refFields = schema.fields.filter(field => field.type === 'reference');
    for (const field of refFields) {
      if (!related.has(field.string)) related.set(field.string, field.string === options.games
        ? Promise.resolve([games, schema]) : Promise.all([client.get(field.string), client.schema(field.string)]));
    }
    const [relations] = await Promise.all([
      resolveRelations(client, options.games, schema, {basePath, config: manifest, records: games}),
      Promise.all(refFields.map(async field => {
        const [records, structure] = await related.get(field.string);
        const labelKey = field.display || structure.presentation?.primary || structure.fields[0]?.name || 'id';
        referenceFields[field.name] = Object.fromEntries(records.map(record => [record.id, {
          label: String(record[labelKey] ?? record.id), href: knotHref(manifest, field.string, record, {basePath})
        }]));
      }))
    ]);
    const content = renderKnotDetails(detailSchema, game, {basePath, referenceFields, relations});
    if (!alive || ticket !== loading) return;
    $('title').textContent = titleOf(game);
    if (sourcePreview) doc.title = `${titleOf(game)} · ${siteTitle}`;
    $('cover').replaceChildren(cover(game, 'bg-cover bg-cover-detail'));
    const record = stats.get(game.id), list = make('dl', undefined, 'bg-stats');
    for (const [label, value] of [['Plays', String(record.count)], ['Last played', dateLabel(record.lastPlayed)], ['Since then', record.gap === null ? 'Not yet played' : plural(record.gap, 'play')]]) {
      const item = make('div'); item.append(make('dt', label), make('dd', value)); list.append(item);
    }
    const state = make('p', undefined, 'bg-meta'); state.append(badge(game)); if (game[fields.games.available] === false) state.append(make('span', ' · Unavailable'));
    $('stats').replaceChildren(list, state);
    // The existing safe renderer keeps Notes/links in step with this browser's
    // drafts. Generated HTML remains the no-JavaScript/error fallback.
    $('static').innerHTML = content;
    $('detail').hidden = false;
    const back = $('back'); if (back) back.href = sourcePreview ? previewURL : `${basePath}${stringPath(manifest, options.games) || ''}/`.replace(/\/{2,}/g, '/');
    bindPlayed(game).catch(showError);
  }
  function showError(error) {
    if (!alive) return;
    $('status').textContent = `Could not load the catalog: ${error.message || error}`;
  }
  async function refresh() {
    const ticket = ++loading;
    try {
      const config = await client.config();
      if (!config.strings?.[options.games] || !config.strings?.[options.plays]) throw new Error('Check the Games and Play history String keys in settings.js.');
      // Start independent reads together. Attach rejection handlers immediately:
      // supplementary failures must never hide an otherwise usable shelf.
      const settled = promise => Promise.resolve(promise).then(value => ({value}), error => ({error}));
      const needsPicker = page === 'catalog' && !!options.weaves?.picker;
      const schemaTask = settled(page === 'detail' || needsPicker ? client.schema(options.games) : Promise.resolve(null));
      const weaveTask = settled(needsPicker || options.weaves?.played ? loadWeaves(client) : Promise.resolve([]));
      const playSchemaTask = settled(options.weaves?.played ? client.schema(options.plays) : Promise.resolve(null));
      const [nextGames, plays] = await Promise.all([client.get(options.games), client.get(options.plays)]);
      const nextStats = playStats(nextGames, plays, options.recentPlays, modelOptions);
      if (!alive || ticket !== loading) return;
      manifest = config; games = nextGames; stats = nextStats;
      $('status').textContent = ''; draftStatus();
      let detailContext = {};
      if (page === 'catalog') {
        // Other published Strings retain their generic static content.
        const path = currentURL.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/');
        const ownRoute = stringPath(manifest, options.games);
        if (!sourcePreview && path !== basePath && path !== `${basePath}${ownRoute}/`) return;
        $('title').textContent = siteTitle;
        const hint = $('help')?.querySelector('p');
        if (hint) hint.textContent = `Not played in the last ${options.recentPlays} recorded plays across this collection. Never-played games are included.`;
        const snapshot = JSON.stringify([config, nextGames, plays]);
        if (snapshot !== catalogSnapshot || $('catalog').hidden) {
          const selectedCategory = $('category').value;
          $('category').replaceChildren(); const any = make('option', 'All types'); any.value = ''; $('category').append(any);
          for (const value of [...new Set(games.flatMap(typesOf))].sort((a, b) => a.localeCompare(b))) { const option = make('option', value); option.value = value; $('category').append(option); }
          $('category').value = [...$('category').options].some(item => item.value === selectedCategory) ? selectedCategory : '';
          renderCatalog(); catalogSnapshot = snapshot;
        }
        $('catalog').hidden = false; $('static').hidden = true;
        if (chosen) { const current = games.find(game => game.id === chosen.id); if (current) await showChoice(current); else clearChoice(); }
      } else {
        const gameSchema = await schemaTask;
        if (!alive || ticket !== loading) return;
        if (gameSchema.error) throw gameSchema.error;
        schema = gameSchema.value;
        const game = resolveGame(manifest, games, currentURL.pathname, {basePath, source: options.games, sourcePreview, previewId: currentURL.searchParams.get('game')});
        if (game) { detailContext = {knotId:game.id,stringId:options.games}; await renderDetail(game, ticket); }
        else if (sourcePreview) $('status').textContent = 'Choose a page-enabled game from the shelf to preview its details.';
      }
      if (!alive || ticket !== loading) return;
      // Resolve controls independently, without reconstructing the catalogue.
      // Only the current refresh may install controls; newer drafts win races.
      const pickerReady = async () => {
        if (page !== 'catalog') return;
        let next = null, problem = '';
        if (options.weaves?.picker) try {
          const [saved, structure] = await Promise.all([weaveTask, schemaTask]);
          if (saved.error) throw saved.error;
          if (structure.error) throw structure.error;
          next = saved.value.find(item => item.id === options.weaves.picker);
          if (!next) throw new Error('The saved picker could not be found.');
          if (next.type !== 'randomiser' || next.source !== options.games) throw new Error('Choose a Randomiser using the Games String.');
          validateWeave(next, structure.value);
        } catch (error) { problem = error.message; next = null; }
        if (!alive || ticket !== loading) return;
        picker = next; pickerError = problem; pickerPending = false; renderPicker();
      };
      const playedReady = async () => {
        let next = null, problem = '';
        if (options.weaves?.played) try {
          const saved = await weaveTask;
          if (saved.error) throw saved.error;
          next = saved.value.find(item => item.id === options.weaves.played);
          if (!next) throw new Error('The saved Played weave could not be found.');
          const structure = await playSchemaTask;
          if (structure.error) throw structure.error;
          checkPlayedWeave(next, structure.value, options.plays, fields);
        } catch (error) { problem = error.message; next = null; }
        if (!alive || ticket !== loading) return;
        played = next; playedError = problem; playedPending = false;
        const game = games.find(item => item.id === (page === 'catalog' ? chosen?.id : detailContext.knotId));
        if (game) {
          try { await bindPlayed(game); } catch (error) { if (ticket === loading) showError(error); return; }
          const focus = pendingPlayedFocus;
          if (focus?.id === game.id && chosen?.id === game.id && alive && ticket === loading) {
            pendingPlayedFocus = null;
            // Do not steal focus if the user has already moved to another control.
            if (!doc.activeElement || doc.activeElement === doc.body || doc.activeElement === focus.trigger) $('played')?.querySelector('button, a')?.focus();
          }
        }
      };
      const extrasReady = async () => {
        const extras = $('extra-weaves');
        if (!alive || ticket !== loading || extrasStarted || !extras || (page === 'detail' && !detailContext.knotId)) return;
        extrasStarted = true;
        try {
          const dispose = await mountWeaves(extras, {knott: client, writer: client, basePath, context:detailContext});
          if (alive) disposeExtras = dispose; else dispose();
        } catch (error) { extrasStarted = false; if (ticket === loading) showError(error); }
      };
      await Promise.all([pickerReady(), playedReady(), extrasReady()]);
    } catch (error) {
      if (!alive || ticket !== loading) return;
      showError(error); catalogSnapshot = null; manifest = null;
      picker = null; played = null; pickerPending = !!options.weaves?.picker; playedPending = !!options.weaves?.played;
      if (page === 'catalog') clearChoice(); else { inputKey = null; inputTicket++; disposeInput(); disposeInput = () => {}; $('played')?.replaceChildren(); }
      if ($('pick')) $('pick').disabled = true;
      if ($('catalog')) $('catalog').hidden = true;
      if ($('detail')) $('detail').hidden = true;
      $('static').hidden = false;
    }
  }
  if (page === 'catalog') {
    listen(layout.clear, 'click', () => clearChoice({restoreFocus: true}));
    listen(layout.filters, 'keydown', event => {
      if (event.key !== 'Escape' || !layout.filters.open) return;
      event.preventDefault(); layout.filters.open = false; layout.summary?.focus();
    });
    listen(doc, 'pointerdown', event => {
      if (layout.filters?.open && !layout.filters.contains(event.target)) layout.filters.open = false;
    });
    for (const [hook, event] of [['search', 'input'], ['players', 'input'], ['category', 'change'], ['neglected', 'change']]) listen($(hook), event, () => {
      if (!manifest) return;
      clearChoice(); renderCatalog();
    });
    for (const button of doc.querySelectorAll('[data-bg-view]')) listen(button, 'click', () => {
      view = button.dataset.bgView; try { storage?.setItem(preferenceKey, view); } catch {}
      if (manifest) renderCatalog();
    });
    listen($('pick'), 'click', () => {
      if (!picker || !candidates().length) return;
      // Loom's saved conditions/selection apply within the current theme filters.
      // This custom picker still displays a single selected game.
      const result = runWeave({...picker, resultCount: 1}, visibleGames());
      if (result.result) showChoice(result.result, false, $('pick')).catch(showError);
    });
  }
  const unsubscribe = client.subscribe('*', refresh);
  await refresh();
  return () => { alive = false; loading++; inputTicket++; unsubscribe(); disposeInput(); disposeExtras(); disposeAppearance(); listeners.forEach(dispose => dispose()); };
}

if (typeof document !== 'undefined' && document.querySelector('[data-bg-page]')) {
  mountBoardgames().catch(error => {
    const status = document.querySelector('[data-bg-status]');
    if (status) status.textContent = `Could not start the catalog: ${error.message}`;
  });
}
