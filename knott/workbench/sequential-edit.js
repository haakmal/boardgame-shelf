import {sameData} from '../core/layout.js';
// Visible order first, then hidden selections in their existing selection order.
export function queueItems(items,visible,drafts){
  const byKey=new Map(items.map(item=>[item.key,item])),seen=new Set();
  const ordered=[...visible.filter(key=>byKey.has(key)),...byKey.keys()].filter(key=>{if(seen.has(key))return false;seen.add(key);return true;}).map(key=>byKey.get(key));
  const logical=new Set();
  for(const item of ordered){
    const originalId=item.kind==='record'?item.record.id:item.draft.originalId;
    const key=originalId?`record:${originalId}`:item.key;
    if(logical.has(key))throw new Error('Select only one revision of each knot.');logical.add(key);
    if(item.kind==='record'&&drafts.some(d=>d.originalId===originalId))throw new Error(`Knot ${originalId} has an unfinished revision. Select its draft instead.`);
  }
  return structuredClone(ordered);
}
export function focusedChanges(before,after,fields){
  const changes=Object.create(null);
  for(const name of fields)if(!sameData(before[name],after[name]))changes[name]=after[name]===undefined?{mode:'clear'}:{mode:'set',value:structuredClone(after[name])};
  return changes;
}
export function queueProgress(results,total){
  const values=[...results.values()];return {handled:Math.min(total,results.size),drafts:values.filter(v=>v==='draft').length,ready:values.filter(v=>v==='ready').length,skipped:values.filter(v=>v==='skipped').length};
}
