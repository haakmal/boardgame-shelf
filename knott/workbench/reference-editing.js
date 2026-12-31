import {renderMarkdown} from '../core/content.js?v=1.5.0-alpha.2';
import {itemId} from '../core/structured-list.js';

const syntax=/\[\[([a-z][a-z0-9_-]*(?:\.id=[a-z][a-z0-9_-]*(?:\.[a-z][a-z0-9_-]*)?)?)\]\]/g;
// Locate references the actual Markdown renderer recognises, without rewriting
// code, escapes or literal image/link URLs. Tag each candidate in a temporary
// copy so identical tokens in literal and rendered contexts remain distinct.
export function referenceOccurrences(value){
  const source=String(value??''), candidates=[], active=new Set();
  const tagged=source.replace(syntax,(raw,token,start)=>{
    const marker=`knott-ref-candidate-${candidates.length}`;
    candidates.push({token,start,end:start+raw.length,marker});
    return `[[${marker}]]`;
  });
  if(!candidates.length)return [];
  renderMarkdown(tagged,{resolveReference:token=>{active.add(token);return {text:'',target:token};}});
  return candidates.filter(candidate=>active.has(candidate.marker)).map(({marker,...span})=>span);
}
export function referenceAt(value,start,end=start){
  if(!Number.isInteger(start)||!Number.isInteger(end))return null;
  const candidate=Array.from(String(value??'').matchAll(syntax)).some(m=>start>=m.index&&end<=m.index+m[0].length);
  return candidate?referenceOccurrences(value).find(span=>start>=span.start&&end<=span.end)||null:null;
}
export function renameItemReferences(value,field,oldId,newId){
  if(typeof value!=='string')return value;
  const from=`${field}.id=${oldId}`,to=`${field}.id=${newId}`;
  const spans=referenceOccurrences(value).filter(({token})=>token===from||token.startsWith(from+'.'));
  let result=value;
  for(const {token,start,end} of spans.reverse())result=result.slice(0,start)+`[[${to}${token.slice(from.length)}]]`+result.slice(end);
  return result;
}
// Reference IDs are scoped to a single structured list, not the linked Knot.
export function suggestedItemId(value,rows=[]){
  let base=String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,48).replace(/-+$/,'');
  if(!base)base='item';
  if(!itemId(base))base=`item-${base}`;
  const ids=new Set(rows.map(row=>row?.id));let id=base,n=2;
  while(ids.has(id))id=`${base}-${n++}`;
  return id;
}
export function groupReferenceChoices(choices){
  const groups=[], byBase=new Map();
  for(const choice of choices){
    if(choice.kind==='subfield')continue;
    const group={...choice,parts:[choice]};groups.push(group);
    if(choice.kind==='item')byBase.set(choice.value,group);
  }
  for(const choice of choices){
    if(choice.kind!=='subfield')continue;
    const base=choice.value.slice(0,choice.value.lastIndexOf('.'));
    byBase.get(base)?.parts.push(choice);
  }
  return groups;
}
