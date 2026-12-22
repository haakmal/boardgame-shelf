import {planDraftRecovery,recoveryFingerprint} from './draft-recovery.js?v=04.16.1';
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
  function saveMany(entries) {
    let drafts=read(); const saved=[], ids=new Set();
    for(const {entry,expected=null} of entries){
      if(ids.has(entry.id))throw new Error('Duplicate draft selection.');ids.add(entry.id);
      const current=drafts.find(d=>d.id===entry.id);
      if((current?.revision??null)!==expected)throw new Error('This draft changed in another tab. Reopen the saved draft before editing.');
      if(entry.originalId&&drafts.some(d=>d.id!==entry.id&&d.string===entry.string&&d.originalId===entry.originalId))throw new Error('A draft for this knot already exists. Resume that draft instead.');
      const next={...structuredClone(entry),revision:crypto.randomUUID(),modified:new Date().toISOString()};
      drafts=[...drafts.filter(d=>d.id!==entry.id),next];saved.push(next);
    }
    if(saved.length)storage().setItem(key,JSON.stringify({version:1,drafts}));return saved;
  }
  function save(entry,expected=null){return saveMany([{entry,expected}])[0];}
  function removeMany(entries) {
    const drafts=read(), ids=new Set();
    for(const {id,revision} of entries){
      if(ids.has(id))throw new Error('Duplicate draft selection.');
      ids.add(id);
      const current=drafts.find(d=>d.id===id);
      if(!current||current.revision!==revision)throw new Error('A selected draft changed in another tab. Review the selection again before discarding.');
    }
    if(ids.size)storage().setItem(key,JSON.stringify({version:1,drafts:drafts.filter(d=>!ids.has(d.id))}));
    return ids.size;
  }
  function remove(id,revision){return removeMany([{id,revision}]);}
  function previewRecovery(backup,strings){return planDraftRecovery(backup,scope,read(),strings);}
  function restore(backup,strings,expected){
    const drafts=read(), plan=planDraftRecovery(backup,scope,drafts,strings);
    if(recoveryFingerprint(plan)!==expected)throw new Error('Drafts changed since review. Review the backup again.');
    if(!plan.add.length)return 0;
    const restored=plan.add.map(d=>({...structuredClone(d),revision:crypto.randomUUID()}));
    storage().setItem(key,JSON.stringify({version:1,drafts:[...drafts,...restored]}));
    return restored.length;
  }
  return {key,read,save,saveMany,remove,removeMany,previewRecovery,restore};
}
