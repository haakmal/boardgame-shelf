// Portable unfinished editorial drafts, never approved file changes.
export const backupFormat = 'knott-unfinished-drafts';
export const backupLimit = 10 * 1024 * 1024;
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = x => typeof x === 'string' && x.length > 0;
const nullableText = x => x === null || text(x);
function validateScope(scope) {
  let parts;
  try { parts = JSON.parse(scope); } catch { throw new Error('Invalid draft backup scope.'); }
  if (!Array.isArray(parts) || parts.length !== 4 || !parts.every(x=>typeof x==='string') || !parts[0]) throw new Error('Invalid draft backup scope.');
}
function validateEntry(d) {
  if (!object(d) || !text(d.id) || !text(d.string) || !text(d.revision) || !nullableText(d.originalId) || !object(d.data) || !['form','source'].includes(d.tab) || !(d.source===null || typeof d.source==='string') || (d.tab==='source' && typeof d.source!=='string') || !text(d.modified) || !Number.isFinite(Date.parse(d.modified)) || (d.originalId===null ? d.base!==null : !object(d.base)||d.base.id!==d.originalId)) throw new Error('Invalid unfinished draft in backup.');
  // Preserve only the fields the editor understands, never imported approval state.
  return {id:d.id,string:d.string,originalId:d.originalId,base:d.base,data:d.data,tab:d.tab,source:d.source,revision:d.revision,modified:d.modified};
}
function entries(drafts) {
  if (!Array.isArray(drafts)) throw new Error('Invalid draft backup entries.');
  const ids=new Set(), originals=new Set();
  return drafts.map(value=>{
    const d=validateEntry(value), key=JSON.stringify([d.string,d.originalId]);
    if(ids.has(d.id)||(d.originalId!==null&&originals.has(key)))throw new Error('Duplicate drafts in backup.');
    ids.add(d.id);if(d.originalId!==null)originals.add(key);return d;
  });
}
export function encodeDraftBackup(scope,drafts) {
  validateScope(scope);
  const source=JSON.stringify({format:backupFormat,version:1,scope,exported:new Date().toISOString(),drafts:entries(drafts)},null,2);
  if(new TextEncoder().encode(source).length>backupLimit)throw new Error('Backup exceeds the 10 MiB recovery limit. Browser drafts are unchanged.');
  return source;
}
export function decodeDraftBackup(source) {
  if(typeof source!=='string'||new TextEncoder().encode(source).length>backupLimit)throw new Error('Choose a draft backup no larger than 10 MiB.');
  let value;try{value=JSON.parse(source);}catch{throw new Error('Invalid JSON draft backup.');}
  if(!object(value)||value.format!==backupFormat||value.version!==1)throw new Error('Choose a Knott unfinished-draft JSON backup (version 1), not an approved-file TAR export.');
  validateScope(value.scope);
  return {scope:value.scope,drafts:entries(value.drafts)};
}
export function planDraftRecovery(backup,scope,current,strings) {
  if(backup.scope!==scope)throw new Error('This backup belongs to a different project URL, repository or branch. Connect to the original destination first.');
  const result={add:[],skipped:[],conflicts:[],missing:[]};
  for(const d of entries(backup.drafts)){
    const existing=current.find(c=>c.id===d.id||(d.originalId!==null&&c.string===d.string&&c.originalId===d.originalId));
    if(existing){
      const content=({revision,modified,...rest})=>JSON.stringify(rest);
      if(existing.id===d.id&&content(validateEntry(existing))===content(d))result.skipped.push(d);
      else result.conflicts.push(d);
    }else if(!strings.has(d.string))result.missing.push(d);
    else result.add.push(d);
  }
  return result;
}
export function recoveryFingerprint(plan){return JSON.stringify(plan);}
