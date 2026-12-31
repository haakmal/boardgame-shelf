import {savedThreads,pageThread,connectableWeave} from './saved-threads.js?v=1.5.0-alpha.2';
import {siteNavigation} from './navigation.js?v=1.5.0-alpha.2';
// Authored destinations are independent of source data and existing routes.
import { stringPath, knotSlug, isEntryOnly, normalizeBasePath } from './routes.js';
import { isObject, validKey } from './validation.js?v=1.5.0-alpha.2';
import { parse } from './yaml.js';
import { loadThemeContract } from './theme-contract.js?v=1.5.0-alpha.2';
import { chainPath, chainPathAvailable, assertSavedChains } from './chains.js?v=1.5.0-alpha.4';
const reserved = new Set(['knott','data','fabric','docs','dist']);
const segment = /^[a-z0-9][a-z0-9_-]*$/;
const componentId = id => typeof id==='string' && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id) && !['constructor','prototype','__proto__'].includes(id);
export const pageLayouts = Object.freeze(['list','table','editorial']);
export const pageTypes = Object.freeze(['collection','content','composed','interaction']);
export const pageRegions = Object.freeze(['before','main','after']);
export const hasPageSource = p => ['collection','content'].includes(p.type);
export function authoredPages(config) {
  savedThreads(config);
  const pages = config.fabric?.pages ?? [];
  if (!Array.isArray(pages)) throw new Error('Fabric pages must be a list.');
  const ids = new Set(), routes = new Set();
  for (const p of pages) {
    if (!isObject(p) || !validKey(p.id) || ids.has(p.id)) throw new Error('Each Page needs a unique lowercase ID.');
    if (typeof p.title !== 'string' || !p.title.trim()) throw new Error('Enter a Page title.');
    if (typeof p.path !== 'string' || !p.path || p.path.split('/').some(s=>!segment.test(s)) || reserved.has(p.path.split('/')[0])) throw new Error(`Invalid or reserved Page path: ${p.path}. Use lowercase URL segments without surrounding slashes.`);
    if (routes.has(p.path)) throw new Error(`Duplicate publishing path: ${p.path}.`);
    if (!pageTypes.includes(p.type) || !isObject(p.source) || (hasPageSource(p) && !Object.hasOwn(config.strings,p.source.string)) || (!hasPageSource(p) && Object.keys(p.source).length)) throw new Error(`Choose a valid Page source for ${p.title}.`);
    if (p.type==='collection' && !pageLayouts.includes(p.layout ?? 'list')) throw new Error('Choose a supported collection layout.');
    if (p.type==='content' && (typeof p.source.knot!=='string'||!p.source.knot)) throw new Error('Choose a Knot for the Content Page.');
    if (p.themeLayout!==undefined && (!isObject(p.themeLayout)||!validKey(p.themeLayout.theme)||!validKey(p.themeLayout.id))) throw new Error('Choose a valid theme Page layout.');
    const thread=pageThread(config,p);
    const components=p.components??[],seen=new Set();
    if(!Array.isArray(components))throw new Error('Page components must be a list.');
    for(const c of components){
      if(!isObject(c)||!['weave','chain'].includes(c.kind)||!componentId(c.id)||!pageRegions.includes(c.region)||Object.keys(c).some(k=>!['kind','id','region','thread'].includes(k)))throw new Error('Choose a valid Page component and region.');
      if(c.thread!==undefined&&(c.thread!==true||c.kind!=='weave'||!thread))throw Error('Choose a Page Thread before connecting a Weave.');
      const key=`${c.kind}:${c.id}`;
      if(seen.has(key))throw new Error('A component can occur only once on a Page.');seen.add(key);
      if(hasPageSource(p)&&c.region==='main')throw new Error('The source occupies the main Page region.');
    }
    if(p.type==='composed'&&!components.some(c=>c.region==='main'))throw new Error('Add at least one main component to a Composed Page.');
    if(p.type==='interaction'&&(components.length!==1||components[0].region!=='main'))throw new Error('An Interaction Page needs exactly one main Weave or Chain.');
    ids.add(p.id); routes.add(p.path);
  }
  siteNavigation(config,pages);
  return pages;
}
export function pageHref(page,basePath='/') {return `${normalizeBasePath(basePath)}${page.path}/`;}
export function pageThemeLayout(page,theme,contract){
  if(page.themeLayout?.theme!==theme)return null;
  const def=contract?.layouts?.page?.find(d=>d.id===page.themeLayout.id && d.types.includes(page.type));
  if(!def)throw new Error(`Page ${page.title}: choose a compatible theme layout.`);
  return def;
}
export async function pageCatalogues(config,readFile,{weaves=true,chains=true}={}){
  async function load(path){const raw=await readFile(path,{optional:true});if(raw==null)return [];const items=parse(raw);if(!Array.isArray(items))throw new Error(`${path}: expected a list.`);return items;}
  const w=weaves?await load(config.weaves||'fabric/weaves/saved.yaml'):[];
  const c=chains&&chainPathAvailable(config)?await load(chainPath):[];
  if(c.length)assertSavedChains(c);
  return {weaves:w,chains:c};
}
export async function assertPageAssets(config,readFile,{contract}={}){
  const pages=authoredPages(config),theme=config.fabric?.theme||'index';
  if(pages.some(p=>p.themeLayout?.theme===theme)&&contract===undefined)contract=await loadThemeContract({readFile},theme);
  const placements=pages.flatMap(p=>p.components||[]);
  const catalogues=await pageCatalogues(config,readFile,{weaves:placements.some(c=>c.kind==='weave'),chains:placements.some(c=>c.kind==='chain')});
  for(const p of pages){
    const layout=pageThemeLayout(p,theme,contract);
    if(layout && await readFile(`fabric/themes/${theme}/${layout.template}`,{optional:true})==null)throw new Error(`Page ${p.title}: missing theme layout template.`);
    const thread=pageThread(config,p);
    for(const c of p.components||[]){
      const item=catalogues[c.kind==='weave'?'weaves':'chains'].find(item=>item?.id===c.id);
      if(!item)throw new Error(`Page ${p.title} refers to missing ${c.kind} ${c.id}. Change or remove the placement first.`);
      if(c.thread&&(!connectableWeave(item)||item.source!==thread.source))throw Error(`Page ${p.title}: ${item.name||c.id} is not compatible with its Thread.`);
      // A saved Chain retains its authored read-stage mappings. A Page does not rewrite its graph.
      const refs=c.kind==='chain'?item.stages.map(s=>s.weave).filter(Boolean):c.thread?[]:[item];
      for(const w of refs){const id=w.type==='filter-controls'?w.thread:w.fromThread;if(!id)continue;
        const saved=savedThreads(config).find(t=>t.id===id);
        if(saved&&(thread?.id!==id||saved.source!==w.source))throw Error(`Page ${p.title}: connect saved Thread ${id} for ${item.name||c.id}.`);
      }
    }
  }
  return catalogues;
}
export async function assertAuthoredPages(config,getRecords) {
  const pages=authoredPages(config);
  if (!pages.length) return pages;
  const paths=new Set(), records=new Map();
  async function load(name){if(!records.has(name))records.set(name,await getRecords(name));return records.get(name);}
  for(const name of Object.keys(config.strings)) {
    const route=stringPath(config,name);if(route===null)continue;
    paths.add(route);for(const record of await load(name))if(!isEntryOnly(record))paths.add(`${route}/${knotSlug(record)}`);
  }
  for(const p of pages){
    if(paths.has(p.path))throw new Error(`Duplicate publishing path or page slug: ${p.path}.`);
    if(p.type==='content' && !(await load(p.source.string)).some(r=>r.id===p.source.knot))throw new Error(`Page ${p.title} refers to a missing Knot. Change or remove that Page first.`);
    paths.add(p.path);
  }
  return pages;
}
