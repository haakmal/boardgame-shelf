// Connection credentials belong to this browser, never to managed project files.
const version = 1;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.hasOwn(value, key);
const fields = ['owner', 'repo', 'branch', 'token'];

function credentials(value) {
  if (!object(value) || fields.some(key => typeof value[key] !== 'string')) return null;
  const next = Object.fromEntries(fields.map(key => [key, value[key].trim()]));
  if (![next.owner, next.repo].every(name => /^[a-z0-9_.-]+$/i.test(name) && !['.', '..'].includes(name))) return null;
  const branch = next.branch;
  if (!branch || /[\x00-\x20~^:?*\[\\]/.test(branch) || branch.includes('..') || branch.includes('@{') || branch.startsWith('/') || branch.endsWith('/') || branch.endsWith('.') || branch.split('/').some(part => !part || part.startsWith('.') || part.endsWith('.lock'))) return null;
  if (!next.token || /[\x00-\x20\x7f]/.test(next.token)) return null;
  return next;
}

function browserStorage(name, supplied) {
  if (supplied !== undefined) return supplied;
  try { return globalThis[name] ?? null; } catch { return null; }
}

/** A tab connection survives refresh; remembering a device is an explicit choice. */
export function createRepositorySession({ project = new URL('../../', import.meta.url).href, sessionStorage, localStorage } = {}) {
  const location = new URL(project);
  if (location.username || location.password || location.search || location.hash) throw new Error('Use a project URL without credentials, a query or a fragment.');
  project = location.href;
  const key = `knott:repository-session:v${version}:${project}`;
  const tab = browserStorage('sessionStorage', sessionStorage);
  const device = browserStorage('localStorage', localStorage);
  let loaded = false, current = null;

  const marker = kind => JSON.stringify({ version, project, kind });
  function read(storage) {
    if (!storage) return { available: false, raw: null };
    try { return { available: true, raw: storage.getItem(key) }; }
    catch { return { available: false, raw: null }; }
  }
  function decode(raw) {
    try {
      const value = JSON.parse(raw);
      if (!object(value) || value.version !== version || value.project !== project) return null;
      if (value.kind === 'cleared' || value.kind === 'device') {
        return Object.keys(value).length === 3 ? { kind: value.kind } : null;
      }
      const names = ['version', 'project', 'kind', ...fields, 'remember'];
      if (value.kind !== 'credentials' || typeof value.remember !== 'boolean' || Object.keys(value).length !== names.length || names.some(name => !own(value, name))) return null;
      const next = credentials(value);
      if (!next || fields.some(name => next[name] !== value[name])) return null;
      return { kind: 'credentials', ...next, remember: value.remember };
    } catch { return null; }
  }
  function write(storage, raw) {
    if (!storage) return false;
    try { storage.setItem(key, raw); return storage.getItem(key) === raw; }
    catch { return false; }
  }
  // Replacing a failed removal with a non-secret marker also forgets the token.
  function erase(storage, fallback = 'cleared') {
    if (!storage) return true;
    try { storage.removeItem(key); if (storage.getItem(key) === null) return true; } catch { /* Try replacing the value. */ }
    return write(storage, marker(fallback));
  }
  function load() {
    if (loaded) return current && { ...current };
    loaded = true;
    const session = read(tab);
    // An unreadable or malformed tab value must not revive older device credentials.
    if (tab && !session.available) return null;
    let record;
    if (session.raw !== null && session.raw !== undefined) {
      record = decode(session.raw);
      if (!record || record.kind === 'cleared') return null;
      if (record.kind === 'credentials') {
        const { kind, ...connection } = record;
        current = connection; return { ...current };
      }
    }
    const stored = read(device);
    if (!stored.available || stored.raw === null) return null;
    record = decode(stored.raw);
    if (!record || record.kind !== 'credentials' || !record.remember) return null;
    const { kind, ...connection } = record;
    current = connection; return { ...current };
  }
  function save(value, { remember = false } = {}) {
    const next = credentials(value);
    if (!next || typeof remember !== 'boolean') throw new Error('Enter valid repository connection details.');
    loaded = true; current = { ...next, remember: false };
    // Remove the previous token first, including when changing repository or branch.
    const tabCleared = erase(tab, remember ? 'device' : 'cleared');
    const deviceCleared = erase(device);
    if (!tabCleared || !deviceCleared) {
      write(tab, marker('cleared'));
      return { mode: 'memory', warning: 'The previous saved connection could not be removed. This connection lasts for this page only; clear this site’s browser storage before reopening it.' };
    }
    const record = persistent => JSON.stringify({ version, project, kind: 'credentials', ...next, remember: persistent });
    if (remember && write(device, record(true))) {
      current.remember = true;
      return { mode: 'device', warning: '' };
    }
    if (write(tab, record(false))) {
      return { mode: 'tab', warning: remember ? 'This browser could not remember the connection on this device. It is kept in this tab instead.' : '' };
    }
    return { mode: 'memory', warning: 'This browser could not save the connection. It lasts for this page only.' };
  }
  function clear() {
    loaded = true; current = null;
    const tabCleared = erase(tab), deviceCleared = erase(device);
    if (!deviceCleared) write(tab, marker('cleared'));
    return { warning: tabCleared && deviceCleared ? '' : 'The saved connection could not be fully removed. Clear this site’s browser storage to forget it.' };
  }
  return Object.freeze({ load, save, clear });
}
