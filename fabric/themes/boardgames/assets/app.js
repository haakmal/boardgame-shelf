import {loadThemeContract, applyThemeOverrides} from '../../../../knott/core/theme-contract.js?v=04.15';
import {applyThemeChromeSettings} from '../../../../knott/core/theme-chrome.js?v=04.14.3';
// Board-game presentation only. Knott supplies data, saved rules and Input writes.
import {createKnott} from '../../../../knott/core/knott.js?v=0.6.0-rc.5&patch=04.16';
import {knotHref, stringPath} from '../../../../knott/core/routes.js';
import {resolveContentURL, renderKnotDetails} from '../../../../knott/core/content.js?v=04.14.1';
import {resolveRelations} from '../../../../knott/core/relations.js';
import {loadWeaves, validateWeave, select, mountHeadlessWeave, createThreadRegistry, mountWeave, mountWeaves} from '../../../weaves/runtime.js?v=0.6.0-rc.5&patch=04.15';
import {playStats, orderedPlays, filterGames, playerLabel, resolveGame, durationLabel, sortGames} from './model.js?v=boardgames-01.10.1';
import {resolveFields} from './fields.js?v=boardgames-01.10.1';
import {settings} from '../settings.js?v=boardgames-01.11';
import {icon} from './icons.js?v=boardgames-01.13';
import {prepareLayout} from './layout.js?v=boardgames-01.13';
import {mountAppearance} from './appearance.js?v=boardgames-01.13';

const siteRoot = new URL('../../../../', import.meta.url);
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const dates = new Intl.DateTimeFormat('en', {dateStyle: 'medium', timeZone: 'UTC'});
const dateLabel = value => value ? dates.format(new Date(`${value}T00:00:00Z`)) : 'Not yet';

function checkPlayedWeave(config, schema, source, fields) {
  if (config.type !== 'form') throw new Error('Played: choose Type → Input in Loom.');
  if (config.source !== source) throw new Error(`Played: choose the Play history String (${source}) in Loom.`);
  const countField = fields.plays.players;
  const contextual = config.control === 'form' || (![fields.plays.game, fields.plays.date].includes(countField) && !!config.values?.[countField]?.context);
  if (config.control !== 'button' && !(config.control === 'form' && config.fields?.length === 1 && config.fields[0] === countField)) throw new Error('Played: choose Control → Button, or Form with only the Players field in Loom.');
  if ((config.mode || 'create') !== 'create') throw new Error('Played: choose Action → Add entry in Loom.');
  validateWeave(config, schema);
  const label = name => schema.fields.find(field => field.name === name)?.label || name;
  const gameKey = config.values?.[fields.plays.game]?.context;
  if (!gameKey) throw new Error(`Played: set Values → ${label(fields.plays.game)} to Page value, with a name such as gameId.`);
  if (config.values?.[fields.plays.date]?.preset !== 'today') throw new Error(`Played: set Values → ${label(fields.plays.date)} to Today.`);
  for (const [field, value] of Object.entries(config.values || {})) {
    if (field === countField && contextual) {
      if (value?.context === gameKey || config.control === 'form') throw new Error('Played: Players must be entered separately from Game. For a Form leave Players without a supplied value.');
      continue;
    }
    if (field !== fields.plays.game && value?.context && value.context !== gameKey) {
      throw new Error(`Played: the theme supplies Game and can prompt for Players only. Set ${field} to a fixed value or remove its page value.`);
    }
  }
  if (!contextual) return config;
  const count = schema.fields.find(field => field.name === countField);
  if (count?.type !== 'number' || [fields.plays.game, fields.plays.date].includes(countField)) throw new Error('Played: map Players to a separate Number field in Play history.');
  if (count.visibleWhen?.length) throw new Error('Played: the contextual Players field must be unconditionally visible.');
  // Adapt a saved Page value button into a visible Input form for this placement only.
  // All writes, validation feedback, completion state and Push receipts remain Knott-owned.
  const values = {...config.values}; delete values[countField];
  const form = {...config, control:'form', fields:[countField], values};
  validateWeave(form, schema);
  return form;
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
  // Resolve explicit project overrides once per mount. Keep the legacy source
  // title readable while the manifest loads, including on failure.
  if(!doc.querySelector('meta[name="knott-built"]'))doc.title=main.dataset.bgPage==='detail'?`Game · ${options.title || 'The boardgame shelf'}`:String(options.title || 'The boardgame shelf');
  let initialConfig, initialError, configurationError, themeContract;
  try {
    initialConfig=await client.config();
    applyThemeChromeSettings(doc,initialConfig,'boardgames');
    const saved=initialConfig.fabric?.themeSettings?.boardgames;
    if(saved){
      themeContract=await loadThemeContract(client,'boardgames');
      if(!themeContract)throw new Error('Boardgame Shelf settings require its theme.yaml contract.');
      options=applyThemeOverrides(themeContract,options,saved);
    }
  } catch(error){initialError=error;if(initialConfig)configurationError=error;}
  let initialPending=true;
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
  let manifest, games = [], history = [], stats = new Map(), schema, picker, played, pickerError = '', playedError = '', chosen = null, choiceTrigger = null;
  let pickerPending = !!options.weaves?.picker, playedPending = !!options.weaves?.played;
  let catalogSnapshot = null, pendingPlayedFocus = null;
  let view = 'shelf', order = 'title', renderedKey = null, hasDuration = false;
  const threads = createThreadRegistry({knott: client});
  let localContribution = false;
  let thread, stopThread = () => {}, filterDispose = () => {}, filterKey = null, connectedFilter = false, filterPending = page==='catalog' && !!options.weaves?.filters;
  let pickerMount = null, pickerKey = null, pickerEpoch = 0, drawEpoch = 0, drawCount = 1, shortlist = [], filterFixed = false, filterEpoch = 0;
  const threadName = options.thread || 'shelf';
  const controls = {};
  function control(name, tag, label, parent) {
    const node=make(tag); node.dataset[`bg${name[0].toUpperCase()}${name.slice(1)}`]='';
    node.setAttribute('aria-label',label); parent?.append(node); controls[name]=node; return node;
  }
  function optionList(node, items) {for(const [value,label] of items){const item=make('option',label);item.value=value;node.append(item);}}
  if(page==='catalog') {
    const panel=layout.filters?.querySelector('.bg-filter-panel') || layout.filters || $('catalog');
    const field=(name,label,tag='input')=>{const wrapper=make('label',undefined,'bg-field bg-new-filter');wrapper.append(make('span',label));const node=control(name,tag,label,wrapper);panel.append(wrapper);return node;};
    const duration=field('duration','Time available (min)');duration.type='number';duration.min='1';duration.step='1';duration.placeholder='Any';duration.parentElement.hidden=true;
    const history=field('history','Play history','select');optionList(history,[['','All games'],['unplayed','Unplayed only']]);history.value='';
    const availability=field('availability','Availability','select');optionList(availability,[['','All games'],['yes','Available only']]);availability.value='';
    controls.filterHost=make('section',undefined,'knott-weave bg-connected-filter');controls.filterHost.hidden=true;panel.append(controls.filterHost);
    controls.filterMessage=make('p',filterPending?'Loading saved filters…':'','bg-note bg-filter-message');controls.filterMessage.setAttribute('role','status');panel.append(controls.filterMessage);
    controls.reset=control('reset','button','Clear filters',panel);controls.reset.type='button';controls.reset.textContent='Clear filters';controls.reset.className='bg-button bg-button-quiet';
    const heading=$('summary')?.closest('.bg-list-heading') || $('summary')?.parentElement;
    const presentation=make('div',undefined,'bg-presentation-controls');
    const sort=control('sort','select','Sort games',presentation);optionList(sort,[['title','Alphabetical'],['shortest','Shortest'],['longest','Longest'],['least','Least played'],['most','Most played'],['recent','Recently played'],['unplayed','Never played first']]);sort.value='title';
    const switcher=main.querySelector('.bg-view-switch');if(switcher)presentation.append(switcher);
    if(heading?.className?.includes('bg-list-heading'))heading.append(presentation);else $('summary')?.after(presentation);
    controls.active=make('div',undefined,'bg-active-filters');if(heading?.className?.includes('bg-list-heading'))heading.after(controls.active);else $('summary')?.after(controls.active);
    const count=control('drawCount','select','Games per draw');count.className='bg-draw-count';count.hidden=true;$('pick')?.after(count);
    controls.shortlist=make('section',undefined,'bg-shortlist');controls.shortlist.hidden=true;controls.shortlist.setAttribute('aria-label','Random game shortlist');$('selection')?.after(controls.shortlist);
  }
  // Headless bindings are optional and load only when used. Existing Weaves
  // remain the default; no preview panel or Chain-specific layout is mounted.
  const playChainId=typeof options.playChain==='string'?options.playChain.trim():'';
  const pickerChainId=typeof options.pickerChain==='string'?options.pickerChain.trim():'';
  let pickerSession=null, pickerPlan=null, chosenPlayers=null;
  if(page==='catalog'&&pickerChainId){
    const players=control('pickerPlayers','input','Players for game picker');players.type='number';players.min='1';players.step='1';players.value='';players.placeholder='Players';players.className='bg-draw-count bg-picker-players';
    $('pick')?.after(players);players.hidden=true;
  }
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
      image.referrerPolicy = 'no-referrer'; image.setAttribute('data-knott-image','');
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
    return {query: $('search')?.value || '', players: connectedFilter?'':$('players')?.value || '', category: connectedFilter?'':$('category')?.value || '', neglected: !!$('neglected')?.checked,
      duration:connectedFilter?'':controls.duration?.value||'', unplayed:controls.history?.value==='unplayed', available:!connectedFilter&&controls.availability?.value==='yes'};
  }
  function localMatches() {
    const values=filters();
    if(values.players && (!Number.isInteger(Number(values.players)) || Number(values.players)<1))return [];
    return filterGames(games,stats,values,modelOptions);
  }
  function applyLocalFilters() {
    if(!thread)return;
    const values=filters();
    if(!Object.values(values).some(Boolean)) {localContribution=false;thread.clearFilters('boardgame-shelf');return;}
    const ids=localMatches().map(g=>({field:'id',operator:'eq',value:g.id}));
    // Explicit inclusion preserves exact legacy search and history semantics. A
    // new source record cannot match until its play history has been evaluated.
    const rules=ids.length?[{any:ids}]:[{field:'id',operator:'empty'}];
    localContribution=true;thread.setFilters('boardgame-shelf',rules);
  }
  function threadFallback(snapshot) {
    // A schema read failure must not hide an otherwise usable legacy shelf.
    // Never bypass a configured or contributed external restriction.
    return snapshot?.status==='error' && !thread.sourceSnapshot() && !options.weaves?.filters && snapshot.contributionCount<=(localContribution?1:0);
  }
  function visibleGames() {
    const snapshot=thread?.snapshot();
    if(snapshot?.status==='error'&&!threadFallback(snapshot))return [];
    if(snapshot?.status==='ready') {
      const ids=new Set(snapshot.records.map(g=>g.id));
      return sortGames(games.filter(g=>ids.has(g.id)),stats,order,modelOptions);
    }
    return sortGames(localMatches(),stats,order,modelOptions);
  }
  function candidates(records=visibleGames()) {try{return picker ? select(records,picker,{schema:thread?.sourceSnapshot()?.schema}) : [];}catch(error){pickerError=error.message;return [];}}
  function clearShortlist(){drawEpoch++;pickerSession?.dispose();pickerSession=null;shortlist=[];if(controls.shortlist){controls.shortlist.hidden=true;controls.shortlist.replaceChildren();}}
  function updateFilterVisibility(){
    for(const node of [$('players'),$('category'),controls.duration,controls.availability]){
      if(!node)continue;const wrapper=node.closest('label')||node;wrapper.hidden=connectedFilter||(node===controls.duration&&!hasDuration);
    }
  }
  function connectedLabels(){
    if(!connectedFilter)return [];
    return [...controls.filterHost.querySelectorAll('fieldset')].flatMap(group=>{
      const label=group.querySelector('legend')?.textContent||'Filter';
      const values=[...group.querySelectorAll('input, select')].flatMap(node=>{
        if(node.type==='checkbox')return node.checked?[node.parentElement?.textContent?.trim()||node.value||'Yes']:[];
        return node.value?[node.value]:[];
      });
      return values.length?[`${label}: ${values.join(' / ')}`]:[];
    });
  }
  function filterSummary(){
    if(!controls.active)return;
    const values=filters(), labels=[];
    const add=(label,clear)=>{const b=make('button',label+' ×','bg-button bg-button-quiet');b.type='button';b.addEventListener('click',()=>{clear();changeFilters();});labels.push(b);};
    if(values.players)add(`${values.players} players`,()=>{$('players').value='';});
    if(values.category)add(values.category,()=>{$('category').value='';});
    if(values.duration)add(`Up to ${values.duration}m`,()=>{controls.duration.value='';});
    if(values.neglected)add('Neglected',()=>{$('neglected').checked=false;});
    if(values.unplayed)add('Unplayed',()=>{controls.history.value='';});
    if(values.available)add('Available',()=>{controls.availability.value='';});
    for(const label of connectedLabels())labels.push(make('span',label,'bg-active-label'));
    if(filterFixed)labels.push(make('span','Saved filter conditions active','bg-note'));
    if(filterPending)labels.push(make('span','Loading saved filters…','bg-note'));
    if(thread?.snapshot().status==='error')labels.push(make('span',`Thread unavailable: ${thread.snapshot().error}${threadFallback(thread.snapshot())?' Built-in catalogue only; picker unavailable.':''}`,'bg-note'));
    if(controls.filterMessage.textContent&&!filterPending)labels.push(make('span',controls.filterMessage.textContent,'bg-note'));
    controls.active.replaceChildren(...labels);controls.active.hidden=!labels.length;
    if(layout.count){const current=filters(),active=[current.players,current.category,current.neglected,current.duration,current.unplayed,current.available,...connectedLabels()].filter(Boolean).length;layout.count.textContent=String(active);layout.count.hidden=!active;layout.summary?.setAttribute('aria-label',active?`Filters, ${active} active`:'Filters');}
  }
  function changeFilters(){
    if(!manifest)return;
    if(pickerChainId)pickerError='';
    clearChoice();clearShortlist();
    const revision=thread?.snapshot().revision;
    applyLocalFilters();
    if(thread?.snapshot().revision===revision)renderCatalog();
  }
  async function bindFilter(saved,structure,ticket){
    if(page!=='catalog'||!options.weaves?.filters)return;
    let next,problem='';
    try{if(saved.error)throw saved.error;if(structure.error)throw structure.error;next=saved.value.find(w=>w.id===options.weaves.filters);
      if(!next||next.type!=='filter-controls'||next.source!==options.games||next.thread!==threadName)throw new Error(`Choose a Filter using ${options.games} and Thread ${threadName}.`);
      validateWeave(next,structure.value);
    }catch(error){problem=error.message;next=null;}
    if(!alive||ticket!==loading)return;
    const {presentation: ignoredPresentation,...behaviour}=next||{};const key=JSON.stringify([behaviour,problem]);if(key===filterKey)return;filterKey=key;filterPending=!!next;
    const epoch=++filterEpoch;filterDispose();filterDispose=()=>{};connectedFilter=!!next;filterFixed=!!next?.filters?.length;controls.filterHost.hidden=!next;controls.filterMessage.textContent=problem?`${problem} Using built-in filters.`:'';
    updateFilterVisibility();applyLocalFilters();
    if(next){try{const stop=await mountWeave(controls.filterHost,{knott:client,config:next,threads,basePath,presentation:'compact',onResult:()=>{if(alive)filterSummary();}});
      if(!alive||epoch!==filterEpoch){stop();return;}filterDispose=stop;const reset=controls.filterHost.querySelector('button');if(reset)reset.hidden=true;
    }catch(error){if(!alive||epoch!==filterEpoch)return;connectedFilter=false;filterFixed=false;controls.filterHost.hidden=true;controls.filterMessage.textContent=`${error.message} Using built-in filters.`;updateFilterVisibility();applyLocalFilters();}}
    if(alive&&epoch===filterEpoch){filterPending=false;renderCatalog();}
  }
  async function bindPicker(){
    const epoch=++pickerEpoch;pickerMount?.();pickerMount=null;renderPicker();
    if(!picker||!thread)return;
    try{const stop=await mountHeadlessWeave({knott:client,threads,config:{...picker,fromThread:threadName,resultCount:drawCount},onResult:()=>{},onStatus:state=>{if(!alive||epoch!==pickerEpoch)return;if(state.status==='error'){pickerError=state.error;$('pick').disabled=true;$('picker-status').textContent=state.error;}else if(state.status==='ready'){pickerError='';renderPicker();}}});
      if(!alive||epoch!==pickerEpoch){stop();return;}pickerMount=stop;renderPicker();
    }catch(error){if(alive&&epoch===pickerEpoch){pickerError=error.message;renderPicker();}}
  }
  function showShortlist(records,playerCount=null){
    clearChoice();shortlist=records;controls.shortlist.hidden=false;
    const heading=make('h2',`${plural(records.length,'game')} selected`),close=make('button','Close','bg-button bg-button-quiet');close.type='button';close.addEventListener('click',()=>{clearShortlist();$('pick').focus();});
    const header=make('div',undefined,'bg-shortlist-heading');header.append(heading,close);
    const rows=records.map(g=>{const row=make('div',undefined,'bg-shortlist-row'),copy=make('div');copy.append(gameTitle(g),make('p',`${playerLabel(g,modelOptions)} players${hasDuration?` · ${durationLabel(g,modelOptions)}`:''} · ${plural(stats.get(g.id).count,'play')}`,'bg-meta'));
      const choose=make('button','Choose','bg-button');choose.type='button';choose.addEventListener('click',()=>{if(!shortlist.includes(g))return;try{pickerSession?.choose(g.id);}catch(error){showError(error);return;}clearShortlist();showChoice(g,true,$('pick'),playerCount).catch(showError);});row.append(cover(g),copy,choose);return row;});
    controls.shortlist.replaceChildren(header,...rows);
  }
  function draftStatus() {
    const state = client.status();
    const node = $('drafts'); if (!node) return;
    if (!state.storageAvailable || state.storageWarning) {
      node.textContent = state.storageWarning || 'Changes last for this visit only. Open Workbench to export them.';
    } else node.textContent = state.dirtyCount ? `${plural(state.dirtyCount, 'file')} with local changes. Open Workbench to publish.` : '';
  }
  async function bindChainPlayed(host,game,ticket){
    const current=()=>alive&&ticket===inputTicket;
    let session,busy=false,closed=false;
    const form=make('form',undefined,'bg-chain-play-form');
    const label=make('label',undefined,'bg-field');label.append(make('span','Players'));
    const input=make('input');input.type='number';input.min='1';input.step='1';input.required=true;input.setAttribute('aria-label','Players');
    if(page==='catalog'&&chosen?.id===game.id&&chosenPlayers!==null)input.value=String(chosenPlayers);
    const min=game[fields.games.minPlayers],max=game[fields.games.maxPlayers];
    if(Number.isSafeInteger(min)&&min>0)input.min=String(min);
    if(Number.isSafeInteger(max)&&max>0)input.max=String(max);
    label.append(input);const submit=make('button','Record play','bg-button bg-button-primary');submit.type='submit';
    const status=make('p','','bg-note');status.setAttribute('role','status');form.append(label,submit);host.replaceChildren(form,status);
    const stop=()=>{closed=true;if(session&&!busy){session.dispose();session=null;}};disposeInput=stop;
    // Use the existing project writer, validating this contextual play before
    // staging it. Never substitute a different game, count or stale form.
    let expected;
    const writer={...client,async add(source,values){
      if(!current()||closed||source!==options.plays||values[fields.plays.game]!==game.id||values[fields.plays.players]!==expected)throw Error('The selected play changed. Reopen Played.');
      const latest=await client.get(options.games,game.id);if(!latest)throw Error('This game no longer exists.');
      const lo=latest[fields.games.minPlayers],hi=latest[fields.games.maxPlayers],known=n=>Number.isSafeInteger(n)&&n>0;
      if(!Number.isSafeInteger(expected)||expected<1||(known(lo)&&expected<lo)||(known(hi)&&expected>hi))throw Error(`Players must fit the supported range (${playerLabel(latest,modelOptions)}).`);
      if(!current()||closed)throw Error('The selected play changed. Reopen Played.');
      return client.add(source,values);
    }};
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(busy||closed||submit.disabled||!current())return;
      expected=Number(input.value);if(!input.value||!Number.isSafeInteger(expected)||expected<1){status.textContent='Enter a positive whole number of players.';return;}
      busy=true;submit.disabled=true;input.disabled=true;status.textContent='Recording…';
      try{
        const {openDirectPlay}=await import('./chains.js?v=boardgames-01.15');
        if(!current()||closed)return;
        session=await openDirectPlay({knott:client,writer,id:playChainId,options,fields});if(!current()||closed)return;
        const receipt=await session.record(game.id,expected);if(!receipt)throw Error('Play was not staged.');
        if(current()&&!closed){status.textContent='Play recorded locally. Open Workbench to publish.';submit.textContent='Recorded';}
      }catch(error){if(current()&&!closed){status.textContent=error.message;submit.disabled=false;input.disabled=false;}}
      finally{busy=false;if(session){session.dispose();session=null;}}
    });
  }
  async function bindPlayed(game) {
    const host = $('played'); if (!host) return;
    const id = options.weaves?.played || '', key = JSON.stringify(playChainId?[game.id,playChainId]:[game.id, id, played, playedError, playedPending]);
    if (key === inputKey) return; // Preserve the Input's completed state on history refresh.
    inputKey = key;
    const ticket = ++inputTicket;
    disposeInput(); disposeInput = () => {};
    if(playChainId){await bindChainPlayed(host,game,ticket);return;}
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
    const contextual = played.control === 'form';
    if (contextual) section.className += ' bg-play-context';
    // Validate the new session only; historical records may legitimately have
    // unknown counts or counts from before a game's supported range was edited.
    const writer = contextual ? {...client, async add(source, values) {
      const count = values[fields.plays.players];
      if (source !== options.plays || values[fields.plays.game] !== game.id) throw new Error('The selected game changed. Reopen Played.');
      const latest = await client.get(options.games, game.id);
      if (!latest) throw new Error('This game no longer exists.');
      if (count !== null && count !== undefined) {
        if (!Number.isSafeInteger(count) || count < 1) throw new Error('Players must be a positive whole number.');
        const min = latest[fields.games.minPlayers], max = latest[fields.games.maxPlayers];
        const known = n => Number.isSafeInteger(n) && n > 0;
        if (known(min) && known(max) && min > max) throw new Error('Review this game’s invalid player range in Workbench, or leave Players blank.');
        if ((known(min) && count < min) || (known(max) && count > max)) throw new Error(`Players must fit the supported range (${playerLabel(latest, modelOptions)}).`);
      }
      return client.add(source, values);
    }} : client;
    const dispose = await mountWeave(section, {knott: client, writer, config: played, context, basePath});
    if (!alive || ticket !== inputTicket) dispose();
    else disposeInput = dispose;
  }
  function clearChoice({restoreFocus = false} = {}) {
    const trigger = choiceTrigger;
    choiceTrigger = null; pendingPlayedFocus = null;
    chosen = null; chosenPlayers=null; inputKey = null; inputTicket++;
    disposeInput(); disposeInput = () => {};
    if ($('selection')) $('selection').hidden = true;
    $('played')?.replaceChildren();
    if (restoreFocus) (trigger && doc.documentElement.contains(trigger) ? trigger : $('pick'))?.focus();
  }
  async function showChoice(game, focus = false, trigger = null, playerCount=null) {
    if(focus||chosen?.id!==game.id)chosenPlayers=playerCount;
    chosen = game;
    if (trigger) choiceTrigger = trigger;
    const record = stats.get(game.id);
    $('selection').hidden = false;
    $('selected-title').textContent = titleOf(game);
    $('selected-meta').textContent = `${playerLabel(game, modelOptions)} players${hasDuration ? ` · ${durationLabel(game, modelOptions)}` : ''} · ${plural(record.count, 'play')} · ${record.lastPlayed ? `Last ${dateLabel(record.lastPlayed)}` : 'Not yet played'}`;
    const link = $('selected-link'), href = hrefFor(game);
    link.hidden = !href; if (href) link.href = href;
    await bindPlayed(game);
    if (focus && chosen?.id === game.id) {
      if (playedPending&&!playChainId) pendingPlayedFocus = {id: game.id, trigger};
      else ($('played')?.querySelector('input') || $('played')?.querySelector('button, a'))?.focus();
    }
  }
  function chooseButton(game) {
    const button = make('button', undefined, 'bg-button bg-button-quiet bg-log-play');
    button.type = 'button'; button.setAttribute('aria-label', `Log a play of ${titleOf(game)}`); button.title = `Log a play of ${titleOf(game)}`;
    button.append(icon(doc, 'plus'));
    button.addEventListener('click', () => { clearShortlist();showChoice(game, true, button).catch(showError); });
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
      meta.append(statistic('players', playerLabel(game, modelOptions), `${playerLabel(game, modelOptions)} players`));
      if(hasDuration)meta.append(statistic('clock',durationLabel(game,modelOptions),`Playing time ${durationLabel(game,modelOptions)}`));
      meta.append(total);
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
    for (const label of ['Game', 'Players', ...(hasDuration?['Time']:[]), 'Type', 'Plays', 'Last played', 'Status', 'Play']) {
      const cell = make('th', label); cell.scope = 'col'; headings.append(cell);
    }
    head.append(headings);
    const body = make('tbody');
    for (const game of records) {
      const record = stats.get(game.id), row = make('tr'), title = make('th'); title.scope = 'row'; title.append(gameTitle(game)); row.append(title);
      for (const value of [playerLabel(game, modelOptions), ...(hasDuration?[durationLabel(game,modelOptions)]:[]), typesOf(game).join(' / ') || '—', String(record.count), dateLabel(record.lastPlayed)]) row.append(make('td', value));
      const state = make('td'); state.append(badge(game)); if (game[fields.games.available] === false) state.append(make('span', 'Unavailable', 'bg-meta')); row.append(state);
      const action = make('td'); action.append(chooseButton(game)); row.append(action); body.append(row);
    }
    table.append(caption, head, body); wrap.append(table); return wrap;
  }
  function renderCatalog() {
    const records = visibleGames(), root = $('collection');
    const key=JSON.stringify([view,hasDuration,records,records.map(g=>stats.get(g.id)),manifest,thread?.snapshot().status==='error']);
    if(key!==renderedKey){renderedKey=key;root.replaceChildren(records.length ? (view === 'table' ? renderTable(records) : renderShelf(records)) : make('p', thread?.snapshot().status==='error'?'Shared filters could not be evaluated.': 'No games match these filters.', 'bg-empty'));}
    filterSummary();
    $('summary').textContent = `${records.length} of ${plural(games.length, 'game')}`;
    for (const button of doc.querySelectorAll('[data-bg-view]')) button.setAttribute('aria-pressed', String(button.dataset.bgView === view));
    renderPicker(records);
  }
  function renderPicker(records = visibleGames()) {
    if(pickerChainId){
      $('pick').disabled=!records.length||filterPending||thread?.snapshot().status!=='ready';
      $('picker-status').textContent=pickerError||`${plural(records.length,'catalogue game')}`;
      return;
    }
    const eligible = candidates(records);
    $('pick').disabled = !eligible.length || !pickerMount || !!pickerError || filterPending || thread?.snapshot().status!=='ready';
    $('picker-status').setAttribute('class', 'bg-note bg-picker-status');
    if (picker) {
      const icon = $('pick').querySelector('svg');
      const label = picker.buttonLabel || 'Pick a game';
      if ($('pick').textContent !== label) $('pick').replaceChildren(...(icon ? [icon] : []), make('span', label));
      $('picker-status').textContent = pickerError || (thread?.snapshot().status==='error'?`Thread unavailable: ${thread.snapshot().error}`:filterPending?'Loading saved filters…':eligible.length ? `${plural(eligible.length, 'eligible game')}` : 'No eligible games. Adjust the filters or the picker’s conditions.');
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
    const recent = orderedPlays(history.filter(play => play[fields.plays.game] === game.id), modelOptions).slice(0, 5);
    const recentPanel = make('details', undefined, 'bg-recent-plays');
    recentPanel.open = $('stats').querySelector('.bg-recent-plays')?.open || false;
    recentPanel.append(make('summary', 'Recent plays'));
    if (recent.length) {
      const sessions = make('ul');
      for (const play of recent) {
        const count = play[fields.plays.players], row = make('li');
        row.append(make('span', dateLabel(play[fields.plays.date])), make('span', Number.isSafeInteger(count) && count > 0 ? plural(count, 'player') : 'Players not recorded'));
        sessions.append(row);
      }
      recentPanel.append(sessions);
    } else recentPanel.append(make('p', 'No recorded plays yet.', 'bg-meta'));
    $('stats').replaceChildren(list, state, recentPanel);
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
      const first=initialPending;initialPending=false;
      if(configurationError)throw configurationError;
      if(first&&initialError)throw initialError;
      const config=first?initialConfig:await client.config();
      if(!first&&JSON.stringify(config.fabric?.themeSettings?.boardgames||null)!==JSON.stringify(initialConfig?.fabric?.themeSettings?.boardgames||null))throw new Error('Theme settings changed. Reload to apply them.');
      if (!config.strings?.[options.games] || !config.strings?.[options.plays]) throw new Error('Check the Games and Play history String keys in settings.js.');
      // Start independent reads together. Attach rejection handlers immediately:
      // supplementary failures must never hide an otherwise usable shelf.
      const settled = promise => Promise.resolve(promise).then(value => ({value}), error => ({error}));
      const needsPicker = page === 'catalog' && !pickerChainId && !!options.weaves?.picker;
      const needsFilter = page === 'catalog' && !!options.weaves?.filters;
      const schemaTask = settled(page === 'detail' || needsPicker || needsFilter ? client.schema(options.games) : Promise.resolve(null));
      const weaveTask = settled(needsPicker || needsFilter || (options.weaves?.played&&!playChainId) ? loadWeaves(client) : Promise.resolve([]));
      const playSchemaTask = settled(options.weaves?.played && !playChainId ? client.schema(options.plays) : Promise.resolve(null));
      const [nextGames, plays] = await Promise.all([client.get(options.games), client.get(options.plays)]);
      const nextStats = playStats(nextGames, plays, options.recentPlays, modelOptions);
      if (!alive || ticket !== loading) return;
      manifest = config; games = nextGames; history = plays; stats = nextStats;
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
        hasDuration=games.some(g=>durationLabel(g,modelOptions)!=='—');updateFilterVisibility();
        for(const item of controls.sort.options)if(['shortest','longest'].includes(item.value))item.disabled=!hasDuration;
        const snapshot = JSON.stringify([config, nextGames, plays]);
        if (snapshot !== catalogSnapshot || $('catalog').hidden) {
          const selectedCategory = $('category').value;
          $('category').replaceChildren(); const any = make('option', 'All types'); any.value = ''; $('category').append(any);
          for (const value of [...new Set(games.flatMap(typesOf))].sort((a, b) => a.localeCompare(b))) { const option = make('option', value); option.value = value; $('category').append(option); }
          $('category').value = [...$('category').options].some(item => item.value === selectedCategory) ? selectedCategory : '';
          applyLocalFilters();renderCatalog(); catalogSnapshot = snapshot;
        }
        $('catalog').hidden = false; $('static').hidden = true;
        if(!thread){thread=threads.open(threadName,options.games);applyLocalFilters();stopThread=thread.subscribe(state=>{if(!alive||!manifest)return;clearShortlist();renderCatalog();},{immediate:false});}
        await thread.ready();if(!alive||ticket!==loading)return;applyLocalFilters();renderCatalog();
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
        if(pickerChainId){pickerPending=false;renderPicker();return;}
        if (options.weaves?.picker) try {
          const [saved, structure] = await Promise.all([weaveTask, schemaTask]);
          if (saved.error) throw saved.error;
          if (structure.error) throw structure.error;
          next = saved.value.find(item => item.id === options.weaves.picker);
          if (!next) throw new Error('The saved picker could not be found.');
          if (next.type !== 'randomiser' || next.source !== options.games) throw new Error('Choose a Randomiser using the Games String.');
          validateWeave(next, structure.value);
          if(next.fromThread && next.fromThread!==threadName)throw new Error(`Picker must use Thread ${threadName}, or leave Thread blank.`);
        } catch (error) { problem = error.message; next = null; }
        if (!alive || ticket !== loading) return;
        const key=JSON.stringify([next,problem]);picker=next;pickerError=problem;pickerPending=false;
        if(key!==pickerKey){pickerKey=key;drawCount=next?.resultCount||1;controls.drawCount.replaceChildren();optionList(controls.drawCount,[...new Set([1,3,5,drawCount])].sort((a,b)=>a-b).map(n=>[String(n),`${plural(n,'game')}`]));controls.drawCount.value=String(drawCount);controls.drawCount.hidden=!next;clearShortlist();await bindPicker();}else renderPicker();
      };
      const playedReady = async () => {
        let next = null, problem = '';
        if(playChainId){playedPending=false;return;}
        if (options.weaves?.played) try {
          const saved = await weaveTask;
          if (saved.error) throw saved.error;
          next = saved.value.find(item => item.id === options.weaves.played);
          if (!next) throw new Error('The saved Played weave could not be found.');
          const structure = await playSchemaTask;
          if (structure.error) throw structure.error;
          next = checkPlayedWeave(next, structure.value, options.plays, fields);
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
            if (!doc.activeElement || doc.activeElement === doc.body || doc.activeElement === focus.trigger) ($('played')?.querySelector('input') || $('played')?.querySelector('button, a'))?.focus();
          }
        }
      };
      const extrasReady = async () => {
        const extras = $('extra-weaves');
        if (!alive || ticket !== loading || extrasStarted || !extras || (page === 'detail' && !detailContext.knotId)) return;
        extrasStarted = true;
        try {
          const regionId=page==='catalog'?'collection_extras':'game_extras';
          const placements=initialConfig?.fabric?.themeSettings?.boardgames?.regions?.[regionId];
          // Keep existing authored extra embeds. Old homepages with the extra
          // area can opt in without replacing their HTML or starting a loader.
          if(placements?.length&&!extras.querySelector(`[data-knott-region="${regionId}"]`)){
            const slot=make('div');slot.setAttribute('data-knott-region',regionId);extras.append(slot);
          }
          if(extras.querySelector('[data-knott-region]')){
            const {mountRegions}=await import('../../../regions.js?v=04.13.2');
            await mountRegions(extras,{knott:client,config:initialConfig,theme:'boardgames',contract:themeContract});
          }
          if(!alive)return;
          const dispose = await mountWeaves(extras, {knott: client, writer: client, basePath, context:detailContext,threads});
          if (alive) disposeExtras = dispose; else dispose();
        } catch (error) { extrasStarted = false; if (ticket === loading) showError(error); }
      };
      await Promise.all([pickerReady(), playedReady(), extrasReady(), needsFilter?Promise.all([weaveTask,schemaTask]).then(([saved,structure])=>bindFilter(saved,structure,ticket)):Promise.resolve()]);
    } catch (error) {
      if (!alive || ticket !== loading) return;
      showError(error); catalogSnapshot = null; manifest = null;
      pickerEpoch++;pickerMount?.();pickerMount=null;pickerKey=null;picker = null; played = null; pickerPending = !!options.weaves?.picker; playedPending = !!options.weaves?.played;
      if (page === 'catalog') clearChoice(); else { inputKey = null; inputTicket++; disposeInput(); disposeInput = () => {}; $('played')?.replaceChildren(); }
      if ($('pick')) $('pick').disabled = true;
      if ($('catalog')) $('catalog').hidden = true;renderedKey=null;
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
      if(hook==='players'&&controls.pickerPlayers)controls.pickerPlayers.value=$('players').value;
      changeFilters();
    });
    for(const node of [controls.duration,controls.history,controls.availability])listen(node,node===controls.duration?'input':'change',changeFilters);
    listen(controls.sort,'change',()=>{order=controls.sort.value;renderCatalog();});
    listen(controls.reset,'click',()=>{for(const node of [$('players'),$('category'),controls.duration,controls.history,controls.availability])if(node)node.value='';$('neglected').checked=false;const reset=controls.filterHost.querySelector('button');if(reset&&!reset.disabled){reset.click();}changeFilters();});
    listen(controls.drawCount,'change',async()=>{drawCount=Number(controls.drawCount.value);clearShortlist();if(pickerChainId){pickerError='';renderPicker();}if(!pickerChainId)await bindPicker();});
    listen(controls.pickerPlayers,'input',()=>{clearShortlist();pickerError='';renderPicker();});
    for (const button of doc.querySelectorAll('[data-bg-view]')) listen(button, 'click', () => {
      view = button.dataset.bgView; try { storage?.setItem(preferenceKey, view); } catch {}
      if (manifest) renderCatalog();
    });
    listen($('pick'),'click',async()=>{
      if(pickerChainId){
        if(filterPending||thread?.snapshot().status!=='ready'||!visibleGames().length)return;
        clearShortlist();const epoch=++drawEpoch;let pending;
        $('pick').disabled=true;pickerError='';$('picker-status').textContent='Loading picker…';
        try{
          const {openPicker}=await import('./chains.js?v=boardgames-01.15');
          if(!alive||epoch!==drawEpoch)return;
          pending=await openPicker({knott:client,id:pickerChainId,options,fields,thread:threadName,records:visibleGames()});
          if(!alive||epoch!==drawEpoch)return;
          const first=!pickerPlan;pickerPlan=pending.plan;
          controls.pickerPlayers.hidden=!pickerPlan.players.length;
          if(first){drawCount=pickerPlan.count;controls.drawCount.replaceChildren();optionList(controls.drawCount,[...new Set([1,3,5,drawCount])].sort((a,b)=>a-b).map(n=>[String(n),`${plural(n,'game')}`]));controls.drawCount.value=String(drawCount);}
          controls.drawCount.hidden=!pickerPlan.quantity;
          const pick=$('pick'),glyph=pick.querySelector('svg');if(pick.textContent!==pickerPlan.label)pick.replaceChildren(...(glyph?[glyph]:[]),make('span',pickerPlan.label));
          // First click reveals authored contextual inputs; the next click is
          // the explicit Draw. No random selection is made implicitly.
          if(first){if(!controls.pickerPlayers.value&&$('players')?.value)controls.pickerPlayers.value=$('players').value;if((pickerPlan.players.length&&!controls.pickerPlayers.value)||pickerPlan.quantity){pickerError=pickerPlan.players.length?'Choose players and draw games.':'Choose draw quantity and draw games.';return;}}
          const count=Number(controls.pickerPlayers.value);if(pickerPlan.players.length&&(!controls.pickerPlayers.value||!Number.isSafeInteger(count)||count<1))throw Error('Enter a positive whole number of players.');
          const drawn=await pending.draw(count,drawCount);if(!alive||epoch!==drawEpoch)return;
          const allowed=new Map(visibleGames().map(g=>[g.id,g]));if(drawn.some(g=>!allowed.has(g.id)))throw Error('Catalogue changed. Draw again.');
          if(drawn.length){pickerSession=pending;pending=null;showShortlist(drawn.map(g=>allowed.get(g.id)),pickerPlan.players.length?count:null);}else pickerError='No eligible games. Adjust the filters or player count.';
        }catch(error){if(alive&&epoch===drawEpoch)pickerError=error.message;}
        finally{pending?.dispose();if(alive&&epoch===drawEpoch)renderPicker();}
        return;
      }
      if(!pickerMount||filterPending||!candidates().length)return;
      const epoch=++drawEpoch, mount=pickerMount;const result=await mount.draw();
      if(!alive||epoch!==drawEpoch||mount!==pickerMount||!result?.result)return;
      const picked=(Array.isArray(result.result)?result.result:[result.result]).map(g=>games.find(current=>current.id===g.id)).filter(Boolean);
      if(picked.length)showShortlist(picked);
    });
  }
  const unsubscribe = client.subscribe('*', refresh);
  await refresh();
  return () => { alive = false; loading++; inputTicket++; unsubscribe();stopThread();filterEpoch++;pickerEpoch++;pickerMount?.();filterDispose();disposeInput(); disposeExtras();pickerSession?.dispose();threads.dispose();disposeAppearance(); listeners.forEach(dispose => dispose()); };
}

if (typeof document !== 'undefined' && document.querySelector('[data-bg-page]')) {
  mountBoardgames().catch(error => {
    const status = document.querySelector('[data-bg-status]');
    if (status) status.textContent = `Could not start the catalog: ${error.message}`;
  });
}
