// Site navigation is an ordered list of stable destinations, not data storage.
import {stringPath,normalizeBasePath} from './routes.js';
import {isObject} from './validation.js?v=1.5.0-alpha.2';

export function externalNavigationURL(value){
  if(typeof value!=='string'||!/^(https?):\/\//i.test(value)||/[\\\s\x00-\x1f\x7f]/.test(value))throw new Error('Enter an absolute HTTP or HTTPS URL.');
  let url;try{url=new URL(value);}catch{throw new Error('Enter a valid external URL.');}
  if(!url.hostname||url.username||url.password)throw new Error('External links cannot contain credentials.');
  return url.href;
}
export function siteNavigation(config,pages=config.fabric?.pages??[]){
  const items=config.fabric?.navigation;
  if(items===undefined)return null; // Preserve the theme's default menu.
  if(!Array.isArray(items))throw new Error('Fabric navigation must be a list.');
  for(const item of items){
    if(!isObject(item)||typeof item.label!=='string'||!item.label.trim()||!isObject(item.target)||Object.keys(item).some(k=>!['label','target'].includes(k)))throw new Error('Each navigation link needs a label and destination.');
    const t=item.target;
    const keys={home:['kind'],page:['kind','id'],string:['kind','id'],external:['kind','url']};
    if(typeof t.kind!=='string'||!Object.hasOwn(keys,t.kind)||Object.keys(t).some(k=>!keys[t.kind].includes(k)))throw new Error('Choose a valid navigation destination.');
    if(t.kind==='page'&&(typeof t.id!=='string'||!pages.some(p=>p.id===t.id)))throw new Error(`Navigation link ${item.label} refers to a missing Page. Remove or change the link first.`);
    if(t.kind==='string'&&(typeof t.id!=='string'||!Object.hasOwn(config.strings,t.id)||stringPath(config,t.id)===null))throw new Error(`Navigation link ${item.label} needs a published String. Remove or change the link first.`);
    if(t.kind==='external')externalNavigationURL(t.url);
  }
  return items;
}
export function resolveNavigation(config,{basePath='/',relative=''}={}){
  const items=siteNavigation(config);if(items===null)return null;
  const base=normalizeBasePath(basePath);
  return items.map(({label,target:t})=>{
    if(t.kind==='external')return {label:label.trim(),href:externalNavigationURL(t.url),current:false};
    const route=t.kind==='home'?'':t.kind==='page'?config.fabric.pages.find(p=>p.id===t.id).path+'/':stringPath(config,t.id)+'/';
    return {label:label.trim(),href:base+route,current:route===relative};
  });
}
