import {aggregateKnots,aggregateReferenceLabels,aggregateRelatedKnots,loadAggregateRelation} from '../../knott/core/aggregate.js?v=1.5.0-alpha.2';
import {aggregateConfig,validateAggregateWeave,renderAggregate} from './aggregate-view.js?v=1.5.0-alpha.2';
/** Small data operations shared by the Loom and ordinary HTML pages. */
import { FILTER_WEAVE, validateFilterControls } from '../../knott/core/filter-controls.js?v=0.6.0-rc.5&patch=04.12.1';
import { createThreadRegistry } from '../../knott/core/threads.js?v=1.1.0';
export {createThreadRegistry};
import { mountFilterWeave } from './filter.js?v=0.6.0-rc.5&patch=1.1.0';
import { MATCHER_WEAVE, matchModes, validateMatcher, rankReferences, referenceSelection } from '../../knott/core/reference-matcher.js?v=04.15';
import { parse } from '../../knott/core/yaml.js';
import { knotHref } from '../../knott/core/routes.js';
import { mountInputWeave, validateInputWeave } from './input.js?v=0.6.0-rc.5&patch=1.5.0-alpha.3';
import { inputMode, normaliseInputContext } from './input-config.js?v=0.6.0-rc.5&patch=1.5.0-alpha.2';

import { operators, validateConditions, select, conditionContextKeys } from '../../knott/core/conditions.js?v=04.14.1';
export { operators, filterKnots, select, conditionContextKeys } from '../../knott/core/conditions.js?v=04.14.1';
const own = (object, key) => Object.hasOwn(object, key) ? object[key] : undefined;
const empty = value => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
export const weavePresentations = Object.freeze(['block', 'inline', 'compact']);
function resolvePresentation(value = 'block') {
  if (!weavePresentations.includes(value)) throw new Error('Choose Block, Inline or Compact presentation. Headless Weaves use the developer API.');
  return value;
}
function applyPresentation(root, mode) {
  if (mode === 'block') delete root.dataset.knottPresentationResolved;
  else root.dataset.knottPresentationResolved = mode;
}
const readTypes = new Set(['randomiser', 'filter', 'counter', 'aggregate', MATCHER_WEAVE]);
const validThread = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value) && !['constructor','prototype','__proto__'].includes(value);
const connected = config => readTypes.has(config?.type) && config.fromThread !== undefined;
const weaveTypes = new Set(['randomiser', 'filter', 'counter', 'aggregate', 'form', FILTER_WEAVE, MATCHER_WEAVE]);
const weaveId = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Validate editable configuration without requiring an ID before its first save. */
export function validateWeave(config, schema) {
  if (!object(config)) throw new Error('A weave must be a configuration object.');
  if (config.id !== undefined && (typeof config.id !== 'string' || !weaveId.test(config.id))) throw new Error('Use letters, numbers, hyphens or underscores for a weave ID.');
  if (!weaveTypes.has(config.type)) throw new Error(`Unknown weave type: ${config.type}.`);
  if (typeof config.source !== 'string' || !config.source.trim()) throw new Error('Choose a source String.');
  for (const key of ['name', 'display', 'buttonLabel']) {
    if (config[key] !== undefined && typeof config[key] !== 'string') throw new Error(`${key} must be text.`);
  }
  resolvePresentation(config.presentation);
  if (config.selectedIds !== undefined && (!Array.isArray(config.selectedIds) || config.selectedIds.some(id => typeof id !== 'string' || !id))) throw new Error('Selected knots must be a list of IDs.');
  if (config.filters !== undefined && !Array.isArray(config.filters)) throw new Error('Conditions must be a list.');
  if (config.type === FILTER_WEAVE) return validateFilterControls(config, schema);
  if (connected(config) && !validThread(config.fromThread)) throw new Error('Use a valid Thread name.');
  if (config.type === 'randomiser' && config.resultCount !== undefined && (!Number.isInteger(config.resultCount) || config.resultCount < 1 || config.resultCount > 100)) throw new Error('Result count must be a whole number from 1 to 100.');
  const fields = schema ? new Map((schema.fields || []).filter(field=>field.type!=='relation').map(field => [field.name, field])) : null;
  const creating = config.type === 'form' && inputMode(config) === 'create';
  fields?.set('id', {name: 'id', label: 'ID', type: 'text'});
  if (fields && !fields.has('slug')) fields.set('slug', {name: 'slug', label: 'Slug', type: 'text'});
  if(!creating&&fields?.get(config.display)?.type==='structured-list')throw new Error('Choose a scalar result Field.');
  if (!creating && fields && config.display && !fields.has(config.display)) throw new Error(`Result field not found: ${config.display}.`);
  // Creation has no existing records to select. Retain inactive read/update
  // settings for type switches without making hidden conditions block a form.
  validateConditions(creating ? [] : config.filters || [], schema, {allowContext: true});
  if (config.hideEmpty !== undefined && typeof config.hideEmpty !== 'boolean') throw new Error('Hide empty must be true or false.');
  if (config.type === 'form') validateInputWeave(config, schema);
  if (config.type === MATCHER_WEAVE) validateMatcher(config, schema);
  if (config.type === 'aggregate') validateAggregateWeave(config,schema);
  return config;
}

/** Missing saved YAML is an empty Loom; malformed data is never replaced silently. */
export async function loadWeaves(knott) {
  const manifest = await knott.config(), path = manifest.weaves || 'fabric/weaves/saved.yaml';
  try {
    const source = await knott.readFile(path, {optional: true});
    if (source === null || source === undefined) return [];
    const saved = parse(source);
    if (!Array.isArray(saved)) throw new Error('Saved weaves must be a list.');
    const ids = new Set();
    for (const config of saved) {
      validateWeave(config);
      if (!config.id) throw new Error('Every saved weave needs an ID.');
      if (ids.has(config.id)) throw new Error(`Duplicate weave ID: ${config.id}.`);
      ids.add(config.id);
    }
    return saved;
  } catch (error) {
    throw new Error(`Saved weaves in ${path}: ${error.message}`);
  }
}

export function randomPick(knots, {random = Math.random, weight = () => 1} = {}) {
  if (!knots.length) return null;
  const weights = knots.map(knot => Number(weight(knot)));
  if (weights.some(value => !Number.isFinite(value) || value < 0)) throw new RangeError('Weights must be finite, non-negative numbers.');
  const total = weights.reduce((sum, value) => sum + value, 0);
  if (!total) return null;
  if (!Number.isFinite(total)) throw new RangeError('The total weight is too large.');
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError('Random source must return a number from 0 up to, but not including, 1.');
  let position = value * total;
  for (let index = 0; index < knots.length; index++) {
    position -= weights[index];
    if (position < 0) return knots[index];
  }
  return knots.findLast((_, index) => weights[index] > 0) ?? null;
}

/** Draw without replacement; the legacy one-result API stays unchanged. */
export function randomPicks(knots, count, options = {}) {
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new RangeError('Result count must be a whole number from 1 to 100.');
  const pool = [...knots], results = [];
  while (pool.length && results.length < count) {
    const chosen = randomPick(pool, options);
    if (!chosen) break;
    results.push(chosen); pool.splice(pool.indexOf(chosen), 1);
  }
  return results;
}

export const counter = knots => knots.length;
export function runWeave(config, knots, options = {}) {
  const matches = select(knots, config, options);
  if (config.type === 'aggregate') {
    const result=config.aggregate?.relation!==undefined?aggregateRelatedKnots(aggregateConfig(config),knots,options):aggregateKnots(aggregateConfig(config),knots,options);
    return {inputCount:knots.length,matchingCount:matches.length,matches,result};
  }
  if (config.type === MATCHER_WEAVE) {
    const result = rankReferences(config, matches, options);
    return {inputCount: knots.length, matchingCount: result.length, matches: result.map(row=>row.knot), result};
  }
  let result;
  if (config.type === 'randomiser') {
    const count = config.resultCount === undefined ? 1 : config.resultCount;
    if (!Number.isInteger(count) || count < 1 || count > 100) throw new RangeError('Result count must be a whole number from 1 to 100.');
    result = count === 1 ? randomPick(matches, options) : randomPicks(matches, count, options);
  }
  else if (config.type === 'counter') result = counter(matches);
  else if (config.type === 'filter') result = matches;
  else throw new Error(`Unknown weave type: ${config.type}`);
  return {inputCount: knots.length, matchingCount: matches.length, matches, result};
}

function textValue(value) {
  if (value === null || value === undefined || value === '') return 'Untitled knot';
  return Array.isArray(value) ? value.join(', ') : typeof value === 'object' ? JSON.stringify(value) : String(value);
}
function element(doc, tag, text, className) {
  const node = doc.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const renderOwners = new WeakMap();
const mountedRoots = new WeakMap();
const inlineConfigs = new WeakMap();
const siteBasePath = new URL('../../', import.meta.url).pathname;

/** Mount a weave. Input forms require an explicit writer, or preview: true. */
export async function mountWeave(root, options) {
  return mount(root, options, false);
}

/** Headless read-only mount: no DOM, explicit status and result callbacks, same selection lifecycle. */
export async function mountHeadlessWeave(options) {
  if (!readTypes.has(options?.config?.type)) throw new Error('Headless presentation supports Randomiser, Counter, Filtered list, Reference matcher and Aggregate.');
  if (typeof options.onResult !== 'function' || typeof options.onStatus !== 'function') throw new Error('Headless Weaves require onResult and onStatus callbacks.');
  validateWeave(options.config);
  return mount({}, options, true);
}

async function mount(root, {knott, config, writer, context = {}, preview = false, onResult = () => {}, onStatus = () => {}, basePath = siteBasePath, linkTarget, observe = true, threads, presentation, referenceIds = []}, headless) {
  let alive = true, ticket = 0;
  const doc = root.ownerDocument || globalThis.document, make = (...args) => element(doc, ...args);
  const mode = resolvePresentation(presentation === undefined ? config?.presentation : presentation);
  const owner = {}; renderOwners.set(root, owner);
  function clearOwned() {
    if (renderOwners.get(root) !== owner) return;
    renderOwners.delete(root);
    if (!headless) { delete root.dataset.knottPresentationResolved; root.replaceChildren(); }
  }
  if (!headless) {
    applyPresentation(root, mode);
    root.hidden = false;
  }
  if (config?.type === FILTER_WEAVE) {
    const dispose = mountFilterWeave(root, {knott, config, context, preview, threads, onResult, isCurrent: () => alive && renderOwners.get(root) === owner});
    return () => { if(!alive)return;alive=false;dispose();clearOwned(); };
  }
  if (config?.type === 'form') {
    const dispose = await mountInputWeave(root, {knott, config, writer, context, preview, onResult, basePath,
      validate: validateWeave, select: (records, settings) => select(records, settings, {context}), isCurrent: () => alive && renderOwners.get(root) === owner});
    return () => {
      if (!alive) return;
      alive = false; dispose();
      clearOwned();
    };
  }
  let output, status, action, matcherControls, matcherSelect, matcherSelected, matcherMode, matcherLabels = new Map();
  let selectedRefs = config?.type === MATCHER_WEAVE ? referenceSelection(referenceIds) : [];
  let selectedMode = config?.matchMode ?? 'closest', matcherSnapshot, matcherReferenceString, aggregateReferenceString;
  const matchConfig = () => ({...config, matchMode:selectedMode});
  function updateMatcherControls(choices) {
    if (!matcherControls) return;
    const fingerprint = JSON.stringify(choices);
    if (matcherControls.dataset.choices !== fingerprint) {
      matcherControls.dataset.choices = fingerprint;
      const placeholder = make('option', 'Choose a reference…'); placeholder.value = '';
      matcherSelect.replaceChildren(placeholder, ...choices.map(choice=>{
        const opt = make('option', choice.label); opt.value = choice.id; return opt;
      }));
    }
    matcherSelect.value = '';
    matcherSelect.disabled = !choices.length;
    matcherSelected.replaceChildren(...selectedRefs.map(id=>{
      const remove = make('button', `${matcherLabels.get(id) ?? id} ×`, 'knott-weave-match-remove');
      remove.type = 'button'; remove.setAttribute('aria-label', `Remove ${matcherLabels.get(id) ?? id}`);
      remove.addEventListener('click', async()=>{await setReferences(selectedRefs.filter(value=>value!==id));matcherSelect.focus?.();});
      return remove;
    }));
  }
  function setReferences(ids) {
    if (!alive) return;
    selectedRefs = referenceSelection(ids);
    return render(false, true);
  }
  function setMatchMode(mode) {
    if (!alive) return;
    if (!matchModes.includes(mode)) throw new Error('Choose Closest matches or Complete matches.');
    selectedMode = mode;
    if (matcherMode) matcherMode.value = mode;
    return render(false, true);
  }
  if (!headless) {
    const title = make('h3', config?.name || 'Untitled weave', 'knott-weave-title');
    output = make('div', undefined, 'knott-weave-output');
    output.setAttribute('aria-live', 'polite');
    status = make('p', 'Loading…', 'knott-weave-status');
    action = make('button', undefined, 'knott-weave-action');
    const actionIcon = make('span', undefined, 'icon');
    actionIcon.dataset.icon = 'shuffle'; actionIcon.setAttribute('aria-hidden', 'true');
    action.append(actionIcon, make('span', config?.buttonLabel || 'Pick a knot'));
    action.type = 'button';
    action.disabled = true;
    root.replaceChildren(title, output, status);
    if (config?.type === 'randomiser') root.append(action);
    if (config?.type === MATCHER_WEAVE) {
      matcherControls = make('div', undefined, 'knott-weave-match-controls');
      matcherSelect = make('select'); matcherSelect.disabled = true;
      const selectionLabel = make('label', 'Available references'); selectionLabel.append(matcherSelect);
      matcherSelected = make('div', undefined, 'knott-weave-match-selected');
      matcherSelect.addEventListener('change', async()=>{if(matcherSelect.value) await setReferences([...selectedRefs,matcherSelect.value]);});
      const clear = make('button', 'Clear selection', 'knott-weave-match-remove'); clear.type = 'button';
      clear.addEventListener('click', ()=>setReferences([]));
      matcherMode = make('select');
      for (const [value,label] of [['closest','Closest matches'],['complete','Complete matches']]) {const opt=make('option',label);opt.value=value;matcherMode.append(opt);}
      matcherMode.value=selectedMode;matcherMode.addEventListener('change',()=>setMatchMode(matcherMode.value));
      const modeLabel=make('label','Match mode');modeLabel.append(matcherMode);
      matcherControls.append(selectionLabel,matcherSelected,clear,modeLabel);
      root.replaceChildren(title,matcherControls,output,status);
    }
  }

  function labelFor(record, manifest, display) {
    const value = own(record, display), label = textValue(empty(value) ? record.id : value);
    const href = knotHref(manifest, config.source, record, {basePath});
    const node = make(href ? 'a' : 'span', label);
    if (href) {
      node.href = href;
      if (linkTarget) node.target = linkTarget;
      if (linkTarget === '_blank') node.rel = 'noopener';
    }
    return node;
  }

  let registry, thread, stopThread, ownsRegistry = false;
  let manifestPromise, pendingRender;
  // Observer errors must not prevent the owner from receiving its disposer.
  function reportStatus(value) {
    try { onStatus(value); } catch (error) { console.error('Headless Weave status callback failed:', error); }
  }
  async function render(pick = false, reuse = false) {
    if (!alive || renderOwners.get(root) !== owner) return;
    const current = ++ticket;
    if (!reuse) matcherSnapshot=undefined;
    if (action) action.disabled = true;
    if (headless) reportStatus({status: 'loading'});
    try {
      validateWeave(config);
      let knots, manifest, schema;
      if (config.type === MATCHER_WEAVE && reuse && matcherSnapshot) {
        ({knots, manifest, schema}=matcherSnapshot);
      } else if (connected(config)) {
        if (!thread) {
          registry = threads || createThreadRegistry({knott}); ownsRegistry = !threads;
          thread = registry.open(config.fromThread, config.source);
          // The initial render awaits readiness; later changes clear a previous draw.
          stopThread = thread.subscribe(() => {pendingRender=render(false);}, {immediate:false});
        }
        if (pick) await thread.ready();
        if (!alive || current !== ticket || renderOwners.get(root) !== owner) return;
        const snapshot = thread.snapshot();
        if (snapshot.status === 'loading') {
          if (!headless) { output.replaceChildren(); status.textContent = 'Loading Thread…'; }
          return;
        }
        if (snapshot.status === 'error') throw new Error(snapshot.error);
        knots = snapshot.records; schema = thread.sourceSnapshot().schema;
        if (!headless) manifest = await (manifestPromise ||= knott.config().catch(error=>{manifestPromise=undefined;throw error;}));
      } else [knots, manifest, schema] = await Promise.all([knott.get(config.source), headless ? undefined : knott.config(), knott.schema(config.source)]);
      if (!alive || current !== ticket || renderOwners.get(root) !== owner) return;
      validateWeave(config, schema);
      if (config.type === MATCHER_WEAVE && !(reuse && matcherSnapshot)) {
        const spec = validateMatcher(config,schema);
        matcherReferenceString=spec.field.string;
        const [targets,targetSchema] = await Promise.all([knott.get(spec.field.string),knott.schema(spec.field.string)]);
        if (!alive || current !== ticket || renderOwners.get(root) !== owner) return;
        const key = spec.field.display || targetSchema.presentation?.primary || targetSchema.fields?.find(field=>field.type!=='relation')?.name || 'id';
        const choices = targets.map(record=>({id:record.id,label:textValue(empty(own(record,key)) ? record.id : own(record,key))}));
        const counts = new Map();for(const choice of choices)counts.set(choice.label,(counts.get(choice.label)||0)+1);
        for(const choice of choices)if(counts.get(choice.label)>1)choice.label+=` (${choice.id})`;
        matcherSnapshot={knots,manifest,schema,choices,referenceString:spec.field.string};
        matcherLabels=new Map(choices.map(choice=>[choice.id,choice.label]));
      }
      if (config.type === MATCHER_WEAVE) {
        selectedRefs=selectedRefs.filter(id=>matcherLabels.has(id));
        updateMatcherControls(matcherSnapshot.choices);
      }
      let aggregateLabels,aggregateRelated;
      if(config.type==='aggregate'){const group=schema.fields.find(f=>f.name===config.aggregate?.groupBy);const relation=schema.fields.find(f=>f.name===config.aggregate?.relation&&f.type==='relation');aggregateReferenceString=relation?.string??(group?.type==='reference'?group.string:undefined);if(relation)aggregateRelated=await loadAggregateRelation(knott,aggregateConfig(config),schema,thread?thread.sourceSnapshot().records:knots);else aggregateLabels=await aggregateReferenceLabels(knott,aggregateConfig(config),schema,thread?thread.sourceSnapshot().records:knots);if(!alive||current!==ticket||renderOwners.get(root)!==owner)return;}
      const display = config.display || schema.presentation?.primary || schema.fields?.find(field=>field.type!=='relation')?.name || 'id';
      if (!headless) output.replaceChildren();
      let result;
      if (config.type === 'randomiser' && !pick) {
        const matches=select(knots,config,{context,schema});
        result={inputCount:knots.length,matchingCount:matches.length,matches,result:null};
      } else if (config.type === MATCHER_WEAVE) {
        result=runWeave(matchConfig(),knots,{context,schema,referenceIds:selectedRefs});
        result={...result, referenceIds:[...selectedRefs], referenceString:matcherSnapshot.referenceString, referenceChoices:matcherSnapshot.choices.map(choice=>({...choice})), matchMode:selectedMode};
      } else result=runWeave(config,knots,{context,schema,referenceLabels:aggregateLabels,...aggregateRelated});
      const {matches}=result;
      if (!headless) {
        status.textContent = `${matches.length} matching ${matches.length === 1 ? 'knot' : 'knots'} of ${knots.length}`;
        if (config.type === 'randomiser') {
          const selection = make('p', undefined, 'knott-weave-selection');
          if (Array.isArray(result.result) && result.result.length) {
            const list = make('ol', undefined, 'knott-weave-list');
            for (const knot of result.result) {const item = make('li');item.append(labelFor(knot, manifest, display));list.append(item);}
            output.append(list);
          } else {
            if (result.result && !Array.isArray(result.result)) selection.append(labelFor(result.result, manifest, display));
            else selection.textContent = matches.length ? 'Ready to pick.' : 'No matching knots.';
            output.append(selection);
          }
        } else if (config.type === 'aggregate') {
          renderAggregate(output,result.result,validateAggregateWeave(config,schema));
        } else if (config.type === 'counter') {
          output.append(make('p', String(result.result), 'knott-weave-count'));
        } else if (config.type === MATCHER_WEAVE) {
          if (!selectedRefs.length) output.append(make('p','Select references to find matches.'));
          else if (!matches.length) output.append(make('p','No matching knots.'));
          else {
            const list=make('ul',undefined,'knott-weave-list knott-weave-match-list');
            for (const {knot,match} of result.result) {
              const item=make('li');item.append(labelFor(knot,manifest,display));
              const summary=make('p',`${match.matched} of ${match.total} references · ${Math.round(match.score*100)}%`,'knott-weave-match-summary');
              const progress=make('progress');progress.max=1;progress.value=match.score;progress.setAttribute('aria-label',summary.textContent);
              item.append(summary,progress);
              if(match.missing) item.append(make('p',`Missing: ${match.missingIds.map(id=>matcherLabels.get(id)??id).join(', ')}`,'knott-weave-note'));
              list.append(item);
            }
            output.append(list);
          }
        } else if (config.type === 'filter') {
          if (!matches.length) output.append(make('p', 'No matching knots.'));
          else {
            const list = make('ul', undefined, 'knott-weave-list');
            for (const knot of matches) { const item = make('li'); item.append(labelFor(knot, manifest, display)); list.append(item); }
            output.append(list);
          }
        }
        root.hidden = !preview && config.type === 'filter' && config.hideEmpty === true && !matches.length;
        action.disabled = !matches.length;
      }
      onResult(result);
      if (headless && alive && current === ticket) reportStatus({status: 'ready'});
      return result;
    } catch (error) {
      if (!alive || current !== ticket || renderOwners.get(root) !== owner) return;
      if (config.type === MATCHER_WEAVE) {matcherSnapshot=undefined;if(matcherSelect)matcherSelect.disabled=true;}
      if (headless) reportStatus({status: 'error', error: error?.message || String(error)});
      else {
        root.hidden = false;
        output.replaceChildren(make('p', 'Unable to load this weave.'));
        status.textContent = error.message;
        action.disabled = true;
      }
    }
  }
  const pick = () => render(true);
  action?.addEventListener('click', pick);
  const unsubscribe = connected(config)
    ? knott.subscribe?.('*', event => { if (!event?.string || event.string === '*' || (config.type === MATCHER_WEAVE && event.string === matcherReferenceString) || (config.type==='aggregate' && aggregateReferenceString!==config.source && event.string===aggregateReferenceString)) {manifestPromise=undefined;matcherSnapshot=undefined;render(false);} })
    : observe ? knott.subscribe?.('*', () => render(false)) : null;
  await render(false);
  if (thread) { await thread.ready().catch(()=>{}); if(pendingRender)await pendingRender; }
  const dispose = () => {
    if (!alive) return;
    alive = false; ticket++; unsubscribe?.(); stopThread?.(); if (ownsRegistry) registry?.dispose(); action?.removeEventListener?.('click', pick);
    clearOwned();
  };
  if (headless && config.type === 'randomiser') dispose.draw = pick;
  if (headless && config.type === MATCHER_WEAVE) {dispose.setReferences=setReferences;dispose.setMatchMode=setMatchMode;}
  return dispose;
}

/** Saved-ID embeds follow their YAML; older inline configuration remains supported. */
export async function mountWeaves(scope = document, {knott, writer, context = {}, preview = false, basePath = siteBasePath, linkTarget, threads}) {
  const disposers = [];
  let ownedThreads;
  const roots = [...scope.querySelectorAll('[data-knott-weave]')];
  if (scope.matches?.('[data-knott-weave]')) roots.unshift(scope);
  let inheritedContext, inheritedError;
  try { inheritedContext = normaliseInputContext(context); }
  catch (error) { inheritedError = error; }
  for (const root of roots) {
    if (mountedRoots.has(root)) continue;
    const state = {alive: true, ticket: 0, dispose: null, formConfig: null};
    mountedRoots.set(root, state); root.dataset.knottMounted = 'true';
    const id = (root.dataset.knottWeave || '').trim();
    const doc = root.ownerDocument || globalThis.document;
    const inlineSource = root.querySelector('script[data-knott-config]');
    if (inlineSource) inlineConfigs.set(root, inlineSource.textContent);
    // Page bindings belong to this mount. An unrelated data notification must
    // not change its target or discard unfinished input after the caller edits
    // an object or attribute. Dispose and remount to supply new page values.
    let values, contextError = inheritedError;
    if (!contextError) {
      try {
        const sectionContext = root.dataset.knottContext ? JSON.parse(root.dataset.knottContext) : {};
        values = {...inheritedContext, ...normaliseInputContext(sectionContext)};
      } catch (error) { contextError = error; }
    }
    async function refresh() {
      const ticket = ++state.ticket;
      try {
        if (contextError) throw contextError;
        let config = id ? (await loadWeaves(knott)).find(weave => weave.id === id)
          : JSON.parse(inlineConfigs.get(root) || 'null');
        if (!state.alive || ticket !== state.ticket) return;
        if (!config) throw new Error(id ? `Weave not found: ${id}. Check its saved ID in Loom.` : 'This weave is missing its configuration.');
        if (root.dataset.knottThread !== undefined && (readTypes.has(config.type) || config.type === FILTER_WEAVE)) config = {...config, [config.type===FILTER_WEAVE?'thread':'fromThread']: root.dataset.knottThread};
        if (root.dataset.knottPresentation !== undefined) config = {...config, presentation: resolvePresentation(root.dataset.knottPresentation)};
        // Data changes must not erase a person's partially completed form. A changed
        // saved configuration still takes effect, while Reload entry refreshes data.
        const {presentation, ...behaviour} = config;
        const mode = resolvePresentation(presentation);
        const formConfig = (['form', FILTER_WEAVE, MATCHER_WEAVE, 'aggregate'].includes(config.type) || connected(config)) ? JSON.stringify([behaviour, values]) : null;
        // Styling alone must not discard unfinished Input or live Filter values.
        if (formConfig && state.formConfig === formConfig && state.dispose) { applyPresentation(root, mode); return; }
        state.dispose?.(); state.dispose = null;
        state.formConfig = formConfig;
        const dispose = await mountWeave(root, {knott, config, writer, context: values, preview, basePath, linkTarget, observe: !id || ['aggregate',MATCHER_WEAVE].includes(config.type), threads: (config.type===FILTER_WEAVE || connected(config)) ? (threads || (ownedThreads ??= createThreadRegistry({knott}))) : undefined});
        if (!state.alive || ticket !== state.ticket) { dispose(); return; }
        state.dispose = dispose;
      } catch (error) {
        if (!state.alive || ticket !== state.ticket) return;
        state.dispose?.(); state.dispose = null; state.formConfig = null; renderOwners.delete(root); delete root.dataset.knottPresentationResolved;
        const message = element(doc, 'p', error.message, 'knott-weave-status');
        message.setAttribute('role', 'status'); root.hidden = false; root.replaceChildren(message);
      }
    }
    const unsubscribe = id ? knott.subscribe?.('*', refresh) : null;
    disposers.push(() => {
      if (!state.alive) return;
      state.alive = false; state.ticket++; unsubscribe?.(); state.dispose?.();
      if (mountedRoots.get(root) === state) { mountedRoots.delete(root); delete root.dataset.knottMounted; delete root.dataset.knottPresentationResolved; renderOwners.delete(root); root.replaceChildren(); }
    });
    await refresh();
  }
  return () => { disposers.splice(0).forEach(dispose => dispose()); ownedThreads?.dispose(); };
}

// JSON is inert inside its HTML script; < is escaped to prevent a closing tag.
const codeJSON = value => JSON.stringify(value, null, 2).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
const attribute = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function embedPrefix(basePath) {
  if (typeof basePath !== 'string') throw new Error('Use a relative path to your Knott folder, such as ./ or ../.');
  let path = basePath.trim();
  if (!path || path.startsWith('/') || /[\\\x00-\x1f?#]/.test(path) || /^[a-z][a-z0-9+.-]*:/i.test(path)) throw new Error('Use a relative path to your Knott folder, such as ./ or ../.');
  if (path === '.' || path === '..') path += '/';
  if (!path.startsWith('./') && !path.startsWith('../')) path = `./${path}`;
  return path.endsWith('/') ? path : `${path}/`;
}

/** Paths are relative to the HTML source; publishing rebases href and src. */
function contextAttribute(context) {
  if (context === undefined) return '';
  const values = normaliseInputContext(context);
  return Object.keys(values).length ? ` data-knott-context="${attribute(JSON.stringify(values))}"` : '';
}

export function generateEmbed(id, {basePath = './', context, presentation} = {}) {
  if (typeof id !== 'string' || !weaveId.test(id)) throw new Error('Save the weave with a valid ID before copying its embed.');
  const prefix = embedPrefix(basePath);
  const mode = presentation === undefined ? '' : ` data-knott-presentation="${resolvePresentation(presentation)}"`;
  return `<link rel="stylesheet" href="${attribute(`${prefix}fabric/weaves/style.css`)}">\n<section class="knott-weave" data-knott-weave="${id}"${mode}${contextAttribute(context)}></section>\n<script type="module" src="${attribute(`${prefix}fabric/weaves/embed.js`)}"></script>`;
}

/** Standalone snapshot configuration for existing hand-written integrations. */
export function generateSnippet(config, {basePath = './', context} = {}) {
  const prefix = embedPrefix(basePath);
  const core = codeJSON(`${prefix}knott/core/knott.js`);
  const runtime = codeJSON(`${prefix}fabric/weaves/runtime.js`);
  return `<!-- Paste into an HTML page served beside Knott, or adjust the import paths. -->\n<section class="knott-weave" data-knott-weave${contextAttribute(context)}>\n  <script type="application/json" data-knott-config>\n${codeJSON(config)}\n  </script>\n</section>\n<script type="module">\n  import { knott } from ${core};\n  import { mountWeaves } from ${runtime};\n\n  // Each copied section is mounted once. Style .knott-weave in your own CSS.\n  await mountWeaves(document, { knott${config?.type === 'form' ? ', writer: knott' : ''} });\n</script>`;
}
