import {createRecordEvents,recordOrigin} from './record-events.js?v=1.5.0-alpha.3';
import {assertThreadSchemas,savedThreads} from './saved-threads.js?v=1.5.0-alpha.2';
import {assertAuthoredPages, authoredPages, assertPageAssets} from './pages.js?v=1.5.0-alpha.4';
// Ordinary arrays, readable YAML, explicit drafts and commits.
import {chainPath,chainPathAvailable,assertSavedChains} from './chains.js?v=1.5.0-alpha.4';
import { parse, stringify, validateData } from './yaml.js';
import { assertSchema, assertRecords, isObject, validKey } from './validation.js?v=1.5.0-alpha.2';
import { isEntryOnly, knotSlug, slugify, stringPath } from './routes.js';
import { relocatePath, relocateManifest, sameData } from './layout.js';
import { assertRelationSchemas, resolveRelations } from './relations.js?v=1.5.0-alpha.2';
import { referenceSpecs } from './structured-list.js';
import { fieldDefaults } from './field-values.js?v=04.14.1';
import { isThemeSettings, themeSettingsPath, parseManagedSource, assertConfigurationLayout } from './configuration.js';
import {assertThemeSettingsShape, mergeThemeSettings, validateThemeOverrides, loadThemeContract} from './theme-contract.js?v=1.5.0-alpha.2';
import { assertThemeList, checkTheme } from './themes.js?v=0.6.0-rc.5&patch=1.5.0-alpha.2';
import {pageCompiledIndex, compiledDigest, readCompiled} from './compiled.js?v=04.11';

const copy = value => structuredClone(value);
const newId = () => globalThis.crypto?.randomUUID?.() || `knot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
import {safePath} from './path.js';
export {safePath} from './path.js';

export function createKnott({ base = new URL('../../', import.meta.url), fetcher = globalThis.fetch, storage, storageKey, diagnostics = false, compiled } = {}) {
  base = new URL(base, import.meta.url);
  const compiledIndex = compiled === undefined ? pageCompiledIndex(base) : compiled;
  // Explicit refreshes and publication receipts always consult YAML.
  const bypassCompiled = new Set();
  const key = storageKey || `knott:drafts:v2:${base.href}`;
  const recordEvents=createRecordEvents('staged');
  const cache = new Map(), pending = new Map(), parsed = new Map(), listeners = new Map();
  // A bounded, per-client cache of validated YAML values. Never expose its objects.
  const parsedLimit = 64;
  const metrics = diagnostics ? {requests:0, sourceHits:0, joinedRequests:0, parseCalls:0, parsedHits:0, parseMs:0, copyMs:0, compiledHits:0, compiledFallbacks:0} : null;
  const tick = () => globalThis.performance.now();
  function count(name, amount = 1) { if (metrics) metrics[name] += amount; }
  function clone(value) {
    if (!metrics) return copy(value);
    const start = tick(); try { return copy(value); } finally { count('copyMs', tick()-start); }
  }
  function performanceStats() { return metrics ? {...metrics, parsedEntries:parsed.size, cachedSources:cache.size, pendingRequests:pending.size} : null; }
  let snapshots = new Map(), storageAvailable = false, storageWarning = '', storageCorrupt = false;
  let writeQueue = Promise.resolve(), lastStoredRaw = null, externalRevision = 0, activeRevision = null, migration;
  function decodeSnapshots(raw) {
    if (raw === null) return new Map();
    const data = JSON.parse(raw), next = new Map();
    if (data.version !== 2 || !Array.isArray(data.files)) throw new Error('Unrecognised draft format');
    for (const entry of data.files) {
      safePath(entry.path);
      if (next.has(entry.path) || typeof entry.source !== 'string' || !(entry.base === null || typeof entry.base === 'string')) throw new Error('Invalid draft');
      if (entry.previous !== undefined && (!Array.isArray(entry.previous) || entry.previous.some(source => source !== null && typeof source !== 'string'))) throw new Error('Invalid acknowledged-source history');
      parseManagedSource(entry.path, entry.source); next.set(entry.path, entry);
    }
    return next;
  }
  if (storage === undefined) { try { storage = globalThis.localStorage; } catch { storage = null; } }
  if (storage) {
    try {
      lastStoredRaw = storage.getItem(key);
      snapshots = decodeSnapshots(lastStoredRaw);
      storageAvailable = true;
    } catch {
      snapshots.clear(); storageCorrupt = true;
      storageWarning = 'Saved drafts could not be read. Export or recover browser storage before making new edits.';
    }
  } else storageWarning = 'Browser storage is unavailable. Drafts last only until this page closes; export them before leaving.';

  const locked = action => {
    const result = writeQueue.then(async () => {
      activeRevision = externalRevision;
      try { return await action(); } finally { activeRevision = null; }
    });
    writeQueue = result.catch(() => {}); return result;
  };
  function draftConflict() {
    const error = new Error('Drafts changed in another tab while this edit was saving. Your input is unchanged. Review the newer drafts before saving again.');
    error.code = 'DRAFT_CONFLICT'; return error;
  }
  function adoptExternal(raw) {
    if (raw === lastStoredRaw) return;
    try {
      const next = decodeSnapshots(raw);
      snapshots = next; lastStoredRaw = raw; externalRevision += 1; migration = undefined;
      storageWarning = activeRevision === null ? '' : draftConflict().message;
      notify('*', { type: 'external' });
    } catch {
      storageCorrupt = true; externalRevision += 1;
      storageWarning = 'Another tab supplied unreadable drafts. Export current work before reloading.';
      throw new Error(storageWarning);
    }
  }
  function persist(next = snapshots) {
    if (storageCorrupt) throw new Error(storageWarning);
    if (activeRevision !== null && activeRevision !== externalRevision) throw draftConflict();
    if (!storage) { snapshots = next; return; }
    // Storage notifications can arrive after this mutation resumes. Read the
    // current value once more, with no await between this check and the write.
    let currentRaw;
    try { currentRaw = storage.getItem(key); }
    catch { storageAvailable = false; throw new Error('Browser storage cannot be read. Export your drafts before leaving.'); }
    if (currentRaw !== lastStoredRaw) { adoptExternal(currentRaw); throw draftConflict(); }
    const nextRaw = JSON.stringify({ version: 2, files: [...next.values()] });
    try { storage.setItem(key, nextRaw); snapshots = next; lastStoredRaw = nextRaw; storageAvailable = true; storageWarning = ''; }
    catch { storageAvailable = false; storageWarning = 'Browser storage could not save this edit. Export existing drafts or free browser storage and try again.'; throw new Error(storageWarning); }
  }
  function notify(name, detail = {}) {
    for (const topic of new Set([name, '*'])) for (const callback of listeners.get(topic) || []) {
      try { callback({ string: name, ...detail }); } catch (error) { console.warn('Knott subscriber failed:', error); }
    }
  }
  // Previous acknowledged bytes only live with a pending publication receipt.
  // They distinguish intermediate Pages deployments from a newer remote edit.
  function withBase(snapshot, base, source = snapshot.source) {
    const origin = Object.hasOwn(snapshot, 'origin') ? snapshot.origin : snapshot.base;
    const previous = new Set(snapshot.previous || []);
    previous.add(snapshot.base); previous.add(origin);
    previous.delete(base); previous.delete(origin);
    const next = { ...snapshot, source, base, origin };
    if (previous.size) next.previous = [...previous]; else delete next.previous;
    return next;
  }
  async function published(path, fresh = false, optional = false) {
    safePath(path);
    const required = source => {
      if (source === null && !optional) throw new Error(`${path}: HTTP 404`);
      return source;
    };
    if (fresh) bypassCompiled.add(path);
    // A refresh must not join an older ordinary request. Concurrent refreshes
    // may share work; the newest request alone may update the source cache.
    let entry = pending.get(path);
    if (!fresh && cache.has(path) && !entry?.fresh) {
      count('sourceHits'); return required(cache.get(path));
    }
    if (entry && (!fresh || entry.fresh)) {
      entry.optional ||= optional;
      count('joinedRequests'); return required(await entry.promise);
    }
    entry = {fresh, optional, promise:null};
    pending.set(path, entry);
    entry.promise = (async () => {
      const digest = !fresh && !bypassCompiled.has(path) && !snapshots.has(path) && globalThis.crypto?.subtle ? compiledDigest(compiledIndex, path) : null;
      if (digest) {
        try {
          count('requests');
          const artifact = await readCompiled({base, fetcher, path, digest});
          if (pending.get(path) === entry) {
            cache.set(path, artifact.source);
            parsed.delete(path); parsed.set(path, {source:artifact.source, value:artifact.value});
            if (parsed.size > parsedLimit) parsed.delete(parsed.keys().next().value);
          }
          count('compiledHits'); return artifact.source;
        } catch { count('compiledFallbacks'); bypassCompiled.add(path); }
      }
      count('requests');
      const response = await fetcher(new URL(path, base), { cache: 'no-cache' });
      if (!response.ok && response.status !== 404) throw new Error(`${path}: HTTP ${response.status}`);
      const source = response.status === 404 ? null : await response.text();
      if (pending.get(path) === entry && (source !== null || entry.optional)) cache.set(path, source);
      return source;
    })();
    try { return required(await entry.promise); }
    finally { if (pending.get(path) === entry) pending.delete(path); }
  }
  async function readFile(path, { fresh = false, optional = false } = {}) {
    safePath(path);
    const snapshot = snapshots.get(path);
    if (snapshot && snapshot.source !== snapshot.base && !fresh) return snapshot.source;
    const source = await published(path, fresh, optional || snapshot?.base === null || snapshot?.origin === null || snapshot?.previous?.includes(null));
    if (snapshots.get(path) !== snapshot) return readFile(path, {optional});
    if (!snapshot) return source;
    if (snapshot.source !== snapshot.base) return snapshot.source;
    // A committed snapshot bridges the Pages deployment delay, then yields
    // to a different, newer published version on explicit refresh.
    if (source === snapshot.source || (source !== snapshot.origin && source !== null && !snapshot.previous?.includes(source))) {
      const next = new Map(snapshots); next.delete(path);
      try { persist(next); } catch { /* Keep any newer external snapshot. */ }
      return snapshots.get(path)?.source ?? source;
    }
    return snapshot.source;
  }
  async function load(path, options) {
    const source = await readFile(path, options);
    if (source === null) { parsed.delete(path); return null; }
    const entry = parsed.get(path);
    if (entry?.source === source) {
      count('parsedHits'); parsed.delete(path); parsed.set(path, entry);
      return clone(entry.value);
    }
    // Compare exact effective bytes, including drafts and acknowledged receipts.
    // Invalid YAML is never cached; a failed parse cannot poison a later read.
    parsed.delete(path);
    let value;
    const start = metrics ? tick() : 0;
    count('parseCalls');
    try { value = parse(source); }
    catch (error) { throw new Error(`${path}: ${error.message}`); }
    finally { if (metrics) count('parseMs', tick()-start); }
    parsed.set(path, {source, value});
    if (parsed.size > parsedLimit) parsed.delete(parsed.keys().next().value);
    return clone(value);
  }
  async function migrateDraftPaths() {
    if (!snapshots.size) return;
    const legacy = [...snapshots.values()].some(file => relocatePath(file.path) !== file.path || (file.path === 'knott.yaml' && Object.values(parse(file.source).strings || {}).some(def => relocatePath(def.data) !== def.data || relocatePath(def.schema) !== def.schema)));
    if (!legacy) return;
    const source = await published('knott.yaml'), current = parse(source);
    // Keep old projects and arbitrary custom file locations usable.
    if (!Object.values(current.strings || {}).some(def => def.data?.startsWith('data/strings/') || def.schema?.startsWith('data/schemas/'))) return;
    const next = new Map();
    for (const file of snapshots.values()) {
      const moved = { ...file, path: relocatePath(file.path) };
      if (file.path === 'knott.yaml') {
        const previous = file.base === null ? null : relocateManifest(parse(file.base));
        if (previous && !sameData(previous, current)) throw new Error('The project configuration changed while older drafts were pending. Export the drafts from Repository before reconciling knott.yaml; the saved drafts have not been replaced.');
        moved.base = source; moved.origin = source;
        const updated = relocateManifest(parse(file.source));
        moved.source = sameData(updated, current) ? source : stringify(updated);
      }
      if (next.has(moved.path)) throw new Error(`Two saved drafts map to ${moved.path}. Export the drafts before upgrading; no draft has been replaced.`);
      next.set(moved.path, moved);
    }
    if (storage && lastStoredRaw !== null) {
      const backupKey = `knott:drafts:before-03B.1:${base.href}`;
      if (storage.getItem(backupKey) === null) storage.setItem(backupKey, lastStoredRaw);
    }
    persist(next);
  }
  async function config() {
    migration ??= migrateDraftPaths().catch(error => { migration = undefined; throw error; });
    await migration;
    const manifest = await load('knott.yaml');
    if (!isObject(manifest) || !isObject(manifest.strings)) throw new Error('knott.yaml must define a strings mapping.');
    return manifest;
  }
  async function definition(name) {
    const manifest = await config();
    if (!Object.hasOwn(manifest.strings, name)) throw new Error(`Unknown string: ${name}`);
    const def = manifest.strings[name]; safePath(def.data); safePath(def.schema); return def;
  }
  async function get(name, id) {
    const records = await load((await definition(name)).data);
    if (!Array.isArray(records)) throw new Error(`${name}: expected a list of knots`);
    return id === undefined ? records : records.find(record => record.id === id) ?? null;
  }
  async function schema(name) { return load((await definition(name)).schema); }
  async function assertPageRoutes(manifest, changedName, changedRecords, getRecords = get) {
    await assertAuthoredPages(manifest,name=>name===changedName?changedRecords:getRecords(name));
    const paths = new Set();
    for (const name of Object.keys(manifest.strings)) {
      const path = stringPath(manifest, name);
      if (path === null) continue;
      const records = name === changedName ? changedRecords : await getRecords(name);
      for (const endpoint of [path, ...records.filter(record => !isEntryOnly(record)).map(record => `${path}/${knotSlug(record)}`)]) {
        if (paths.has(endpoint)) throw new Error(`Duplicate publishing path or page slug: ${endpoint}.`);
        paths.add(endpoint);
      }
    }
  }
  async function validateRecords(name, records, structure = null) {
    const value = structure || await schema(name), manifest = await config();
    assertSchema(value);
    if(structure)await assertThreadSchemas(manifest,other=>other===name?value:schema(other));
    for (const {field} of referenceSpecs(value)) if (!Object.hasOwn(manifest.strings, field.string)) throw new Error(`Unknown reference string: ${field.string}.`);
    await assertRecords(records, value, other => other === name ? records : get(other));
    if (manifest.strings[name]?.publish?.enabled || authoredPages(manifest).some(p=>p.source.string===name)) await assertPageRoutes(manifest, name, records);
    return records;
  }
  async function trackedPaths() {
    const manifest = await config(), paths = new Set(['knott.yaml', manifest.weaves || 'fabric/weaves/saved.yaml']);
    for (const def of Object.values(manifest.strings)) { paths.add(safePath(def.schema)); paths.add(safePath(def.data)); }
    if (typeof manifest.weaves === 'string') paths.add(safePath(manifest.weaves));
    if(chainPathAvailable(manifest))paths.add(chainPath);
    for (const path of snapshots.keys()) paths.add(path);
    return paths;
  }
  async function stageMany(entries, topic, events=[]) {
    const next = new Map(snapshots);
    for (const { path, source } of entries) {
      safePath(path); parseManagedSource(path, source);
      const existing = next.get(path);
      const original = existing ? existing.base : await published(path, false, true);
      const origin = existing && Object.hasOwn(existing, 'origin') ? existing.origin : original;
      if (source === original && !existing) continue;
      next.set(path, { ...existing, path, source, base: original, origin });
    }
    persist(next);
    if(storageAvailable)recordEvents.emit(events);
    notify(topic, { type: 'change' });
  }
  async function assertReferencesRetained(name, previous, next) {
    const removed = new Set(previous.filter(record => !next.some(item => item.id === record.id)).map(record => record.id));
    if (!removed.size) return;
    for (const other of Object.keys((await config()).strings)) {
      const fields = referenceSpecs(await schema(other)).filter(spec=>spec.field.string===name);
      if (!fields.length) continue;
      const found = (other === name ? next : await get(other)).find(record => fields.some(spec=>spec.values(record).some(value=>removed.has(value))));
      if (found) throw new Error(`This knot is referenced by ${other} (${found.id}). Remove or change that reference first.`);
    }
  }
  async function validateConfiguration(previous, next, getRecords = get, getSchema = schema, pageReader = readFile) {
    assertConfigurationLayout(previous, next);
    if (next.project !== undefined && (!isObject(next.project) || (next.project.name !== undefined && typeof next.project.name !== 'string'))) throw new Error('Project settings must be a mapping with a text name.');
    if (next.publishing !== undefined) assertPublishing(next.publishing);
    if (next.fabric !== undefined) {
      if (!isObject(next.fabric)) throw new Error('Website settings must be a mapping.');
      if (next.fabric.theme !== undefined && !validKey(next.fabric.theme)) throw new Error('Use a simple theme folder name.');
      if (next.fabric.themes !== undefined) assertThemeList(next.fabric.themes);
      if (next.fabric.string !== undefined && !Object.hasOwn(next.strings, next.fabric.string)) throw new Error('Choose an existing home string.');
      const activeTheme = next.fabric.theme || 'index';
      assertThemeSettingsShape(next.fabric.themeSettings);
      const themeChanged = activeTheme !== (previous.fabric?.theme || 'index');
      if (themeChanged) { await checkTheme({readFile}, activeTheme); await loadThemeContract({readFile}, activeTheme, {fresh:true}); }
      for (const id of Object.keys(next.fabric.themeSettings || {})) {
        if ((themeChanged && id===activeTheme) || !sameData(next.fabric.themeSettings[id],previous.fabric?.themeSettings?.[id])) await validateThemeOverrides({readFile,schema:getSchema},next,id,{fresh:true});
      }
    }
    for (const [name, def] of Object.entries(next.strings)) {
      if (!validKey(name) || !isObject(def)) throw new Error('Invalid String definition.');
      if (def.label !== undefined && typeof def.label !== 'string') throw new Error('String labels must be text.');
      if (def.publish !== undefined && (!isObject(def.publish) || (def.publish.enabled !== undefined && typeof def.publish.enabled !== 'boolean'))) throw new Error('Invalid page publishing settings.');
      safePath(def.data); safePath(def.schema);
    }
    await assertPageRoutes(next, null, null, getRecords);
    await assertThreadSchemas(next,getSchema);
    await assertPageAssets(next,pageReader);
  }
  async function configurationFiles() {
    const manifest = await config(), path = themeSettingsPath(manifest);
    const files = ['knott.yaml'];
    if (await readFile(path, {optional:true}) !== null) files.push(path);
    return files;
  }
  async function stageConfiguration(path, source, expected) {
    return locked(async () => {
      if (!(await configurationFiles()).includes(path)) throw new Error('Only knott.yaml and the existing active theme settings.js can be edited here.');
      const current = await readFile(path, {fresh:true});
      if (expected !== undefined && expected !== current) throw new Error('This configuration changed since it was opened. Reopen it before saving.');
      const value = parseManagedSource(path, source);
      if (path === 'knott.yaml') await validateConfiguration(await config(), value);
      await stageMany([{path, source}], '*');
      return source;
    });
  }
  async function stageFile(path, source, options = {}) {
    const origin=recordOrigin(options,['expected','provenance']),{expected}=options;
    return locked(async () => {
      if (isThemeSettings(path)) throw new Error('Use the Configuration editor to edit theme settings.');
      if (!(await trackedPaths()).has(path)) throw new Error('This file is not managed by Knott. Create a string through the workbench first.');
      if(expected!==undefined&&expected!==await readFile(path,{optional:path===chainPath}))throw new Error('This file changed while the edit was saving. Reopen and review the newer version. Your input is retained.');
      const value = parse(source), manifest = await config(); let topic = '*',events=[];
      if (path === 'knott.yaml') throw new Error('Edit project settings through the workbench or the configuration API.');
      for (const [name, def] of Object.entries(manifest.strings)) {
        if (def.data === path) { await validateRecords(name, value); const previous=await get(name); await assertReferencesRetained(name, previous, value); topic = name; events=recordEvents.prepare(name,previous,value,origin); }
        if (def.schema === path) { assertSchema(value); await validateRecords(name, await get(name), value); await assertRelationSchemas(Object.keys(manifest.strings),other=>other===name?value:schema(other)); topic = name; }
      }
      if ((path === 'fabric/weaves/saved.yaml' || path === manifest.weaves) && !Array.isArray(value)) throw new Error('Saved weaves must be a list.');
      if(path===chainPath&&chainPathAvailable(manifest))assertSavedChains(value);
      if(path===(manifest.weaves||'fabric/weaves/saved.yaml')||path===chainPath)await assertPageAssets(manifest,(file,options)=>file===path?source:readFile(file,options));
      await stageMany([{ path, source }], topic,events); return copy(value);
    });
  }
  async function add(name, data, options={}) {
    const origin=recordOrigin(options);
    return locked(async () => {
      if (!isObject(data)) throw new Error('A knot must be an object.');
      const structure = await schema(name);
      const record = { ...fieldDefaults(structure), ...copy(data), id: data.id || newId() }, existing = await get(name);
      if ((await definition(name)).publish?.enabled && !isEntryOnly(record) && !record.slug) {
        const candidate = slugify(record[structure.presentation?.primary || structure.fields.find(field=>field.type!=='relation')?.name] || record.id) || slugify(record.id);
        const occupied = new Set(existing.filter(item => !isEntryOnly(item)).map(knotSlug));
        let slug = candidate, suffix = 2;
        while (occupied.has(slug)) slug = `${candidate}-${suffix++}`;
        record.slug = slug;
      }
      const records = [...existing, record];
      await validateRecords(name, records, structure);
      await stageMany([{ path: (await definition(name)).data, source: stringify(records) }], name,recordEvents.prepare(name,[],[record],origin)); return copy(record);
    });
  }
  async function update(name, id, patch, options = {}) {
    return locked(async () => {
      if (!isObject(patch)) throw new Error('An update must be an object.');
      if (Object.hasOwn(patch, 'id') && patch.id !== id) throw new Error('A knot id is stable and cannot be changed.');
      const plainObject = value => isObject(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
      const origin=recordOrigin(options,['expected','provenance']);
      const option = Object.getOwnPropertyDescriptor(options, 'expected');
      if (option && !Object.hasOwn(option, 'value')) throw new Error('Expected fields must be supplied as a plain object.');
      const expected = option?.value, expectations = [];
      if (expected !== undefined) {
        if (!plainObject(expected)) throw new Error('Expected fields must be supplied as a plain object.');
        for (const field of Reflect.ownKeys(expected)) {
          const property = Object.getOwnPropertyDescriptor(expected, field);
          if (typeof field !== 'string' || !Object.hasOwn(property, 'value')) throw new Error('Expected fields must use text keys and ordinary values.');
          // Undefined represents an absent field; all present values follow the
          // same data rules as stored records, including reserved-key checks.
          validateData({ [field]: property.value === undefined ? null : property.value });
          expectations.push([field, copy(property.value)]);
        }
      }
      const records = await get(name), index = records.findIndex(record => record.id === id);
      if (index === -1) throw new Error(`Knot not found: ${id}.`);
      for (const [field, value] of expectations) {
        const current = Object.hasOwn(records[index], field) ? records[index][field] : undefined;
        if (!sameData(current, value)) {
          const error = new Error('This knot changed after the form opened. Your input is kept. Reload the entry before saving again.');
          error.code = 'STALE_KNOT'; throw error;
        }
      }
      const updated = { ...records[index], ...copy(patch), id };
      if (sameData(updated, records[index])) return copy(records[index]);
      const previous=records[index];
      records[index] = updated;
      await validateRecords(name, records);
      await stageMany([{ path: (await definition(name)).data, source: stringify(records) }], name,recordEvents.prepare(name,[previous],[updated],origin)); return copy(records[index]);
    });
  }
  async function remove(name, id, options={}) {
    const origin=recordOrigin(options);
    return locked(async () => {
      const records = await get(name);
      if (!records.some(record => record.id === id)) throw new Error(`Knot not found: ${id}.`);
      const next = records.filter(record => record.id !== id);
      await assertReferencesRetained(name, records, next);
      await stageMany([{ path: (await definition(name)).data, source: stringify(next) }], name,recordEvents.prepare(name,[records.find(r=>r.id===id)],[],origin)); return true;
    });
  }
  async function setSchema(name, structure) {
    return locked(async () => {
      assertSchema(structure); await validateRecords(name, await get(name), structure);
      await assertRelationSchemas(Object.keys((await config()).strings),other=>other===name?structure:schema(other));
      await stageMany([{ path: (await definition(name)).schema, source: stringify(structure) }], name); return copy(structure);
    });
  }
  async function createString({ id, label, fields = [] }) {
    return locked(async () => {
      if (!validKey(id)) throw new Error('Use a lowercase string key beginning with a letter, followed by letters, digits, _ or -.');
      const manifest = await config();
      if (Object.hasOwn(manifest.strings, id)) throw new Error(`String already exists: ${id}.`);
      const structure = { presentation: { primary: fields.find(field=>field.type!=='relation')?.name || 'id', secondary: [] }, fields: copy(fields) }; assertSchema(structure);
      for (const {field} of referenceSpecs(structure)) if (field.string !== id && !Object.hasOwn(manifest.strings, field.string)) throw new Error(`Unknown reference string: ${field.string}.`);
      await assertRelationSchemas([...Object.keys(manifest.strings),id],other=>other===id?structure:schema(other));
      const def = { label: String(label || id), schema: `data/schemas/${id}.yaml`, data: `data/strings/${id}.yaml` };
      if (snapshots.has(def.schema) || snapshots.has(def.data) || await published(def.schema, false, true) !== null || await published(def.data, false, true) !== null) throw new Error('Files already exist for that string key, including any retained drafts. Restore the string definition in knott.yaml or choose a different key.');
      manifest.strings[id] = def;
      await stageMany([{ path: 'knott.yaml', source: stringify(manifest) }, { path: def.schema, source: stringify(structure) }, { path: def.data, source: stringify([]) }], id); return copy(def);
    });
  }
  /** Remove a collection registration. Its data, schema and pending drafts remain intact. */
  async function removeString(name) {
    return locked(async () => {
      const manifest = await config();
      if (!Object.hasOwn(manifest.strings, name)) throw new Error(`Unknown string: ${name}.`);
      if(savedThreads(manifest).some(t=>t.source===name))throw Error('This String is used by a saved Thread. Remove or change the Thread first.');
      const usedPage=authoredPages(manifest).find(p=>p.source.string===name);
      if(usedPage)throw new Error(`This String is used by Page ${usedPage.title}. Change or remove that Page first.`);
      const removed = manifest.strings[name];
      const files = [safePath(removed.data), safePath(removed.schema)];
      for (const other of Object.keys(manifest.strings)) {
        if (other === name) continue;
        const structure = await schema(other); assertSchema(structure);
        const field = structure.fields.find(field=>field.type==='relation'&&field.string===name)||referenceSpecs(structure).find(spec=>spec.field.string===name)?.field;
        if (field) throw new Error(`This string is referenced by ${manifest.strings[other].label || other} (${field.label || field.name}). Change or remove that reference field first.`);
      }
      const weavePath = safePath(manifest.weaves || 'fabric/weaves/saved.yaml');
      let weaves;
      try { weaves = await load(weavePath, { optional: true }); }
      catch (error) { throw new Error(`Saved weaves could not be checked. Fix ${weavePath} before removing this string. ${error.message}`); }
      if (weaves !== null && !Array.isArray(weaves)) throw new Error(`Saved weaves in ${weavePath} must be a list. Fix that file before removing this string.`);
      const weave = weaves?.find(item => item?.source === name);
      if (weave) throw new Error(`This string is used by the saved weave ${weave.name || weave.id || 'Unnamed weave'}. Change or remove that weave in ${weavePath} first.`);
      if(chainPathAvailable(manifest)){const chains=await load(chainPath,{optional:true});if(chains!==null){assertSavedChains(chains);const used=chains.find(c=>c.stages.some(s=>s.weave?.source===name||Object.values(s.outputs||{}).some(p=>p.source===name)));if(used)throw Error(`This string is used by the saved Chain ${used.name}. Remove or change that stage first.`);}}
      delete manifest.strings[name];
      authoredPages(manifest);
      if (manifest.fabric?.string === name) {
        const next = Object.keys(manifest.strings)[0];
        if (next) manifest.fabric.string = next;
        else delete manifest.fabric.string;
      }
      await stageMany([{ path: 'knott.yaml', source: stringify(manifest) }], name);
      return { id: name, label: removed.label || name, files, homepage: manifest.fabric?.string || Object.keys(manifest.strings)[0] || null };
    });
  }
  function assertPublishing(value) {
    if (!isObject(value)) throw new Error('Publishing settings must be an object.');
    if (value.compiledData !== undefined && typeof value.compiledData !== 'boolean') throw new Error('Publishing compiledData must be true or false.');
    if (value.enabled !== undefined && typeof value.enabled !== 'boolean') throw new Error('Publishing enabled must be true or false.');
    if (value.branch !== undefined && (typeof value.branch !== 'string' || !value.branch || /[\x00-\x20~^:?*\[\\]/.test(value.branch) || value.branch.includes('..') || value.branch.includes('@{') || value.branch.startsWith('/') || value.branch.endsWith('/') || value.branch.endsWith('.') || value.branch.split('/').some(part => !part || part.startsWith('.') || part.endsWith('.lock')))) throw new Error('Enter a valid publishing branch.');
    if (value.workflow !== undefined && (typeof value.workflow !== 'string' || !/^[a-zA-Z0-9_-]+\.ya?ml$/.test(value.workflow))) throw new Error('Use a workflow filename such as knott-publish.yml.');
    if (value.siteUrl !== undefined && value.siteUrl !== '') {
      let url; try { url = new URL(value.siteUrl); } catch { throw new Error('Use a full HTTP(S) site URL.'); }
      if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('Use a full HTTP(S) site URL without credentials, query or fragment.');
    }
  }
  async function setPublishing(patch) {
    return locked(async () => {
      if (!isObject(patch) || Object.keys(patch).some(key => !['enabled', 'branch', 'workflow', 'siteUrl', 'compiledData'].includes(key))) throw new Error('Unknown publishing setting.');
      const manifest = await config();
      manifest.publishing = { ...manifest.publishing, ...copy(patch) }; assertPublishing(manifest.publishing);
      await stageMany([{ path: 'knott.yaml', source: stringify(manifest) }], '*'); return copy(manifest.publishing);
    });
  }
  async function setFabric(patch) {
    return locked(async () => {
      if (!isObject(patch) || Object.keys(patch).some(key => !['theme', 'string', 'themes', 'themeSettings', 'pages', 'navigation', 'threads'].includes(key))) throw new Error('Unknown fabric setting.');
      const manifest = await config(), next = { ...manifest.fabric, ...copy(patch) };
      if (Object.hasOwn(patch,'themeSettings')) {
        const merged=mergeThemeSettings(manifest.fabric?.themeSettings,patch.themeSettings);
        if(Object.keys(merged).length)next.themeSettings=merged;else delete next.themeSettings;
        for(const id of Object.keys(patch.themeSettings))await validateThemeOverrides({readFile,schema},{...manifest,fabric:next},id,{fresh:true});
      }
      if (next.theme !== undefined && !validKey(next.theme)) throw new Error('Use a simple theme folder name.');
      if (next.themes !== undefined) assertThemeList(next.themes);
      if (next.string !== undefined && !Object.hasOwn(manifest.strings, next.string)) throw new Error('Choose an existing home string.');
      if (next.theme!==manifest.fabric?.theme && next.themeSettings?.[next.theme] && !Object.hasOwn(patch.themeSettings||{},next.theme)) await validateThemeOverrides({readFile,schema},{...manifest,fabric:next},next.theme,{fresh:true});
      manifest.fabric = next;
      if(Object.hasOwn(patch,'pages')||Object.hasOwn(patch,'navigation')||Object.hasOwn(patch,'threads'))await assertPageRoutes(manifest);
      if(Object.hasOwn(patch,'pages')||Object.hasOwn(patch,'theme')||Object.hasOwn(patch,'threads')){await assertThreadSchemas(manifest,schema);await assertPageAssets(manifest,readFile);}
      await stageMany([{ path: 'knott.yaml', source: stringify(manifest) }], '*'); return copy(next);
    });
  }
  async function setStringPublishing(name, patch) {
    return locked(async () => {
      if (!isObject(patch) || Object.keys(patch).some(key => !['enabled', 'path'].includes(key))) throw new Error('Unknown string publishing setting.');
      const manifest = await config();
      if (!Object.hasOwn(manifest.strings, name)) throw new Error(`Unknown string: ${name}.`);
      const next = { ...manifest.strings[name].publish, ...copy(patch) };
      if (next.enabled !== undefined && typeof next.enabled !== 'boolean') throw new Error('Page publishing enabled must be true or false.');
      manifest.strings[name].publish = next;
      await assertPageRoutes(manifest);
      await stageMany([{ path: 'knott.yaml', source: stringify(manifest) }], '*'); return copy(next);
    });
  }
  function syncDrafts() {
    if (!storage || storageCorrupt) throw new Error("Browser draft storage is unavailable.");
    adoptExternal(storage.getItem(key));
  }
  function changes() { return [...snapshots.values()].filter(file => file.source !== file.base).map(({ path, source, base }) => ({ path, source, base })); }
  function status() { return { dirtyCount: changes().length, storageAvailable, storageWarning }; }
  function subscribe(name, callback) {
    if (typeof callback !== 'function') throw new Error('Subscribe needs a callback.');
    if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(callback);
    return () => listeners.get(name)?.delete(callback);
  }
  async function refresh(name) {
    const def = await definition(name);
    await Promise.all([readFile(def.data, { fresh: true }), readFile(def.schema, { fresh: true })]);
    notify(name, { type: 'refresh' }); return get(name);
  }
  async function files() {
    const result = [];
    for (const path of await trackedPaths()) { const source = await readFile(path, { optional: true }); if (source !== null) result.push({ path, source }); }
    return result;
  }
  async function resetDrafts() {
    return locked(async () => {
      const next = new Map([...snapshots].filter(([, file]) => file.source === file.base));
      persist(next);
      migration = undefined;
      notify('*', { type: 'reset' });
    });
  }
  /** Adopt reviewed Git versions or stage edited resolutions, without writing Git. */
  async function reconcileChanges(entries) {
    return locked(async () => {
      if (!Array.isArray(entries) || !entries.length) throw new Error('Choose at least one file to resolve.');
      const paths = new Set(), prepared = entries.map(entry => {
        safePath(entry?.path);
        if (paths.has(entry.path)) throw new Error(`Repeated resolved file: ${entry.path}.`);
        paths.add(entry.path);
        if (typeof entry.source !== 'string' || !(entry.base === null || typeof entry.base === 'string')) throw new Error('Every resolution needs the reviewed local source and base.');
        if (!(entry.remoteSource === null || typeof entry.remoteSource === 'string')) throw new Error('Every resolution needs the reviewed GitHub source, or null for a missing file.');
        if (typeof entry.resolvedSource !== 'string') throw new Error('A resolution must contain source text. File deletion is not implicit.');
        parseManagedSource(entry.path, entry.resolvedSource);
        return { path: entry.path, source: entry.source, base: entry.base, remoteSource: entry.remoteSource, resolvedSource: entry.resolvedSource };
      });
      const checkDrafts = () => {
        for (const entry of prepared) {
          const current = snapshots.get(entry.path);
          if (!current || current.source !== entry.source || current.base !== entry.base) {
            const error = new Error(`${entry.path}: the local draft changed after this review. Review it again before resolving.`);
            error.code = 'DRAFT_CONFLICT'; throw error;
          }
        }
      };
      checkDrafts();
      const managed = await trackedPaths();
      for (const entry of prepared) if (!managed.has(entry.path)) throw new Error(`${entry.path}: this file is not managed by Knott.`);
      const resolved = new Map(prepared.map(entry => [entry.path, entry.resolvedSource]));
      const candidate = async (path, optional = false) => {
        safePath(path);
        const source = resolved.has(path) ? resolved.get(path) : await readFile(path, { optional });
        return source === null ? null : parse(source);
      };
      const manifest = await candidate('knott.yaml');
      if (!isObject(manifest) || !isObject(manifest.strings)) throw new Error('knott.yaml must define a strings mapping.');
      const records = new Map(), schemas = new Map();
      await Promise.all(Object.entries(manifest.strings).map(async ([name, definition]) => {
        if (!validKey(name) || !isObject(definition)) throw new Error(`Invalid string definition: ${name}.`);
        const [data, structure] = await Promise.all([candidate(definition.data), candidate(definition.schema)]);
        if (!Array.isArray(data)) throw new Error(`${name}: expected a list of knots.`);
        assertSchema(structure);
        for (const {field} of referenceSpecs(structure)) if (!Object.hasOwn(manifest.strings, field.string)) throw new Error(`Unknown reference string: ${field.string}.`);
        records.set(name, data); schemas.set(name, structure);
      }));
      await assertRelationSchemas([...schemas.keys()],name=>schemas.get(name));
      await Promise.all([...records].map(([name, data]) => assertRecords(data, schemas.get(name), other => records.get(other))));
      await assertPageRoutes(manifest, null, null, name => records.get(name));
      const pageReader=(file,options)=>resolved.has(file)?resolved.get(file):readFile(file,options);
      if (resolved.has('knott.yaml')) await validateConfiguration(await config(), manifest, name => records.get(name), name => schemas.get(name),pageReader);
      else {await assertThreadSchemas(manifest,name=>schemas.get(name));await assertPageAssets(manifest,pageReader);}
      if (manifest.weaves !== undefined && typeof manifest.weaves !== 'string') throw new Error('The weaves setting must be a repository path.');
      const weavePath = manifest.weaves || 'fabric/weaves/saved.yaml', weaves = await candidate(weavePath, true);
      if (weaves !== null && !Array.isArray(weaves)) throw new Error('Saved weaves must be a list.');
      // A formerly managed weave path may still be among the reviewed files.
      const currentWeavePath = (await config()).weaves || 'fabric/weaves/saved.yaml';
      for (const entry of prepared) if ((entry.path === currentWeavePath || entry.path === weavePath) && !Array.isArray(parse(entry.resolvedSource))) throw new Error('Saved weaves must be a list.');
      if(chainPathAvailable(manifest)){const chains=await candidate(chainPath,true);if(chains!==null)assertSavedChains(chains);}
      checkDrafts();
      const next = new Map(snapshots);
      for (const entry of prepared) next.set(entry.path, withBase(snapshots.get(entry.path), entry.remoteSource, entry.resolvedSource));
      persist(next); migration = undefined;
      notify('*', { type: 'reconcile' });
      return { files: prepared.length, dirtyCount: changes().length };
    });
  }
  async function acceptChanges(committed = changes()) {
    return locked(async () => {
      const next = new Map(snapshots);
      for (const file of committed) {
        const current = next.get(file.path); if (!current) continue;
        // Retain newer in-page edits against the just-committed source.
        next.set(file.path, withBase(current, file.source));
      }
      try { persist(next); } catch (error) {
        // Git already succeeded. Keep the acknowledged state for storage errors,
        // but never replace a newer external snapshot after a draft conflict.
        if (error.code !== 'DRAFT_CONFLICT' && !storageCorrupt) snapshots = next;
      }
      notify('*', { type: 'commit' });
    });
  }
  if (typeof window !== 'undefined' && storage) window.addEventListener('storage', event => {
    if (event.key !== key) return;
    // Read the newest value; event.newValue may already have been superseded.
    try { adoptExternal(storage.getItem(key)); }
    catch { storageWarning = 'Another tab supplied unreadable drafts. Export current work before reloading.'; }
  });
  async function relations(name, {basePath='/'}={}) { return resolveRelations({config,get,schema},name,await schema(name),{basePath}); }
  return Object.freeze({ config, relations, get, schema, refresh, add, update, remove, setSchema, createString, removeString, setPublishing, setFabric, setStringPublishing, readFile, stageFile, configurationFiles, stageConfiguration, files, changes, syncDrafts, status, subscribe, subscribeRecordEvents:recordEvents.subscribe, resetDrafts, reconcileChanges, acceptChanges, performanceStats });
}

export const knott = createKnott({diagnostics: new URLSearchParams(globalThis.location?.search || '').get('knott-perf') === '1'});
