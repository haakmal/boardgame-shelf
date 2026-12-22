import {sameData} from '../core/layout.js';
export const recordKey=id=>JSON.stringify(['record',id]);
export const draftKey=draft=>JSON.stringify(['draft',draft.scope,draft.id]);
// Range selection follows the visible, sorted row order, not the source file order.
export function changeSelection(previous,visible,key,anchor,range=false){
  const next=new Set(previous);if(!visible.includes(key))return next;
  const a=visible.indexOf(anchor),b=visible.indexOf(key);
  if(range&&a>=0){for(const item of visible.slice(Math.min(a,b),Math.max(a,b)+1))next.add(item);}
  else if(next.has(key))next.delete(key);else next.add(key);
  return next;
}
// The core stageFile call still validates schema and incoming references atomically.
export function planKnotDeletion(records,selected,drafts){
  if(!Array.isArray(records)||!selected.length)throw new Error('No knots selected for deletion.');
  const ids=new Set();
  for(const record of selected){
    if(ids.has(record.id)||!sameData(record,records.find(item=>item.id===record.id)))throw new Error('A selected knot changed or is missing. Review the selection again.');
    if(drafts.some(d=>d.originalId===record.id))throw new Error('A selected knot has an unfinished draft revision. Discard that draft explicitly before deleting the knot.');
    ids.add(record.id);
  }
  return records.filter(record=>!ids.has(record.id));
}
