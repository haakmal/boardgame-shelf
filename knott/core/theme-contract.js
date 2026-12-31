/** Optional, data-only theme contracts. Never execute a theme in Workbench. */
import {parse, validateData} from './yaml.js';
import {isObject, validKey, FIELD_TYPES} from './validation.js?v=1.5.0-alpha.2';
import {parse as parseJS} from '../vendor/acorn.mjs';

const own = (o, k) => Object.hasOwn(o, k);
const copy = value => structuredClone(value);
const threadId = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value) && !['constructor','prototype','__proto__'].includes(value);
const legacyPath = value => typeof value === 'string' && value.split('.').every(p => /^[A-Za-z][A-Za-z0-9_]*$/.test(p) && !['constructor','prototype'].includes(p));
const fail = message => { throw new Error(`Theme contract: ${message}`); };
const object = (value, label) => { if (!isObject(value)) fail(`${label} must be a mapping.`); };
const text = (value, label) => { if (typeof value !== 'string' || !value.trim()) fail(`${label} must be text.`); };
const allowed = (value, keys, label) => { object(value,label); for(const key of Object.keys(value)) if(!keys.includes(key)) fail(`${label}: unknown property ${key}.`); };
const items = (value, label) => { if (!Array.isArray(value)) fail(`${label} must be a list.`); return value; };
const unique = (list, label) => { const seen=new Set(); for(const item of list){object(item,label);if(!validKey(item.key)||seen.has(item.key))fail(`${label}: invalid or duplicate key ${item.key}.`);seen.add(item.key);} };

export function assertThemeSetting(def, value, strings) {
  const label = def.label || def.key;
  if (def.type === 'boolean' && typeof value === 'boolean') return;
  if (def.type === 'number' && typeof value === 'number' && Number.isFinite(value) && (!def.integer || Number.isInteger(value)) && (def.min===undefined || value>=def.min) && (def.max===undefined || value<=def.max)) return;
  if (def.type === 'select' && def.options.includes(value)) return;
  if (def.type === 'chain' && (value===''||threadId(value))) return;
  if (def.type === 'text' && typeof value === 'string' && (!def.required || value.trim())) return;
  if (def.type === 'thread' && threadId(value)) return;
  if (def.type === 'string' && validKey(value) && (!strings || own(strings,value))) return;
  fail(`${label}: choose a valid ${def.type} value.`);
}

export function assertThemeContract(value) {
  validateData(value);
  allowed(value,['format','name','version','description','settings','roles','threads','layouts','regions','chrome','navigation'],'contract');
  if(own(value,'navigation')&&typeof value.navigation!=='boolean')fail('navigation must be true or false.');
  if(value.format!==1)fail('unsupported format; expected 1.');
  text(value.name,'name');
  for(const key of ['version','description'])if(own(value,key))text(value[key],key);
  const settings=items(own(value,'settings')?value.settings:[],'settings'), roles=items(own(value,'roles')?value.roles:[],'roles'), threads=items(own(value,'threads')?value.threads:[],'threads');
  unique(settings,'settings');unique(roles,'roles');
  const definitions=new Map(settings.map(s=>[s.key,s])), paths=new Set();
  function legacy(def){if(!own(def,'legacy'))return;if(!legacyPath(def.legacy)||paths.has(def.legacy))fail(`invalid or duplicate legacy path ${def.legacy}.`);for(const p of paths)if(p.startsWith(def.legacy+'.')||def.legacy.startsWith(p+'.'))fail(`overlapping legacy paths ${p} and ${def.legacy}.`);paths.add(def.legacy);}
  for(const def of settings){
    allowed(def,['key','label','description','type','default','options','min','max','integer','required','legacy','group','weaveType','weaveSourceSetting','chainActionSourceSetting'],'setting');text(def.label,def.key);
    if(own(def,'description'))text(def.description,`${def.key} description`);
    if(own(def,'group')&&!['appearance','content','connections','advanced'].includes(def.group))fail(`${def.key}: invalid setting group.`);
    if(own(def,'weaveType')&&(def.type!=='text'||!['filter-controls','randomiser','counter','filter','form'].includes(def.weaveType)))fail(`${def.key}: invalid Weave type.`);
    if(own(def,'weaveSourceSetting')&&(!def.weaveType||definitions.get(def.weaveSourceSetting)?.type!=='string'))fail(`${def.key}: Weave source must name a String setting.`);
    if(own(def,'chainActionSourceSetting')&&(def.type!=='chain'||definitions.get(def.chainActionSourceSetting)?.type!=='string'))fail(`${def.key}: Chain Action source must name a String setting.`);
    if(!['text','number','boolean','select','string','thread','chain'].includes(def.type))fail(`${def.key}: unsupported setting type.`);
    if(own(def,'options')&&(def.type!=='select'||!Array.isArray(def.options)||!def.options.length||def.options.some(v=>typeof v!=='string')||new Set(def.options).size!==def.options.length))fail(`${def.key}: invalid options.`);
    if(def.type==='select'&&!def.options)fail(`${def.key}: select needs options.`);
    for(const bound of ['min','max'])if(own(def,bound)&&(def.type!=='number'||typeof def[bound]!=='number'||!Number.isFinite(def[bound])))fail(`${def.key}: invalid ${bound}.`);
    if(def.min!==undefined&&def.max!==undefined&&def.min>def.max)fail(`${def.key}: minimum exceeds maximum.`);
    for(const flag of ['integer','required'])if(own(def,flag)&&(typeof def[flag]!=='boolean'||def.type!==(flag==='integer'?'number':'text')))fail(`${def.key}: invalid ${flag}.`);
    if(own(def,'default'))assertThemeSetting(def,def.default);
    legacy(def);
  }
  function source(def){if(own(def,'source')===own(def,'sourceSetting'))fail(`${def.label}: choose source or sourceSetting.`);if(own(def,'source')&&!validKey(def.source))fail(`${def.label}: invalid source String.`);if(own(def,'sourceSetting')&&definitions.get(def.sourceSetting)?.type!=='string')fail(`${def.label}: sourceSetting must name a String setting.`);}
  for(const def of roles){allowed(def,['key','label','description','source','sourceSetting','types','default','legacy','referenceSourceSetting'],'role');text(def.label,def.key);if(own(def,'description'))text(def.description,`${def.key} description`);source(def);if(!Array.isArray(def.types)||!def.types.length||def.types.some(t=>!FIELD_TYPES.includes(t))||new Set(def.types).size!==def.types.length)fail(`${def.key}: invalid compatible Field types.`);if(own(def,'default')&&!validKey(def.default))fail(`${def.key}: invalid default Field.`);if(own(def,'referenceSourceSetting')&&(!def.types.includes('reference')||definitions.get(def.referenceSourceSetting)?.type!=='string'))fail(`${def.key}: invalid reference source setting.`);legacy(def);}
  const ids=new Set();
  for(const def of threads){allowed(def,['id','nameSetting','label','source','sourceSetting'],'Thread');text(def.label,'Thread label');source(def);if(!threadId(def.id)||ids.has(def.id))fail(`invalid or duplicate Thread ${def.id}.`);ids.add(def.id);if(own(def,'nameSetting')&&definitions.get(def.nameSetting)?.type!=='thread')fail(`${def.id}: nameSetting must name a Thread setting.`);}
  if(own(value,'layouts')) {
    allowed(value.layouts,['collection','knot','page'],'layouts');
    for(const kind of ['collection','knot']) {
      const names=new Set();
      for(const def of items(value.layouts[kind]??[],`${kind} layouts`)) {
        allowed(def,['id','label','template'],`${kind} layout`);
        if(!validKey(def.id)||names.has(def.id))fail(`invalid or duplicate ${kind} layout ${def.id}.`);
        names.add(def.id);text(def.label,`${def.id} label`);
        if(typeof def.template!=='string'||!/^layouts\/[a-zA-Z0-9][a-zA-Z0-9_-]*\.html$/.test(def.template))fail(`${def.id}: layout must be an HTML file in layouts/.`);
      }
    }
  }
  if(own(value.layouts||{},'page')) {
    const names=new Set();
    for(const def of items(value.layouts.page,'Page layouts')) {
      allowed(def,['id','label','template','types'],'Page layout');
      if(!validKey(def.id)||names.has(def.id))fail(`invalid or duplicate Page layout ${def.id}.`);
      names.add(def.id);text(def.label,'Page layout label');
      if(typeof def.template!=='string'||!/^layouts\/[a-zA-Z0-9][a-zA-Z0-9_-]*\.html$/.test(def.template))fail('Page layout must be an HTML file in layouts/.');
      if(!Array.isArray(def.types)||!def.types.length||new Set(def.types).size!==def.types.length||def.types.some(t=>!['collection','content','composed','interaction'].includes(t)))fail('Page layout needs compatible Page types.');
    }
  }
  const regionIds=new Set();
  for(const def of items(value.regions??[],'regions')){
    allowed(def,['id','label','description'],'region');text(def.label,'Region label');
    if(!validKey(def.id)||regionIds.has(def.id))fail(`invalid or duplicate Region ${def.id}.`);
    if(own(def,'description'))text(def.description,`${def.id} description`);
    regionIds.add(def.id);
  }
  const chromeIds=new Set();
  for(const def of items(value.chrome??[],'chrome')){
    allowed(def,['id','label','kind','defaultLabel','description'],'chrome control');
    if(!validKey(def.id)||chromeIds.has(def.id))fail(`invalid or duplicate chrome control ${def.id}.`);
    text(def.label,`${def.id} label`);if(!['identity','link'].includes(def.kind))fail(`${def.id}: chrome kind must be identity or link.`);
    if(own(def,'defaultLabel'))text(def.defaultLabel,`${def.id} default label`);
    if(own(def,'description'))text(def.description,`${def.id} description`);
    chromeIds.add(def.id);
  }
  return value;
}

/** Named layouts are scoped to a theme; unrelated themes retain their default. */
export function themeLayout(contract,schema,theme,kind) {
  if(!['collection','knot'].includes(kind))fail('unknown layout kind.');
  const id=schema?.presentation?.layouts?.[theme]?.[kind];
  const fallback=kind==='collection'?'index.html':'knot.html';
  if(id===undefined)return fallback;
  const match=contract?.layouts?.[kind]?.find(item=>item.id===id);
  if(!match)fail(`${theme}: unknown ${kind} layout ${id}.`);
  return match.template;
}

export async function loadThemeContract(knott, id, {fresh=false}={}) {
  if(!validKey(id))fail('invalid theme folder.');
  const path=`fabric/themes/${id}/theme.yaml`;
  const raw=await knott.readFile(path,{optional:true,fresh});
  if(raw==null)return null;
  try{return assertThemeContract(parse(raw));}catch(error){throw new Error(`${path}: ${error.message}`);}
}

// Static hints from the existing exported settings object. Spreads, computed
// keys, expressions and aliases are intentionally unresolved, never evaluated.
export function legacyHints(source) {
  if(source==null)return ()=>({kind:'missing'});
  let root;
  try {
    const ast=parseJS(source,{ecmaVersion:'latest',sourceType:'module'});
    const body=ast.body.filter(n=>n.type!=='EmptyStatement');
    const declaration=body.length===1&&body[0].type==='ExportNamedDeclaration'?body[0].declaration:null;
    if(declaration?.type==='VariableDeclaration'&&declaration.kind==='const'&&declaration.declarations.length===1&&declaration.declarations[0].id?.name==='settings')root=declaration.declarations[0].init;
  }catch{}
  return path=>{
    let node=root;
    for(const part of path.split('.')){
      if(node?.type!=='ObjectExpression'||node.properties.some(p=>p.type!=='Property'||p.computed||p.kind!=='init'))return {kind:'unknown'};
      const matches=node.properties.filter(p=>(p.key.name??p.key.value)===part);
      if(!matches.length)return {kind:'missing'};
      if(matches.length!==1)return {kind:'unknown'};
      node=matches[0].value;
    }
    return node?.type==='Literal' && ['string','number','boolean'].includes(typeof node.value)?{kind:'value',value:node.value}:{kind:'unknown'};
  };
}
export function assertThemeSettingsShape(value) {
  if(value===undefined)return;
  object(value,'themeSettings');validateData(value);
  for(const [id,entry] of Object.entries(value)){
    if(!validKey(id))fail('invalid theme settings folder.');
    allowed(entry,['settings','roles','regions','chrome'],id);
    for(const group of ['settings','roles'])if(own(entry,group)){
      object(entry[group],`${id}.${group}`);
      for(const [key,v] of Object.entries(entry[group]))if(!validKey(key)||!['string','number','boolean'].includes(typeof v)||(group==='roles'&&!validKey(v)))fail(`invalid ${id}.${group}.${key}.`);
    }
    if(own(entry,'regions')){object(entry.regions,`${id}.regions`);for(const [key,ids] of Object.entries(entry.regions))if(!validKey(key)||!Array.isArray(ids)||ids.some(v=>!threadId(v))||new Set(ids).size!==ids.length)fail(`invalid ${id}.regions.${key}.`);}
    if(own(entry,'chrome')){object(entry.chrome,`${id}.chrome`);for(const [key,settings] of Object.entries(entry.chrome)){if(!validKey(key))fail(`invalid ${id}.chrome key.`);allowed(settings,['visible','label'],`${id}.chrome.${key}`);if(own(settings,'visible')&&typeof settings.visible!=='boolean')fail(`invalid ${id}.chrome.${key}.visible.`);if(own(settings,'label')&&(typeof settings.label!=='string'||!settings.label.trim()||settings.label.length>100))fail(`invalid ${id}.chrome.${key}.label.`);}}
  }
}

/** Merge only changed entries. Null removes an override, not a legacy value. */
export function mergeThemeSettings(existing={}, patch) {
  assertThemeSettingsShape(existing);object(patch,'themeSettings patch');validateData(patch);
  const result=copy(existing);
  for(const [id,entry] of Object.entries(patch)){
    if(!validKey(id))fail('invalid theme folder.');allowed(entry,['settings','roles','regions','chrome'],id);
    const next=copy(result[id]||{});
    for(const group of ['settings','roles','regions'])if(own(entry,group)){
      object(entry[group],group);const values={...next[group]};
      for(const [key,value] of Object.entries(entry[group])){if(!validKey(key))fail(`invalid ${group} key.`);if(value===null)delete values[key];else values[key]=value;}
      if(Object.keys(values).length)next[group]=values;else delete next[group];
    }
    if(own(entry,'chrome')){
      object(entry.chrome,'chrome');const values={...next.chrome};
      for(const [key,patch] of Object.entries(entry.chrome)){
        if(!validKey(key))fail('invalid chrome key.');
        if(patch===null){delete values[key];continue;}
        object(patch,`chrome.${key}`);const current={...values[key]};
        for(const [property,value] of Object.entries(patch)){
          if(!['visible','label'].includes(property))fail(`unknown chrome property ${property}.`);
          if(value===null)delete current[property];else current[property]=value;
        }
        if(Object.keys(current).length)values[key]=current;else delete values[key];
      }
      if(Object.keys(values).length)next.chrome=values;else delete next.chrome;
    }
    if(Object.keys(next).length)result[id]=next;else delete result[id];
  }
  assertThemeSettingsShape(result);return result;
}

export function resolveThemeContext(contract, overrides={}, hint=()=>({kind:'missing'})) {
  const settings={}, roles={}, unknown=[];
  for(const [group,defs,target] of [['settings',contract.settings||[],settings],['roles',contract.roles||[],roles]]){
    for(const def of defs){
      if(own(overrides[group]||{},def.key)){target[def.key]=overrides[group][def.key];continue;}
      const legacy=def.legacy?hint(def.legacy):{kind:'missing'};
      if(legacy.kind==='unknown'){unknown.push(`${group}.${def.key}`);continue;}
      if(legacy.kind==='value')target[def.key]=legacy.value;
      else if(own(def,'default'))target[def.key]=def.default;
    }
  }
  return {settings,roles,unknown};
}
export const roleSource = (def, context) => def.source ?? context.settings[def.sourceSetting];
export const compatibleRoleFields = (def, context, schema) => (schema?.fields||[]).filter(field=>def.types.includes(field.type)&&(!def.referenceSourceSetting||field.type!=='reference'||field.string===context.settings[def.referenceSourceSetting]));

export async function loadThemeContext(knott, manifest, id=manifest.fabric?.theme||'index', {fresh=false, overrides}={}) {
  const contract=await loadThemeContract(knott,id,{fresh});if(!contract)return null;
  const legacy=[...(contract.settings||[]),...(contract.roles||[])].some(d=>d.legacy)?await knott.readFile(`fabric/themes/${id}/settings.js`,{optional:true,fresh}):null;
  const saved=overrides??manifest.fabric?.themeSettings?.[id]??{};
  const hint=legacyHints(legacy);
  return {contract,saved,hint,...resolveThemeContext(contract,saved,hint)};
}

/** Validate explicit overrides only; legacy themes and unmapped optional roles stay valid. */
export async function validateThemeOverrides(knott, manifest, id, {fresh=false}={}) {
  const saved=manifest.fabric?.themeSettings?.[id];if(!saved)return;
  const context=await loadThemeContext(knott,manifest,id,{fresh});
  assertThemeSettingsShape({[id]:{chrome:saved.chrome||{}}});
  if(!context){if(Object.keys(saved).some(key=>key!=='chrome'))fail(`${id}: theme settings need a theme.yaml contract.`);return;}
  if(Array.isArray(context.contract.chrome)){const declared=new Set(context.contract.chrome.map(item=>item.id));for(const key of Object.keys(saved.chrome||{}))if(!declared.has(key))fail(`${id}: unknown chrome control ${key}.`);}
  for(const [key,value] of Object.entries(saved.settings||{})){
    const def=context.contract.settings?.find(item=>item.key===key);if(!def)fail(`${id}: unknown setting ${key}.`);assertThemeSetting(def,value,manifest.strings);
  }
  if(Object.keys(saved.regions||{}).length){
    const raw=await knott.readFile(manifest.weaves||'fabric/weaves/saved.yaml',{optional:true,fresh});
    const weaves=raw==null?[]:parse(raw);
    if(!Array.isArray(weaves))fail('Saved Weaves must be a list.');
    for(const [key,ids] of Object.entries(saved.regions)){
      if(!context.contract.regions?.some(r=>r.id===key))fail(`${id}: unknown Region ${key}.`);
      for(const weave of ids)if(!weaves.some(w=>w?.id===weave))fail(`${key}: missing Weave ${weave}.`);
    }
  }
  const schemas=new Map();
  for(const [key,value] of Object.entries(saved.roles||{})){
    const def=context.contract.roles?.find(item=>item.key===key);if(!def)fail(`${id}: unknown role ${key}.`);
    const source=roleSource(def,context);if(!source||!own(manifest.strings,source))fail(`${def.label}: choose an existing source String.`);
    if(!schemas.has(source))schemas.set(source,await knott.schema(source));
    const field=compatibleRoleFields(def,context,schemas.get(source)).find(item=>item.name===value);
    if(!field)fail(`${def.label}: ${value} is not a compatible Field in ${source}.`);
  }
}

/** Discover declarations, not actual mounts. Same names on other Strings are flagged, never silently joined. */
export function discoverThreads(manifest, weaves, context) {
  const found=new Map();
  const add=(name,source,label,origin)=>{
    if(!threadId(name)||!own(manifest.strings,source))return;
    const key=JSON.stringify([name,source]);if(!found.has(key))found.set(key,{name,source,label,origins:[]});found.get(key).origins.push(origin);
  };
  for(const def of manifest.fabric?.threads||[])add(def.id,def.source,def.name,{kind:'saved',label:def.name});
  for(const def of context?.contract.threads||[]){
    const name=def.nameSetting?context.settings[def.nameSetting]:def.id;
    add(name,roleSource(def,context),def.label,{kind:'theme',label:context.contract.name});
  }
  for(const weave of weaves||[]){
    const name=weave.type==='filter-controls'?weave.thread:['filter','randomiser','counter','aggregate','reference-matcher'].includes(weave.type)?weave.fromThread:null;
    add(name,weave.source,name,{kind:'weave',id:weave.id,label:weave.name||weave.id});
  }
  return [...found.values()].map(item=>({...item,conflict:[...found.values()].some(other=>other.name===item.name&&other.source!==item.source)})).sort((a,b)=>a.name.localeCompare(b.name)||a.source.localeCompare(b.source));
}

/** For themes opting into legacy mappings: only explicit project overrides win. */
export function applyThemeOverrides(contract, legacy, saved={}) {
  assertThemeContract(contract);
  assertThemeSettingsShape({theme:saved});
  const result={...legacy};
  for(const [group,defs] of [['settings',contract.settings||[]],['roles',contract.roles||[]]])for(const [key,value] of Object.entries(saved[group]||{})){
    const def=defs.find(d=>d.key===key);if(!def?.legacy)fail(`unknown legacy mapping ${group}.${key}.`);
    if(group==='settings')assertThemeSetting(def,value);else if(!validKey(value))fail(`invalid role ${key}.`);
    const parts=def.legacy.split('.');let target=result;
    for(const p of parts.slice(0,-1)){if(!own(target,p))target[p]={};if(!isObject(target[p]))fail(`legacy mapping ${def.legacy} is not an object.`);target[p]={...target[p]};target=target[p];}
    target[parts.at(-1)]=value;
  }
  return result;
}
