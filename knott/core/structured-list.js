// A repeatable, shallow group of typed Fields. No template evaluation or traversal.
export const STRUCTURED_TYPES=Object.freeze(['text','textarea','number','boolean','date','select','reference','url','image']);
export const itemId=value=>typeof value==='string'&&/^[a-z][a-z0-9_-]*$/.test(value)&&!['constructor','prototype','__proto__'].includes(value);
const own=(o,k)=>o!=null&&Object.hasOwn(o,k)?o[k]:undefined;
const filled=v=>v!==undefined&&v!==null&&v!==''&&(!Array.isArray(v)||v.length>0);
export function referenceSpecs(schema){
  return (schema?.fields||[]).flatMap(field=>field.type==='reference'?[{field,key:field.name,values:record=>[own(record,field.name)]}]:field.type==='structured-list'?(field.fields||[]).filter(f=>f.type==='reference').map(child=>({field:child,key:`${field.name}.${child.name}`,values:record=>Array.isArray(own(record,field.name))?record[field.name].map(row=>own(row,child.name)):[]})):[]);
}
export function assertItemFormat(field){
  if(field.itemFormat===undefined)return;
  if(typeof field.itemFormat!=='string'||!field.itemFormat.trim())throw new Error(`${field.name}: item format must be text.`);
  const keys=new Set((field.fields||[]).map(f=>f.name));
  const remainder=field.itemFormat.replace(/\{([a-z][a-z0-9_-]*)\}/g,(_,key)=>{if(!keys.has(key))throw new Error(`${field.name}: unknown format Field ${key}.`);return '';});
  if(/[{}]/.test(remainder))throw new Error(`${field.name}: use {field} placeholders, not expressions.`);
}
function textValue(field,value,refs,key){
  if(!filled(value))return '';
  if(field?.type==='reference'){const label=own(own(refs,key),value);return typeof label==='object'&&label!==null?String(label.label??value):String(label??value);}
  if(typeof value==='boolean')return value?'Yes':'No';
  if(Array.isArray(value))return value.map(v=>String(v)).join(', ');
  return typeof value==='object'?'':String(value);
}
export function formatStructuredItem(field,item,refs={}){
  const parts=Object.fromEntries((field.fields||[]).map(child=>[child.name,textValue(child,own(item,child.name),refs,`${field.name}.${child.name}`)]));
  return (field.itemFormat?field.itemFormat.replace(/\{([a-z][a-z0-9_-]*)\}/g,(_,key)=>own(parts,key)??''):Object.values(parts).filter(Boolean).join(' ')).replace(/\s+/g,' ').trim();
}
export function structuredText(field,value,refs={}){return Array.isArray(value)?value.map(row=>formatStructuredItem(field,row,refs)).join('; '):'';}
// Grammar: field | list.id=item | list.id=item.child. No query operators or arbitrary path evaluation.
export function resolveInternalReference(token,schema,record,refs={}){
  const match=/^([a-z][a-z0-9_-]*)(?:\.id=([a-z][a-z0-9_-]*)(?:\.([a-z][a-z0-9_-]*))?)?$/.exec(token);
  if(!match)return null;
  const [,key,id,child]=match,field=schema?.fields?.find(f=>f.name===key);
  if(!field||['relation','markdown'].includes(field.type))return null;
  const value=own(record,key);
  if(id){
    if(field.type!=='structured-list'||!itemId(id)||!Array.isArray(value))return null;
    const row=value.find(item=>item?.id===id);if(!row)return null;
    const target=`${key}.id=${id}`;
    if(child){const def=field.fields.find(f=>f.name===child);if(!def)return null;return {text:textValue(def,own(row,child),refs,`${key}.${child}`),target};}
    return {text:formatStructuredItem(field,row,refs),target};
  }
  return {text:field.type==='structured-list'?structuredText(field,value,refs):textValue(field,value,refs,key),target:key};
}
export function internalReferenceChoices(schema,record,refs={}){
  return (schema?.fields||[]).flatMap(field=>{
    if(['markdown','relation'].includes(field.type))return [];
    const source=field.label||field.name;
    const choices=[{value:field.name,label:source,source:'Current Knot',part:'Field',kind:'field'}];
    if(field.type==='structured-list'&&Array.isArray(record[field.name]))for(const row of record[field.name]){
      const key=`${field.name}.id=${row.id}`,label=formatStructuredItem(field,row,refs)||row.id;
      choices.push({value:key,label,source,part:'Whole item',kind:'item',itemId:row.id},...field.fields.map(child=>({value:`${key}.${child.name}`,label,source,part:child.label||child.name,kind:'subfield',itemId:row.id})));
    }
    return choices;
  });
}
