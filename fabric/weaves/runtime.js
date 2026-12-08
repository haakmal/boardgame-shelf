/** Small data operations shared by the Loom and ordinary HTML pages. */
import { parse } from '../../knott/core/yaml.js';
import { knotHref } from '../../knott/core/routes.js';
import { mountInputWeave, validateInputWeave } from './input.js?v=0.6.0-rc.5';
import { inputMode, normaliseInputContext } from './input-config.js?v=0.6.0-rc.5';

const own = (object, key) => Object.hasOwn(object, key) ? object[key] : undefined;
const empty = value => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
const folded = value => String(value).toLocaleLowerCase();

export const operators = Object.freeze({
  eq: 'is', neq: 'is not', gt: 'is greater than', gte: 'is at least',
  lt: 'is less than', lte: 'is at most', contains: 'contains', empty: 'is empty', filled: 'has a value'
});

const weaveTypes = new Set(['randomiser', 'filter', 'counter', 'form']);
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
  if (config.selectedIds !== undefined && (!Array.isArray(config.selectedIds) || config.selectedIds.some(id => typeof id !== 'string' || !id))) throw new Error('Selected knots must be a list of IDs.');
  if (config.filters !== undefined && !Array.isArray(config.filters)) throw new Error('Conditions must be a list.');
  const fields = schema ? new Map((schema.fields || []).map(field => [field.name, field])) : null;
  const creating = config.type === 'form' && inputMode(config) === 'create';
  fields?.set('id', {name: 'id', label: 'ID', type: 'text'});
  if (fields && !fields.has('slug')) fields.set('slug', {name: 'slug', label: 'Slug', type: 'text'});
  if (!creating && fields && config.display && !fields.has(config.display)) throw new Error(`Result field not found: ${config.display}.`);
  // Creation has no existing records to select. Retain inactive read/update
  // settings for type switches without making hidden conditions block a form.
  for (const rule of creating ? [] : config.filters || []) {
    if (!object(rule) || typeof rule.field !== 'string' || !rule.field || !Object.hasOwn(operators, rule.operator)) throw new Error('A filter condition is incomplete.');
    if (fields && !fields.has(rule.field)) throw new Error(`Condition field not found: ${rule.field}.`);
    if (rule.operator === 'empty' || rule.operator === 'filled') continue;
    if (!Object.hasOwn(rule, 'value') || !['string', 'number', 'boolean'].includes(typeof rule.value) || (typeof rule.value === 'number' && !Number.isFinite(rule.value))) throw new Error(`Enter a value for ${rule.field}.`);
    const field = fields?.get(rule.field), type = field?.type, label = field?.label || rule.field;
    const ordered = ['gt', 'gte', 'lt', 'lte'].includes(rule.operator);
    if (type === 'number' && (typeof rule.value !== 'number' || !Number.isFinite(rule.value))) throw new Error(`${label}: use a number.`);
    if (type === 'boolean' && typeof rule.value !== 'boolean') throw new Error(`${label}: choose Yes or No.`);
    if (type === 'boolean' && !['eq', 'neq'].includes(rule.operator)) throw new Error(`${label}: use is, is not, is empty or has a value.`);
    if (type === 'list' && rule.operator !== 'contains') throw new Error(`${label}: use contains, is empty or has a value.`);
    if (type === 'number' && rule.operator === 'contains') throw new Error(`${label}: choose a numeric comparison.`);
    if (ordered && type && !['number', 'date'].includes(type)) throw new Error(`${label}: ordered comparisons need a number or date.`);
    if (type && !['number', 'boolean'].includes(type) && typeof rule.value !== 'string') throw new Error(`${label}: use text.`);
    if (type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(rule.value) || Number.isNaN(Date.parse(`${rule.value}T00:00:00Z`)) || new Date(`${rule.value}T00:00:00Z`).toISOString().slice(0, 10) !== rule.value)) throw new Error(`${label}: use a valid date.`);
  }
  if (config.type === 'form') validateInputWeave(config, schema);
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

export function filterKnots(knots, filters = []) {
  if (!Array.isArray(knots) || !Array.isArray(filters)) throw new TypeError('Knots and conditions must be lists.');
  for (const rule of filters) {
    if (!rule || typeof rule.field !== 'string' || !Object.hasOwn(operators, rule.operator)) throw new Error('A filter condition is incomplete.');
  }
  return knots.filter(knot => filters.every(rule => {
    const value = own(knot, rule.field), target = rule.value;
    switch (rule.operator) {
      case 'eq': return value === target;
      case 'neq': return value !== target;
      case 'empty': return empty(value);
      case 'filled': return !empty(value);
      case 'contains': return Array.isArray(value)
        ? value.some(item => folded(item) === folded(target))
        : typeof value === 'string' && folded(value).includes(folded(target ?? ''));
      case 'gt': return !empty(value) && value > target;
      case 'gte': return !empty(value) && value >= target;
      case 'lt': return !empty(value) && value < target;
      case 'lte': return !empty(value) && value <= target;
      default: return false;
    }
  }));
}

export function select(knots, config = {}) {
  const chosen = new Set(config.selectedIds ?? []);
  return filterKnots(chosen.size ? knots.filter(knot => chosen.has(knot.id)) : knots, config.filters ?? []);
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

export const counter = knots => knots.length;
export function runWeave(config, knots, options = {}) {
  const matches = select(knots, config);
  let result;
  if (config.type === 'randomiser') result = randomPick(matches, options);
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
export async function mountWeave(root, {knott, config, writer, context = {}, preview = false, onResult = () => {}, basePath = siteBasePath, linkTarget, observe = true}) {
  let alive = true, ticket = 0;
  const doc = root.ownerDocument || globalThis.document, make = (...args) => element(doc, ...args);
  const owner = {}; renderOwners.set(root, owner);
  if (config?.type === 'form') {
    const dispose = await mountInputWeave(root, {knott, config, writer, context, preview, onResult, basePath,
      validate: validateWeave, select, isCurrent: () => alive && renderOwners.get(root) === owner});
    return () => {
      if (!alive) return;
      alive = false; dispose();
      if (renderOwners.get(root) === owner) { renderOwners.delete(root); root.replaceChildren(); }
    };
  }
  const title = make('h3', config?.name || 'Untitled weave', 'knott-weave-title');
  const output = make('div', undefined, 'knott-weave-output');
  output.setAttribute('aria-live', 'polite');
  const status = make('p', 'Loading…', 'knott-weave-status');
  const action = make('button', undefined, 'knott-weave-action');
  const actionIcon = make('span', undefined, 'icon');
  actionIcon.dataset.icon = 'shuffle'; actionIcon.setAttribute('aria-hidden', 'true');
  action.append(actionIcon, make('span', config?.buttonLabel || 'Pick a knot'));
  action.type = 'button';
  action.disabled = true;
  root.replaceChildren(title, output, status);
  if (config?.type === 'randomiser') root.append(action);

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

  async function render(pick = false) {
    const current = ++ticket;
    action.disabled = true;
    try {
      validateWeave(config);
      const [knots, manifest, schema] = await Promise.all([knott.get(config.source), knott.config(), knott.schema(config.source)]);
      if (!alive || current !== ticket || renderOwners.get(root) !== owner) return;
      validateWeave(config, schema);
      const display = config.display || schema.presentation?.primary || schema.fields?.[0]?.name || 'id';
      const matches = select(knots, config);
      output.replaceChildren();
      const result = config.type === 'randomiser' && !pick
        ? {inputCount: knots.length, matchingCount: matches.length, matches, result: null}
        : runWeave(config, knots);
      status.textContent = `${matches.length} matching ${matches.length === 1 ? 'knot' : 'knots'} of ${knots.length}`;
      if (config.type === 'randomiser') {
        const selection = make('p', undefined, 'knott-weave-selection');
        if (result.result) selection.append(labelFor(result.result, manifest, display));
        else selection.textContent = matches.length ? 'Ready to pick.' : 'No matching knots.';
        output.append(selection);
      } else if (config.type === 'counter') {
        output.append(make('p', String(result.result), 'knott-weave-count'));
      } else if (config.type === 'filter') {
        if (!matches.length) output.append(make('p', 'No matching knots.'));
        else {
          const list = make('ul', undefined, 'knott-weave-list');
          for (const knot of matches) { const item = make('li'); item.append(labelFor(knot, manifest, display)); list.append(item); }
          output.append(list);
        }
      }
      action.disabled = !matches.length;
      onResult(result);
    } catch (error) {
      if (!alive || current !== ticket || renderOwners.get(root) !== owner) return;
      output.replaceChildren(make('p', 'Unable to load this weave.'));
      status.textContent = error.message;
      action.disabled = true;
    }
  }
  const pick = () => render(true);
  action.addEventListener('click', pick);
  const unsubscribe = observe ? knott.subscribe?.('*', () => render(false)) : null;
  await render(false);
  return () => {
    if (!alive) return;
    alive = false; ticket++; unsubscribe?.(); action.removeEventListener?.('click', pick);
    if (renderOwners.get(root) === owner) { renderOwners.delete(root); root.replaceChildren(); }
  };
}

/** Saved-ID embeds follow their YAML; older inline configuration remains supported. */
export async function mountWeaves(scope = document, {knott, writer, context = {}, preview = false, basePath = siteBasePath, linkTarget}) {
  const disposers = [];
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
        const config = id ? (await loadWeaves(knott)).find(weave => weave.id === id)
          : JSON.parse(inlineConfigs.get(root) || 'null');
        if (!state.alive || ticket !== state.ticket) return;
        if (!config) throw new Error(id ? `Weave not found: ${id}. Check its saved ID in Loom.` : 'This weave is missing its configuration.');
        // Data changes must not erase a person's partially completed form. A changed
        // saved configuration still takes effect, while Reload entry refreshes data.
        const formConfig = config.type === 'form' ? JSON.stringify([config, values]) : null;
        if (formConfig && state.formConfig === formConfig && state.dispose) return;
        state.dispose?.(); state.dispose = null;
        state.formConfig = formConfig;
        const dispose = await mountWeave(root, {knott, config, writer, context: values, preview, basePath, linkTarget, observe: !id});
        if (!state.alive || ticket !== state.ticket) { dispose(); return; }
        state.dispose = dispose;
      } catch (error) {
        if (!state.alive || ticket !== state.ticket) return;
        state.dispose?.(); state.dispose = null; state.formConfig = null; renderOwners.delete(root);
        const message = element(doc, 'p', error.message, 'knott-weave-status');
        message.setAttribute('role', 'status'); root.replaceChildren(message);
      }
    }
    const unsubscribe = id ? knott.subscribe?.('*', refresh) : null;
    disposers.push(() => {
      if (!state.alive) return;
      state.alive = false; state.ticket++; unsubscribe?.(); state.dispose?.();
      if (mountedRoots.get(root) === state) { mountedRoots.delete(root); delete root.dataset.knottMounted; renderOwners.delete(root); root.replaceChildren(); }
    });
    await refresh();
  }
  return () => { disposers.splice(0).forEach(dispose => dispose()); };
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

export function generateEmbed(id, {basePath = './', context} = {}) {
  if (typeof id !== 'string' || !weaveId.test(id)) throw new Error('Save the weave with a valid ID before copying its embed.');
  const prefix = embedPrefix(basePath);
  return `<link rel="stylesheet" href="${attribute(`${prefix}fabric/weaves/style.css`)}">\n<section class="knott-weave" data-knott-weave="${id}"${contextAttribute(context)}></section>\n<script type="module" src="${attribute(`${prefix}fabric/weaves/embed.js`)}"></script>`;
}

/** Standalone snapshot configuration for existing hand-written integrations. */
export function generateSnippet(config, {basePath = './', context} = {}) {
  const prefix = embedPrefix(basePath);
  const core = codeJSON(`${prefix}knott/core/knott.js`);
  const runtime = codeJSON(`${prefix}fabric/weaves/runtime.js`);
  return `<!-- Paste into an HTML page served beside Knott, or adjust the import paths. -->\n<section class="knott-weave" data-knott-weave${contextAttribute(context)}>\n  <script type="application/json" data-knott-config>\n${codeJSON(config)}\n  </script>\n</section>\n<script type="module">\n  import { knott } from ${core};\n  import { mountWeaves } from ${runtime};\n\n  // Each copied section is mounted once. Style .knott-weave in your own CSS.\n  await mountWeaves(document, { knott${config?.type === 'form' ? ', writer: knott' : ''} });\n</script>`;
}
