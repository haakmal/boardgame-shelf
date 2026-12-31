import {sameData} from '../core/layout.js';
import {assertSchema} from '../core/validation.js?v=1.5.0-alpha.2';
import {referenceSpecs} from '../core/structured-list.js';
import {draftData} from './bulk-edit.js?v=04.18.2';

export const fieldKey=name=>JSON.stringify(['field',name]);
export function fieldProperties(fields){
  const result=[{key:'description',label:'Help text',type:'text'}];
  if(fields.every(f=>f.type!=='relation'))result.unshift({key:'required',label:'Required',type:'boolean'});
  if(fields.every(f=>f.type==='number'))result.push({key:'integer',label:'Whole numbers only',type:'boolean'});
  if(fields.every(f=>f.type==='boolean'))result.push({key:'default',label:'Default value',type:'boolean'});
  if(fields.every(f=>f.type==='list'))result.push({key:'order',label:'Item order',type:'order'});
  return result;
}
export function checkFields(schema,selected){
  if(!selected.length||new Set(selected.map(f=>f.name)).size!==selected.length||selected.some(f=>!sameData(f,schema.fields.find(x=>x.name===f.name))))throw new Error('Selected fields changed or are missing. Review the selection again.');
}
export function planFieldChange(schema,selected,changes,mode='edit'){
  checkFields(schema,selected);
  const next=structuredClone(schema), names=new Set(selected.map(f=>f.name));
  if(mode==='edit'){
    const properties=fieldProperties(selected);
    for(const [key,value] of Object.entries(changes)){
      const prop=properties.find(p=>p.key===key);
      if(!prop||(prop.type==='boolean'&&typeof value!=='boolean')||(prop.type==='text'&&typeof value!=='string')||(prop.type==='order'&&!['manual','alphabetical'].includes(value)))throw new Error(`Unsupported bulk field property: ${key}.`);
      for(const field of next.fields.filter(f=>names.has(f.name))){if(key==='description'&&!value.trim()||key==='order'&&value==='manual')delete field[key];else field[key]=value;}
    }
  }else if(mode==='delete'){
    next.fields=next.fields.filter(f=>!names.has(f.name));
    if(next.presentation){for(const key of ['secondary','columns','detail'])if(Array.isArray(next.presentation[key]))next.presentation[key]=next.presentation[key].filter(v=>!names.has(v));if(names.has(next.presentation.primary))next.presentation.primary=next.fields.find(f=>f.type!=='relation')?.name||'id';}
  }else if(['first','last'].includes(mode)){
    const chosen=next.fields.filter(f=>names.has(f.name)), rest=next.fields.filter(f=>!names.has(f.name));next.fields=mode==='first'?[...chosen,...rest]:[...rest,...chosen];
  }else throw new Error('Unsupported field action.');
  return assertSchema(next);
}
const tokenMatches=(value,names)=>typeof value==='string'&&[...names].some(name=>value===name||value.startsWith(name+'.'));
function containsToken(value,names){
  if(tokenMatches(value,names))return true;
  return value&&typeof value==='object'&&Object.entries(value).some(([key,child])=>tokenMatches(key,names)||containsToken(child,names));
}
function markdownUses(record,schema,names){
  return schema.fields.some(field=>!names.has(field.name)&&field.type==='markdown'&&field.internalReferences&&typeof record[field.name]==='string'&&[...record[field.name].matchAll(/\[\[([^\]]+)\]\]/g)].some(m=>tokenMatches(m[1],names)));
}
// Stored values are retained. Only explicit structural dependencies are blockers.
// Saved Weaves and Fabric configuration are conservatively scanned, including
// cross-String bindings. Arbitrary template or page-local JS cannot be proven safe.
export function reviewFieldRemoval({source,schema,selected,schemas,records,drafts,weaves,fabric}){
  checkFields(schema,selected);const names=new Set(selected.map(f=>f.name)), blockers=[];
  const add=text=>{if(!blockers.includes(text))blockers.push(text);};
  for(const [owner,structure] of Object.entries(schemas)){
    const remaining=structure.fields.filter(f=>owner!==source||!names.has(f.name));
    for(const f of remaining){
      if(owner===source&&(tokenMatches(f.lessThanOrEqualTo,names)||containsToken(f.visibleWhen,names)))add(`Field ${owner}/${f.name} uses a selected field in visibility or comparison.`);
      if(f.type==='relation'&&f.string===source&&([f.reference,...(f.additionalReferences||[])].some(path=>tokenMatches(path?.split('.')[0],names))||tokenMatches(f.display,names)||containsToken(f.filters,names)))add(`Relation ${owner}/${f.name} uses a selected field.`);
    }
    for(const spec of referenceSpecs({fields:remaining}))if(spec.field.string===source&&(tokenMatches(spec.field.display,names)||containsToken(spec.field.filters,names)))add(`Reference ${owner}/${spec.key} uses a selected field.`);
  }
  for(const weave of weaves)if((!weave.source||weave.source===source)&&containsToken(weave,names))add(`Saved Weave ${weave.name||weave.id||'Unnamed'} may use a selected field.`);
  if(containsToken(fabric,names))add('Fabric configuration may use a selected field. Review theme bindings first.');
  for(const record of records)if(markdownUses(record,schema,names))add(`Knot ${record.id} uses an internal Markdown field reference.`);
  for(const draft of drafts){
    try{const data=draftData(draft);if([...names].some(n=>Object.hasOwn(data,n)||Object.hasOwn(draft.base||{},n))||markdownUses(data,schema,names))add(`Unfinished draft ${draft.id} uses a selected field.`);}
    catch{add(`Unfinished draft ${draft.id} cannot be checked. Repair or discard it first.`);}
  }
  return {blockers,affectedRecords:records.filter(r=>[...names].some(n=>Object.hasOwn(r,n))).length,storedValues:records.reduce((n,r)=>n+[...names].filter(k=>Object.hasOwn(r,k)).length,0)};
}
