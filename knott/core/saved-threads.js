// Reusable collection definitions; visitor state is never stored here.
import {isObject,validKey} from './validation.js?v=1.5.0-alpha.2';
import {validateConditions} from './conditions.js?v=04.14.1';
import {createThreadRegistry, filterThreadRecords} from './threads.js?v=1.1.0';
import {normalizeBasePath} from './routes.js';
export function savedThreads(config){
  const list=config.fabric?.threads??[];
  if(!Array.isArray(list))throw Error('Saved Threads must be a list.');
  const ids=new Set();
  for(const t of list){
    if(!isObject(t)||!validKey(t.id)||ids.has(t.id)||typeof t.name!=='string'||!t.name.trim()||typeof t.source!=='string'||!Object.hasOwn(config.strings,t.source)||Object.keys(t).some(k=>!['id','name','source','filters'].includes(k)))throw Error('Each saved Thread needs a unique ID, name and existing String.');
    if(!Array.isArray(t.filters)||t.filters.some(r=>!isObject(r)||Object.keys(r).some(k=>!['field','operator','value'].includes(k))))throw Error(`Thread ${t.name}: use fixed conditions only.`);
    validateConditions(t.filters);ids.add(t.id);
  }
  return list;
}
export async function assertThreadSchemas(config,getSchema){
  for(const t of savedThreads(config))validateConditions(t.filters,await getSchema(t.source));
}
export function pageThread(config,page){
  if(page.thread===undefined)return null;
  const t=savedThreads(config).find(t=>t.id===page.thread);
  if(!t)throw Error(`Page ${page.title} refers to a missing Thread. Change or remove the connection first.`);
  if(page.type==='content'||(page.type==='collection'&&page.source.string!==t.source))throw Error(`Page ${page.title}: choose a compatible Thread.`);
  return t;
}
export const connectableWeave=w=>['filter','counter','randomiser','aggregate','reference-matcher','filter-controls'].includes(w?.type);
export function threadForPath(config,pathname,basePath='/'){
  const route=String(pathname??'').replace(/index\.html$/,'').replace(/\/?$/,'/');
  const page=(config.fabric?.pages??[]).find(p=>route===`${normalizeBasePath(basePath)}${p.path}/`);
  return page?pageThread(config,page):null;
}
export const createPageThreadRegistry=({knott,definition})=>createThreadRegistry({knott,definitions:definition?[definition]:[]});
export const filterSavedThread=(definition,records,schema)=>definition?filterThreadRecords(records,definition.filters,schema):records;
