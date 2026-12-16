// Unfinished editorial work is deliberately separate from core file snapshots.
// Nothing in this module stages a file or publishes data.
export function draftScope(project, repository = {}) {
  return JSON.stringify([project, repository.owner?.toLowerCase() || '', repository.repo?.toLowerCase() || '', repository.branch || '']);
}
export function createKnotDraftStore(storage, scope) {
  const key = `knott:knot-drafts:v1:${scope}`;
  function read() {
    const raw = storage().getItem(key);
    if (raw === null) return [];
    const value = JSON.parse(raw);
    if (value.version !== 1 || !Array.isArray(value.drafts) || value.drafts.some(d => !d || typeof d.id !== 'string' || typeof d.string !== 'string' || typeof d.revision !== 'string' || !d.data || typeof d.data !== 'object' || Array.isArray(d.data))) throw new Error('Unfinished drafts could not be read. Browser storage is unchanged.');
    return value.drafts;
  }
  function save(entry, expected = null) {
    const drafts = read(), current = drafts.find(d => d.id === entry.id);
    if ((current?.revision ?? null) !== expected) throw new Error('This draft changed in another tab. Reopen the saved draft before editing.');
    if (entry.originalId && drafts.some(d => d.id !== entry.id && d.string === entry.string && d.originalId === entry.originalId)) throw new Error('A draft for this knot already exists. Resume that draft instead.');
    const next = {...structuredClone(entry), revision:crypto.randomUUID(), modified:new Date().toISOString()};
    storage().setItem(key, JSON.stringify({version:1,drafts:[...drafts.filter(d=>d.id!==entry.id), next]}));
    return next;
  }
  function remove(id, revision) {
    const drafts=read(), current=drafts.find(d=>d.id===id);
    if (!current || current.revision!==revision) throw new Error('This draft changed in another tab. Reopen it before discarding.');
    storage().setItem(key, JSON.stringify({version:1,drafts:drafts.filter(d=>d.id!==id)}));
  }
  return {key,read,save,remove};
}
