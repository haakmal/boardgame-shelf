/** Optional page-local shared views. No writes, storage, DOM, or global singleton. */
import { filterKnots, validateConditions } from './conditions.js?v=04.14.1';

const identifier = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value) && !['constructor', 'prototype', '__proto__'].includes(value);
const freeze = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
};
const own = (object, key) => Object.hasOwn(object, key);
// Compare ordinary YAML values without conflating -0 with 0 or depending on
// JSON serialization. Array order matters; record key order is retained too.
function sameValue(a, b) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a), other = Object.keys(b);
  return keys.length === other.length && keys.every((key, i) => key === other[i] && sameValue(a[key], b[key]));
}
const empty = value => value === undefined || value === null || value === '' || (Array.isArray(value) && !value.length);
const noRecords = Object.freeze([]);
const errorText = error => error instanceof Error ? error.message : String(error);
const defaultError = error => console.warn('Knott Thread subscriber failed:', error);

// A contribution is an AND list. Each {any: [...]} clause is an explicit OR
// group of ordinary conditions. Empty OR groups are invalid, not unrestricted.
function normalise(filters, schema) {
  if (!Array.isArray(filters)) throw new Error('Thread conditions must be a list.');
  const result = filters.map(rule => {
    if (rule && typeof rule === 'object' && own(rule, 'any')) {
      if (Object.keys(rule).length !== 1 || !Array.isArray(rule.any) || !rule.any.length) throw new Error('An any group needs one or more conditions.');
      return {any: rule.any.map(item => normaliseRule(item, schema))};
    }
    return normaliseRule(rule, schema);
  });
  return freeze(result);
}
function normaliseRule(rule, schema) {
  validateConditions([rule], schema);
  // Only the existing condition vocabulary is accepted. No functions or context.
  if (Object.keys(rule).some(key => !['field', 'operator', 'value'].includes(key))) throw new Error('Unsupported Thread condition property.');
  return ['empty', 'filled'].includes(rule.operator)
    ? {field: rule.field, operator: rule.operator}
    : {field: rule.field, operator: rule.operator, value: rule.value};
}
function matchAll(records, rules, schema) {
  if (!rules.length) return records;
  // For active comparisons missing values never match (including is not).
  // Explicit empty/filled conditions intentionally keep their original semantics.
  const present = records.filter(record => rules.every(rule => ['empty', 'filled'].includes(rule.operator) || !empty(own(record, rule.field) ? record[rule.field] : undefined)));
  return filterKnots(present, rules, {schema});
}
function evaluate(records, contributions, schema) {
  const rules = [...contributions.values()].flat();
  const ordinary = rules.filter(rule => !own(rule, 'any'));
  let matches = matchAll(records, ordinary, schema);
  for (const group of rules.filter(rule => own(rule, 'any'))) {
    const eligible = new Set(group.any.flatMap(rule => matchAll(matches, [rule], schema)));
    matches = matches.filter(record => eligible.has(record));
  }
  return matches;
}

/** Create one explicitly owned registry for a page and its chosen Knott client. */
export function filterThreadRecords(records, filters, schema) {
  return evaluate(records, new Map([["baseline", normalise(filters,schema)]]), schema);
}
export function createThreadRegistry({knott, onError = defaultError, definitions = []} = {}) {
  const baselines = new Map(definitions.map(t=>[t.id,freeze(structuredClone(t))]));
  if (!knott || ['get', 'schema', 'subscribe'].some(key => typeof knott[key] !== 'function')) throw new TypeError('Threads need a Knott client.');
  if (typeof onError !== 'function') throw new TypeError('Thread onError must be a function.');
  const sources = new Map(), threads = new Map();
  let disposed = false, unsubscribe;
  const assertOpen = () => { if (disposed) throw new Error('Thread registry is disposed.'); };
  const report = error => { try { onError(error); } catch { /* A consumer cannot interrupt other consumers. */ } };
  const current = source => !disposed && sources.get(source.name) === source;
  const active = thread => current(thread.source) && threads.get(thread.name) === thread;
  const ensureThread = thread => { if (!active(thread)) throw new Error('Thread is closed.'); };
  function deliver(thread, callback, snapshot) {
    try { callback(snapshot); } catch (error) { report(error); }
  }
  function emit(thread, snapshot) {
    thread.queue.push(snapshot);
    if (thread.delivering) return;
    thread.delivering = true;
    try {
      while (thread.queue.length && active(thread)) {
        const next = thread.queue.shift();
        for (const [callback, after] of [...thread.listeners]) {
          if (active(thread) && thread.listeners.get(callback) === after && next.revision > after) deliver(thread, callback, next);
        }
      }
    } finally { thread.delivering = false; }
  }
  function snapshot(thread, status, records = noRecords, error = null) {
    const previous = thread.snapshot;
    const next = Object.freeze({name: thread.name, source: thread.source.name, status,
      revision: previous ? previous.revision + 1 : 0,
      totalCount: thread.source.data?.records.length ?? 0, matchingCount: records.length,
      records: Object.isFrozen(records) ? records : Object.freeze(records),
      contributionCount: thread.contributions.size, error});
    thread.snapshot = next;
    if (previous) emit(thread, next);
  }
  function update(thread) {
    if (!active(thread)) return;
    const {data, error} = thread.source;
    if (!data) { snapshot(thread, error === null ? 'loading' : 'error', noRecords, error); return; }
    try {
      for (const filters of thread.contributions.values()) normalise(filters, data.schema);
      const baseline=thread.baseline?filterThreadRecords(data.records,thread.baseline.filters,data.schema):data.records;
      snapshot(thread, 'ready', evaluate(baseline, thread.contributions, data.schema));
    } catch (failure) { snapshot(thread, 'error', noRecords, errorText(failure)); }
  }
  // One read pair per source per refresh batch; reject obsolete asynchronous
  // results, and coalesce changes that arrive before the read starts.
  function request(source) {
    if (!current(source)) return Promise.resolve();
    source.epoch++;
    if (!source.pending) {
      source.pending = Promise.resolve().then(async () => {
        try {
          while (current(source)) {
            const epoch = source.epoch;
            let data, failure = null;
            try {
              const [records, schema] = await Promise.all([knott.get(source.name), knott.schema(source.name)]);
              if (!Array.isArray(records) || !schema || !Array.isArray(schema.fields)) throw new Error('Thread source requires a collection and schema.');
              data = source.data && sameValue(records, source.data.records) && sameValue(schema, source.data.schema)
                ? source.data : {records: freeze(structuredClone(records)), schema: freeze(structuredClone(schema))};
            } catch (error) { failure = errorText(error); }
            if (!current(source)) break;
            if (epoch !== source.epoch) continue;
            const changed = failure !== source.error || (data ?? null) !== source.data;
            if (changed || (!source.data && failure === null)) {
              source.data = failure === null ? data : null;
              source.error = failure;
              for (const thread of [...source.threads]) update(thread);
            }
            // A subscriber may synchronously request another refresh.
            if (epoch === source.epoch) break;
          }
        } finally { source.pending = null; }
      });
    }
    return source.pending;
  }
  function listen() {
    if (unsubscribe) return;
    unsubscribe = knott.subscribe('*', event => {
      if (disposed) return;
      if (!event?.string || event.string === '*') {
        for (const source of sources.values()) request(source);
      } else if (sources.has(event.string)) request(sources.get(event.string));
    });
  }
  function stopListening() {
    const stop = unsubscribe; unsubscribe = undefined;
    stop?.();
  }
  function open(name, sourceName) {
    assertOpen();
    if (!identifier(name) || !identifier(sourceName)) throw new Error('Thread and String need valid IDs.');
    const baseline=baselines.get(name);
    if(baseline&&baseline.source!==sourceName)throw new Error(`Saved Thread ${name} uses String ${baseline.source}.`);
    const existing = threads.get(name);
    if (existing) {
      if (existing.source.name !== sourceName) throw new Error(`Thread ${name} already uses String ${existing.source.name}.`);
      return existing.handle;
    }
    let source = sources.get(sourceName);
    const newSource = !source;
    if (!source) { source = {name: sourceName, threads: new Set(), epoch: 0, pending: null, data: null, error: null}; sources.set(sourceName, source); }
    const thread = {name, source, baseline, contributions: new Map(), listeners: new Map(), queue: [], delivering: false, snapshot: null};
    thread.handle = Object.freeze({
      name, source: sourceName,
      snapshot() { ensureThread(thread); return thread.snapshot; },
      sourceSnapshot() { ensureThread(thread); return source.data ? Object.freeze({records: source.data.records, schema: source.data.schema}) : null; },
      async ready() {
        ensureThread(thread);
        while (source.pending) await source.pending;
        ensureThread(thread); return thread.snapshot;
      },
      subscribe(callback, {immediate = true} = {}) {
        ensureThread(thread);
        if (typeof callback !== 'function') throw new TypeError('Thread subscribe needs a callback.');
        // Each subscription owns a distinct wrapper, even for the same callback.
        const listener = value => callback(value);
        thread.listeners.set(listener, thread.snapshot.revision);
        if (immediate) deliver(thread, listener, thread.snapshot);
        return () => thread.listeners.delete(listener);
      },
      setFilters(contributor, filters) {
        ensureThread(thread);
        if (!identifier(contributor)) throw new Error('Filter contribution needs a valid ID.');
        const next = normalise(filters, source.data?.schema);
        if (!next.length) return thread.handle.clearFilters(contributor);
        if (sameValue(next, thread.contributions.get(contributor))) return thread.snapshot;
        thread.contributions.set(contributor, next); update(thread); return thread.snapshot;
      },
      clearFilters(contributor) {
        ensureThread(thread);
        if (!identifier(contributor)) throw new Error('Filter contribution needs a valid ID.');
        if (thread.contributions.delete(contributor)) update(thread);
        return thread.snapshot;
      }
    });
    threads.set(name, thread); source.threads.add(thread);
    update(thread);
    try { listen(); }
    catch (error) { close(name); throw error; }
    if (newSource) request(source);
    return thread.handle;
  }
  function close(name) {
    assertOpen();
    const thread = threads.get(name);
    if (!thread) return false;
    threads.delete(name); thread.listeners.clear(); thread.queue.length = 0; thread.contributions.clear();
    thread.source.threads.delete(thread);
    if (!thread.source.threads.size) sources.delete(thread.source.name);
    if (!threads.size) stopListening();
    return true;
  }
  return Object.freeze({open, close,
    async refresh(sourceName) {
      assertOpen();
      const source = sources.get(sourceName);
      if (!source) throw new Error('Thread source is not open.');
      await request(source);
    },
    dispose() {
      if (disposed) return;
      for (const name of [...threads.keys()]) close(name);
      disposed = true;
    }
  });
}
