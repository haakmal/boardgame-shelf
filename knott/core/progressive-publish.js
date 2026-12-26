// Opt-in, data-only theme startup descriptor. Never execute a theme at build time.
import {parse as parseJS} from '../vendor/acorn.mjs';
const localModule = /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:js|mjs)$/;
const partial = /^partials\/[A-Za-z0-9_-]+\.html$/;
const key = /^[a-zA-Z][a-zA-Z0-9_-]*$/;
const version = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const object = x => x && typeof x === 'object' && !Array.isArray(x);
const check = (x, allowed) => object(x) && Object.keys(x).every(k=>allowed.includes(k));
export function validateProgressive(value, contract, theme) {
  const fail = () => { throw new Error(`Invalid progressive.json for theme ${theme}.`); };
  if (!check(value,['format','entry','bootstrap','collection','preloadSettings']) || value.format !== 1 || !contract || !version.test(contract.version || '') || !localModule.test(value.entry || '')) fail();
  if(value.bootstrap !== undefined && (typeof value.bootstrap!=='string'||!localModule.test(value.bootstrap)))fail();
  const settings = new Set((contract.settings || []).filter(s=>s.type==='string').map(s=>s.key));
  if (value.collection !== undefined && (!check(value.collection,['sourceSetting','template','requiredRoles']) || !settings.has(value.collection.sourceSetting) || !partial.test(value.collection.template || ''))) fail();
  if(value.collection?.requiredRoles !== undefined) {
    const roles=new Set((contract.roles||[]).map(role=>role.key));
    if(!Array.isArray(value.collection.requiredRoles)||new Set(value.collection.requiredRoles).size!==value.collection.requiredRoles.length||value.collection.requiredRoles.some(k=>!roles.has(k)))fail();
  }
  if (value.preloadSettings !== undefined && (!Array.isArray(value.preloadSettings) || value.preloadSettings.length>8 || new Set(value.preloadSettings).size!==value.preloadSettings.length || value.preloadSettings.some(s=>typeof s!=='string'||!key.test(s)||!settings.has(s)))) fail();
  return {...value, version:`${theme}-${contract.version}`, entryURL:`fabric/themes/${theme}/${value.entry}?v=${theme}-${contract.version}`};
}
// These are exact static module identities, including cache queries. Dynamic
// imports remain lazy. Restrict traversal to the published runtime directories.
export async function modulePreloads(entry, read, {limit=64}={}) {
  const origin = 'https://knott.invalid/';
  const visited = new Set(), pending = [new URL(entry,origin)], parsed = new Map();
  while (pending.length && visited.size < limit) {
    const url = pending.shift();
    const name = url.pathname.slice(1), identity = name+url.search;
    if (url.origin !== new URL(origin).origin || url.hash || !/^(?:knott|fabric)\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+\.(?:js|mjs)$/.test(name) || name.split('/').some(s=>s.startsWith('.')) || visited.has(identity)) continue;
    // A missing imported module is an application error, but the static page
    // must remain publishable. Only valid, readable assets get hints.
    if (!parsed.has(name)) {
      try {
        const source = await read(name);
        const ast = parseJS(source,{ecmaVersion:'latest',sourceType:'module'});
        parsed.set(name,ast.body.filter(n=>['ImportDeclaration','ExportNamedDeclaration','ExportAllDeclaration'].includes(n.type)&&typeof n.source?.value==='string').map(n=>n.source.value));
      } catch { parsed.set(name,null); }
    }
    const imports = parsed.get(name);
    if (!imports) { if (identity===entry) throw new Error(`Progressive startup entry is missing or invalid: ${entry}`); continue; }
    visited.add(identity);
    for (const spec of imports) if (spec.startsWith('./')||spec.startsWith('../')) pending.push(new URL(spec,url));
  }
  return [...visited];
}
export function startupDataPaths(config, context, progressive, current) {
  if (!progressive) return [];
  const names = new Set([current,...(progressive.preloadSettings||[]).map(s=>context?.settings?.[s])]);
  return [...new Set(['knott.yaml',...[...names].flatMap(name=>typeof name==='string'&&Object.hasOwn(config.strings,name)?[config.strings[name].schema,config.strings[name].data]:[])])];
}
