#!/usr/bin/env node
// Optional static publishing. Browser editing does not depend on Node.
import { promises as fs } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from './core/yaml.js';
import { referenceSpecs } from './core/structured-list.js';
import { assertRecords, isObject, validKey } from './core/validation.js';
import {loadThemeContract, loadThemeContext, roleSource, themeLayout, assertThemeSettingsShape, validateThemeOverrides} from './core/theme-contract.js';
import { bindingScopes, renderPageBindings } from './core/fabric-bindings.js';
import {renderRegions} from './core/fabric-regions.js';
import {renderReferenceSettings} from './core/reference-themes.js';
import {renderThemeChromeSettings} from './core/theme-chrome.js';
import { assertRelationSchemas } from './core/relations.js';
import {validateProgressive, modulePreloads, startupDataPaths} from './core/progressive-publish.js';
import {resolveNavigation} from './core/navigation.js';
import {assertAuthoredPages,assertPageAssets,pageThemeLayout,hasPageSource} from './core/pages.js';
import { normalizeBasePath, knotSlug, stringPath, isEntryOnly } from './core/routes.js';

import {assertThreadSchemas,pageThread,createPageThreadRegistry} from './core/saved-threads.js';
import {compileFilterControls} from './core/filter-controls.js';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const VERSION = '1.2.0';
const OUTPUT_MARKER = '.knott-output.json';
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

async function exists(file) {
  try { return await fs.lstat(file); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

function relativePath(value) {
  if (typeof value !== 'string' || !value || path.isAbsolute(value) || /[\\%?#\x00-\x1f]/.test(value) || value.split('/').some(part => !part || part.startsWith('.')) || /^[a-z]+:/i.test(value)) throw new Error(`Unsafe source path: ${String(value)}.`);
  return value;
}

async function sourceFile(root, relative) {
  relativePath(relative);
  let current = root;
  for (const part of relative.split('/')) {
    current = path.join(current, part);
    if ((await fs.lstat(current)).isSymbolicLink()) throw new Error(`Symbolic links are not published: ${relative}.`);
  }
  if (!(await fs.stat(current)).isFile()) throw new Error(`Expected a file: ${relative}.`);
  return current;
}

async function readSource(root, relative) {
  return fs.readFile(await sourceFile(root, relative), 'utf8');
}

async function loadProject(root) {
  const manifestSource = await readSource(root, 'knott.yaml');
  const config = parse(manifestSource);
  if (!isObject(config) || !isObject(config.strings)) throw new Error('knott.yaml must define a strings mapping.');
  if (config.publishing?.enabled !== true) throw new Error('Publishing is disabled in knott.yaml.');
  if (config.publishing.compiledData !== undefined && typeof config.publishing.compiledData !== 'boolean') throw new Error('Publishing compiledData must be true or false.');
  const schemas = {}, records = {}, files = new Set(['knott.yaml']), sources = new Map([['knott.yaml', manifestSource]]), values = new Map([['knott.yaml', config]]);
  for (const [name, definition] of Object.entries(config.strings)) {
    if (!validKey(name) || !isObject(definition)) throw new Error(`Invalid string definition: ${name}.`);
    const schemaSource = await readSource(root, definition.schema), recordSource = await readSource(root, definition.data);
    schemas[name] = parse(schemaSource); records[name] = parse(recordSource);
    sources.set(definition.schema, schemaSource); sources.set(definition.data, recordSource);
    values.set(definition.schema, schemas[name]); values.set(definition.data, records[name]);
    files.add(definition.schema); files.add(definition.data);
    stringPath(config, name);
  }
  for (const [name, schema] of Object.entries(schemas)) {
    await assertRecords(records[name], schema, async reference => {
      if (!Object.hasOwn(records, reference)) throw new Error(`${name}: unknown reference string ${reference}.`);
      return records[reference];
    });
    for (const {field} of referenceSpecs(schema)) if (!Object.hasOwn(records, field.string)) throw new Error(`${name}: unknown reference string ${field.string}.`);
  }
  await assertRelationSchemas(Object.keys(schemas),name=>schemas[name]);
  if (config.weaves !== undefined) {
    if (typeof config.weaves !== 'string') throw new Error('The weaves setting must be a repository path.');
    const source = await readSource(root, config.weaves);
    if (!Array.isArray(parse(source))) throw new Error('Saved weaves must contain a list.');
    files.add(config.weaves); sources.set(config.weaves, source);
  }
  return {
    config, schemas, records, files, sources, values,
    store: {
      config: async () => config,
      get: async (name, id) => id === undefined ? records[name] : records[name]?.find(record => record.id === id) ?? null,
      schema: async name => schemas[name]
    }
  };
}

function siteLocation(config, { baseURL, basePath } = {}) {
  let canonicalBase = null;
  const configured = baseURL ?? config.publishing?.siteUrl;
  if (configured) {
    let url;
    try { url = new URL(configured); } catch { throw new Error('The site URL must be an absolute HTTP or HTTPS URL.'); }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('The site URL must be HTTP or HTTPS without credentials, a query or a fragment.');
    const sitePath = normalizeBasePath(url.pathname);
    if (basePath !== undefined && normalizeBasePath(basePath) !== sitePath) throw new Error('The base path must match the path in the site URL.');
    basePath = sitePath; canonicalBase = `${url.origin}${sitePath}`;
  }
  return { basePath: normalizeBasePath(basePath ?? '/'), canonicalBase };
}

function pageHead({ title, description, canonical, image, compiled, basePath, mediaCSS, progressive, moduleHints=[], dataPaths=[] }) {
  const tags = [`<meta name="knott-built" content="${VERSION}">`];
  if (compiled) tags.push(`<meta name="knott-compiled" content="${escapeHTML(JSON.stringify(compiled))}">`);
  // Independent media feedback starts without waiting for the main app graph.
  tags.push(`<style data-knott-media-state>${mediaCSS}</style>`);
  tags.push(`<script type="module" src="${escapeHTML(basePath)}knott/core/media-state.js?v=04.18.6"></script>`);
  if (progressive) {
    tags.push(`<meta name="knott-theme-startup" content="${escapeHTML(progressive.version)}">`);
    for (const file of moduleHints) tags.push(`<link rel="modulepreload" href="${escapeHTML(basePath+file)}">`);
    for (const file of dataPaths) if (compiled && Object.hasOwn(compiled.files,file)) tags.push(`<link rel="preload" as="fetch" crossorigin="anonymous" href="${escapeHTML(basePath)}knott/compiled/${compiled.files[file]}.json">`);
  }
  if (description) tags.push(`<meta name="description" content="${escapeHTML(description)}">`);
  tags.push(`<meta property="og:title" content="${escapeHTML(title)}">`);
  if (canonical) {
    tags.push(`<link rel="canonical" href="${escapeHTML(canonical)}">`);
    tags.push(`<meta property="og:url" content="${escapeHTML(canonical)}">`);
  }
  if (image) tags.push(`<meta property="og:image" content="${escapeHTML(image)}">`);
  return tags.join('\n  ');
}

// Transform the template first. Inserted record values are never parsed as slots,
// token syntax or attributes, so notes containing {{content}} remain ordinary text.
function rebaseTemplate(source, templatePath, basePath) {
  const origin = new URL(templatePath, 'https://knott.invalid/');
  return source.replace(/\b(href|src)=(['"])(.*?)\2/gi, (match, attribute, quote, value) => {
    if (!value || value.startsWith('#') || value.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(value) || value.includes('{{')) return match;
    const target = new URL(value.replace(/&amp;/g, '&'), origin);
    const rebased = `${basePath}${target.pathname.replace(/^\//, '')}${target.search}${target.hash}`;
    return `${attribute}=${quote}${escapeHTML(rebased)}${quote}`;
  });
}

export function renderTemplate(source, values, { templatePath = 'index.html', basePath = '/', requireContent = false } = {}) {
  const template = rebaseTemplate(source, templatePath, basePath);
  const hasContent = /<!--\s*knott:content\s*-->|\{\{content\}\}/.test(template);
  if (requireContent && !hasContent && !bindingScopes(template).length) throw new Error(`${templatePath}: add a knott:content slot before publishing this template.`);
  const supplied = { ...values, base: escapeHTML(basePath) };
  let hasHead = false;
  const slots = /<!--\s*knott:(title|content|head|string|backHref|navigation)\s*-->[\s\S]*?<!--\s*\/knott:\1\s*-->|\{\{(title|content|base|head|string|backHref)\}\}/gi;
  const slotValue = (match, slot, token) => {
    const name = (slot || token).toLowerCase(), key = name === 'backhref' ? 'backHref' : name;
    if (key === 'head') hasHead = true;
    if (key === 'navigation' && supplied.navigation === undefined) return match;
    return supplied[key] ?? '';
  };
  // Comments inside <title> are visible text in an unbuilt page. A marked
  // element keeps a plain source fallback and receives its title when built.
  const titles = /(<title(?=\s|>)(?:[^"'<>]|"[^"]*"|'[^']*')*>)([\s\S]*?)(<\/title\s*>)/;
  const substitutions = new RegExp(`${slots.source}|${titles.source}`, 'gi');
  const result = template.replace(substitutions, (match, slot, token, opening, fallback, closing) => {
    if (!opening) return slotValue(match, slot, token);
    const attributes = opening.matchAll(/\s+([^\s"'<>/=]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'`=<>]+))?/g);
    const marked = [...attributes].some(([, name]) => name.toLowerCase() === 'data-knott-title');
    // These substitutions touch only original template fragments. Inserted
    // record text, including {{title}} or HTML-like text, is never parsed again.
    return opening.replace(slots, slotValue)
      + (marked ? supplied.title ?? '' : fallback.replace(slots, slotValue)) + closing;
  });
  if (hasHead) return result;
  if (!/<\/head\s*>/i.test(result)) throw new Error(`${templatePath}: an HTML head element is required.`);
  return result.replace(/<\/head\s*>/i, `${supplied.head || ''}\n</head>`);
}

/** Includes are expanded from authored template source, never record content. */
export async function expandPartials(source,read,{stack=[],cache=new Map()}={}) {
  const directive=/<!--\s*knott:include\s+([^\s]+)\s*-->/g;
  const matches=[...source.matchAll(directive)];let out='',offset=0;
  for(const m of matches){
    const name=m[1];if(!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(name))throw new Error(`Unsafe partial name: ${name}.`);
    if(stack.includes(name)||stack.length>=16)throw new Error(`Recursive or excessively nested partial: ${[...stack,name].join(' → ')}.`);
    if(!cache.has(name))cache.set(name,Promise.resolve().then(()=>read(name)));
    let body;try{body=await cache.get(name);}catch(error){throw new Error(`Could not include partial ${name}: ${error.message}`);}
    out+=source.slice(offset,m.index)+await expandPartials(body,read,{stack:[...stack,name],cache});offset=m.index+m[0].length;
  }
  return out+source.slice(offset);
}

async function collectFiles(root, directory, files) {
  const start = path.join(root, directory), entry = await exists(start);
  if (!entry) return;
  if (entry.isSymbolicLink()) throw new Error(`Symbolic links are not published: ${directory}.`);
  if (!entry.isDirectory()) throw new Error(`Expected a directory: ${directory}.`);
  for (const child of await fs.readdir(start, { withFileTypes: true })) {
    if (child.name.startsWith('.')) continue;
    const relative = `${directory}/${child.name}`;
    if (directory === 'knott' && (['tests', 'migrations', 'scripts', 'server'].includes(child.name) || child.name.endsWith('.mjs'))) continue;
    if (child.isSymbolicLink()) throw new Error(`Symbolic links are not published: ${relative}.`);
    if (child.isDirectory()) await collectFiles(root, relative, files);
    else if (child.isFile()) files.add(relative);
    else throw new Error(`Unsupported file type: ${relative}.`);
  }
}

function reserve(files, relative, kind) {
  const prior = files.get(relative);
  if (prior) throw new Error(`Output collision at ${relative}: ${prior} and ${kind}.`);
  const pieces = relative.split('/');
  while (pieces.length > 1) {
    pieces.pop();
    if (files.has(pieces.join('/'))) throw new Error(`Output collision: ${pieces.join('/')} is both a file and a directory.`);
  }
  for (const existing of files.keys()) if (existing.startsWith(`${relative}/`)) throw new Error(`Output collision: ${relative} is both a file and a directory.`);
  files.set(relative, kind);
}

async function checkOutput(root, out) {
  if (typeof out !== 'string' || !/^[a-z][a-z0-9_-]*$/.test(out) || ['knott', 'data', 'fabric', 'docs'].includes(out)) throw new Error('The output must be a separate folder directly inside the project, such as dist.');
  const destination = path.join(root, out), stat = await exists(destination);
  if (stat?.isSymbolicLink() || (stat && !stat.isDirectory())) throw new Error('The output must be a directory, not a file or symbolic link.');
  if (stat && (await fs.readdir(destination)).length) {
    const marker = path.join(destination, OUTPUT_MARKER), markerStat = await exists(marker);
    if (!markerStat || markerStat.isSymbolicLink() || !markerStat.isFile()) throw new Error(`Refusing to replace ${out}: it is not a Knott build. Choose an empty output folder.`);
    let owner;
    try { owner = JSON.parse(await fs.readFile(marker, 'utf8')); } catch { throw new Error(`Refusing to replace ${out}: unreadable build marker.`); }
    if (owner.generator !== 'knott') throw new Error(`Refusing to replace ${out}: it is not a Knott build.`);
  }
  return destination;
}

export async function publish({ root = projectRoot, out = 'dist', baseURL, basePath } = {}) {
  root = path.resolve(root);
  const rootStat = await fs.lstat(root);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) throw new Error('The project root must be a directory, not a symbolic link.');
  root = await fs.realpath(root);
  const destination = await checkOutput(root, out);
  const lockPath = path.join(root, '.knott-publish.lock');
  let lock;
  try { lock = await fs.open(lockPath, 'wx'); }
  catch (error) { if (error.code === 'EEXIST') throw new Error('Another Knott build is running. If a previous build was interrupted, remove .knott-publish.lock before retrying.'); throw error; }
  let staging, backup;
  try {
    const project = await loadProject(root);
    const { config, store, schemas, records, files, sources } = project;
    if ([...files].some(file => file.startsWith(`${out}/`))) throw new Error('The output folder cannot contain source data. Move that data outside the output folder before publishing.');
    const authored=await assertAuthoredPages(config,name=>records[name]);
    await assertThreadSchemas(config,name=>schemas[name]);
    const location = siteLocation(config, { baseURL, basePath });
    basePath = location.basePath;
    const theme = config.fabric?.theme ?? 'index';
    if (typeof theme !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(theme)) throw new Error('Use a theme folder name containing lowercase letters, digits, hyphens or underscores.');
    const selected = config.fabric?.string ?? Object.keys(config.strings)[0];
    if (selected !== undefined && !Object.hasOwn(config.strings, selected)) throw new Error(`The fabric string ${selected} does not exist.`);
    const themePath = `fabric/themes/${theme}`;
    // Optional contract, without evaluating theme JavaScript during publication.
    const themeReader={readFile:async file=>await exists(path.join(root,file))?readSource(root,file):null,schema:async name=>schemas[name]};
    assertThemeSettingsShape(config.fabric?.themeSettings);
    const contract=await loadThemeContract(themeReader,theme);
    const pageAssets=await assertPageAssets(config,async file=>{
      if(sources.has(file))return sources.get(file);
      if(!await exists(path.join(root,file)))return null;
      const raw=await readSource(root,file);sources.set(file,raw);files.add(file);return raw;
    },{contract});
    await validateThemeOverrides(themeReader,config,theme);
    const mediaCSS=await readSource(root,'knott/core/media-state.css');
    if(/<\/style/i.test(mediaCSS))throw new Error('Invalid media-state stylesheet.');
    const progressivePath=`${themePath}/progressive.json`;
    const progressive=await exists(path.join(root,progressivePath))?validateProgressive(JSON.parse(await readSource(root,progressivePath)),contract,theme):null;
    const progressiveContext=progressive?await loadThemeContext(themeReader,config,theme):null;
    const moduleHints=progressive?await modulePreloads(progressive.entryURL,file=>readSource(root,file)):[];
    const partialCache=new Map(), templateCache=new Map();
    async function loadTemplate(file){if(!templateCache.has(file))templateCache.set(file,readSource(root,file).then(text=>expandPartials(text,name=>readSource(root,`${themePath}/partials/${name}.html`),{cache:partialCache})));return templateCache.get(file);}
    const homeTemplate = (await loadTemplate('index.html')).replace(/<link\b[^>]*\bid=['"]theme-style['"][^>]*>/gi, tag => tag.replace(/\bhref=(['"])[^'"]*\1/i, `href="fabric/themes/${theme}/style.css"`));
    const indexTemplate = await loadTemplate(`${themePath}/index.html`);
    const knotTemplate = await loadTemplate(`${themePath}/knot.html`);
    let rolesPromise,savedWeavesPromise;
    async function collectionContent(model) {
      const preview=progressive?.collection;
      if (!preview || !model.rows.length || progressiveContext?.settings?.[preview.sourceSetting]!==model.string || (preview.requiredRoles||[]).some(key=>!model.schema.fields.some(field=>field.name===progressiveContext?.roles?.[key]))) return renderCollectionHTML(model,theme==='index'?'list':theme);
      const file=`${themePath}/${preview.template}`;
      const fragment=await loadTemplate(file);
      if(!bindingScopes(fragment).length)throw new Error(`${file}: progressive collection preview needs a Fabric binding scope.`);
      return rebaseTemplate(fragment,file,basePath);
    }
    async function savedWeavesForBindings(){const file=config.weaves||'fabric/weaves/saved.yaml';const raw=sources.get(file)??(await exists(path.join(root,file))?await readSource(root,file):null);if(raw===null)return [];const value=parse(raw);if(!Array.isArray(value))throw new Error('Saved weaves must contain a list.');return value;}
    async function composed(template, pageValues, options, context={}) {
      // Match the release-pinned module and stylesheet to the published page.
      if(progressive)template=template.replace(/<link\b[^>]*\bid=['"]theme-style['"][^>]*>/gi,tag=>tag.replace(/\bhref=(['"])[^'"]*\1/i,`href="/fabric/themes/${theme}/style.css?v=${progressive.version}"`));
      if(progressive?.bootstrap)template=template.replace(/<script\b[^>]*>/gi,tag=>tag.replace(/\bsrc=(['"])([^'"]+)\1/i,(match,quote,src)=>{
        const url=new URL(src.replaceAll('&amp;','&'),new URL(options.templatePath||'index.html','https://knott.invalid/'));
        if(url.origin!=='https://knott.invalid'||url.pathname!==`/${themePath}/${progressive.bootstrap}`)return match;
        url.searchParams.set('v',progressive.version);
        return `src=${quote}${escapeHTML(url.pathname+url.search)}${quote}`;
      }));
      const html=renderThemeChromeSettings(renderReferenceSettings(renderRegions(renderTemplate(template,pageValues,options),contract,config.fabric?.themeSettings?.[theme]?.regions),config,theme),config,theme);
      if(!/data-knott-(?:string|knot)\b/i.test(html)||!bindingScopes(html).length)return html;
      rolesPromise??=(async()=>{const ctx=await loadThemeContext(themeReader,config,theme),result={};for(const def of ctx?.contract.roles||[]){const source=roleSource(def,ctx);if(source&&ctx.roles[def.key])(result[source]??={})[def.key]=ctx.roles[def.key];}return result;})();
      savedWeavesPromise??=savedWeavesForBindings();
      return renderPageBindings(html,{store,context,basePath,savedWeaves:await savedWeavesPromise,roles:await rolesPromise});
    }
    const { loadString, renderCollectionHTML } = await import('../fabric/app.js');
    const { renderKnotDetails, resolveContentURL } = await import('./core/content.js');
    const outputs = new Map(), generated = new Map(), urls = [];
    for (const directory of ['knott', 'fabric', 'docs']) await collectFiles(root, directory, files);
    for (const optional of ['README.md', 'CONTRIBUTING.md', 'THIRD_PARTY_NOTICES.md', 'CHANGELOG.md', 'LICENSE']) {
      if (await exists(path.join(root, optional))) files.add(optional);
    }
    for (const file of files) { await sourceFile(root, file); reserve(outputs, file, 'source'); }
    // Index is embedded only in generated public pages: no discovery request in
    // source preview or Workbench. Each file is tied to its exact build bytes.
    let compiled = null;
    if (config.publishing.compiledData !== false) {
      const entries = Object.create(null);
      const containsNegativeZero = value => Object.is(value, -0) || (value !== null && typeof value === 'object' && Object.values(value).some(containsNegativeZero));
      for (const [relative, value] of project.values) {
        if (containsNegativeZero(value)) continue; // JSON would lose this YAML value.
        const body = JSON.stringify({format:1, path:relative, source:sources.get(relative), value});
        const hash = createHash('sha256').update(body).digest('hex');
        const target = `knott/compiled/${hash}.json`;
        reserve(outputs, target, 'compiled data'); generated.set(target, body);
        entries[relative] = hash;
      }
      compiled = {format:1, basePath, files:entries};
    }
    const canonical = relative => location.canonicalBase ? new URL(relative, location.canonicalBase).href : null;
    function addPage(relative, html) {
      reserve(outputs, relative, 'generated page'); generated.set(relative, html);
      urls.push(relative === 'index.html' ? '' : relative.replace(/index\.html$/, ''));
    }
    function description(record) { return record?.description || record?.summary || config.project?.description || ''; }
    function imageURL(record) {
      if (!location.canonicalBase || typeof record?.image !== 'string' || !record.image) return null;
      const resolved = resolveContentURL(record.image, { basePath, image: true });
      if (!resolved) return null;
      try { return new URL(resolved, location.canonicalBase).href; } catch { return null; }
    }
    function navigation(relative){
      const items=resolveNavigation(config,{basePath,relative});
      if(items===null)return undefined;
      return items.map(item=>`<a href="${escapeHTML(item.href)}"${item.current?' aria-current="page"':''}>${escapeHTML(item.label)}</a>`).join(' ');
    }
    function values(title, content, relative, string = '', backHref = basePath, record = null, source = selected) {
      return {
        title: escapeHTML(title), content, ...(contract?.navigation===true?{navigation:navigation(relative)}:{}), string: escapeHTML(string), backHref: escapeHTML(backHref),
        head: pageHead({ title, description: description(record), canonical: canonical(relative), image: imageURL(record), compiled, basePath, mediaCSS, progressive, moduleHints, dataPaths:startupDataPaths(config,progressiveContext,progressive,source) })
      };
    }
    const home = await loadString(store, selected, { basePath });
    addPage('index.html', await composed(homeTemplate, values(home.title, await collectionContent(home), '', home.title), { basePath, requireContent: true },{stringId:selected}));
    let knotCount = 0, stringCount = 0;
    for (const name of Object.keys(config.strings)) {
      const route = stringPath(config, name);
      if (route === null) continue;
      const model = await loadString(store, name, { basePath });
      const relative = `${route}/`;
      const collectionFile=themeLayout(contract,schemas[name],theme,'collection'),knotFile=themeLayout(contract,schemas[name],theme,'knot');
      const collectionTemplate=collectionFile==='index.html'?indexTemplate:await loadTemplate(`${themePath}/${collectionFile}`);
      const detailTemplate=knotFile==='knot.html'?knotTemplate:await loadTemplate(`${themePath}/${knotFile}`);
      addPage(`${relative}index.html`, await composed(collectionTemplate, values(model.title, await collectionContent(model), relative, model.title, basePath, null, name), { templatePath: `${themePath}/${collectionFile}`, basePath, requireContent: true },{stringId:name}));
      stringCount += 1;
      for (const [index, record] of records[name].entries()) {
        if (isEntryOnly(record)) continue;
        const slug = knotSlug(record), recordPath = `${relative}${slug}/`;
        const title = model.rows[index]?.[0] ?? record.id;
        const content = renderKnotDetails(schemas[name], record, {
          basePath, references: model.references, referenceFields: model.referenceFields, relations: model.relations
        });
        addPage(`${recordPath}index.html`, await composed(detailTemplate, values(title, content, recordPath, model.title, `${basePath}${relative}`, record, name), { templatePath: `${themePath}/${knotFile}`, basePath, requireContent: true },{stringId:name,knotId:record.id}));
        knotCount += 1;
      }
    }
    // Authored Pages are independent of specialised collection bootstraps.
    for (const page of authored) {
      const name=page.source.string, definition=pageThread(config,page);
      let model=hasPageSource(page)?await loadString(store,name,{basePath}):null;
      if(model&&definition){
        const {collectionSubset}=await import('../fabric/weaves/page-thread.js');
        const registry=createPageThreadRegistry({knott:{...store,subscribe:()=>()=>{}},definition});
        try{
          const thread=registry.open(definition.id,definition.source);let count=0;
          for(const c of page.components||[]){const w=c.kind==='weave'?pageAssets.weaves.find(w=>w.id===c.id):null;
            if(w?.type==='filter-controls'&&(c.thread||w.thread===definition.id))thread.setFilters(`page-fixed-${++count}`,compileFilterControls({...w,thread:definition.id},model.schema));
          }
          const snapshot=await thread.ready();if(snapshot.status!=='ready')throw Error(snapshot.error||'Thread is not ready.');
          model=collectionSubset(model,snapshot.records);
        }finally{registry.dispose();}
      }
      const record=page.type==='content'?records[name].find(r=>r.id===page.source.knot):null;
      let sourceContent=record?renderKnotDetails(schemas[name],record,{basePath,references:model.references,referenceFields:model.referenceFields,relations:model.relations}):model?renderCollectionHTML(model,page.layout||'list'):'';
      if(definition&&page.type==='collection')sourceContent=`<div data-knott-page-collection data-view="${escapeHTML(page.layout||'list')}">${sourceContent}</div>`;
      const placements=page.components||[];
      const region=id=>placements.filter(c=>c.region===id).map(c=>`<section class="knott-${c.kind}" data-knott-${c.kind}="${escapeHTML(c.id)}"${c.thread?` data-knott-thread="${escapeHTML(definition.id)}"`:""}></section>`).join('');
      const content=region('before')+(model?sourceContent:region('main'))+region('after');
      const relative=`${page.path}/`;
      const pageValues=values(page.title,content,relative,model?.title||'',basePath,record,name);
      pageValues.head=pageHead({title:page.title,description:description(record),canonical:canonical(relative),image:imageURL(record),compiled,basePath,mediaCSS});
      if(placements.length||definition)pageValues.head+=`\n<link rel="stylesheet" href="${escapeHTML(basePath)}fabric/weaves/style.css?v=1.2.0"><script type="module" src="${escapeHTML(basePath)}fabric/weaves/embed.js?v=1.5.0-alpha.4"></script>`;
      const layout=pageThemeLayout(page,theme,contract),templatePath=layout?`${themePath}/${layout.template}`:'index.html';
      const template=layout?await loadTemplate(templatePath):`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title data-knott-title>Page</title><!--knott:head--><!--/knott:head--><link rel="stylesheet" href="/fabric/style.css"></head><body><header class="page-nav"><nav aria-label="Site"><!--knott:navigation--><a href="/">Home</a><!--/knott:navigation--></nav></header><main><h1><!--knott:title-->Page<!--/knott:title--></h1><!--knott:content--><!--/knott:content--></main></body></html>`;
      if(!layout)pageValues.navigation=navigation(relative);
      if(layout && ((template.match(/<!--\s*knott:content\s*-->|\{\{content\}\}/g)||[]).length!==1 || !/<!--\s*knott:content\s*-->[\s\S]*?<!--\s*\/knott:content\s*-->|\{\{content\}\}/.test(template)))throw new Error(`${templatePath}: a Page layout needs exactly one content slot.`);
      let html=renderTemplate(template,pageValues,{templatePath,basePath,requireContent:true});
      if(layout)html=renderThemeChromeSettings(renderReferenceSettings(html,config,theme),config,theme);
      addPage(`${relative}index.html`,html);
    }
    if (location.canonicalBase) {
      reserve(outputs, 'sitemap.xml', 'generated sitemap');
      generated.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(relative => `  <url><loc>${escapeHTML(canonical(relative))}</loc></url>`).join('\n')}\n</urlset>\n`);
    }
    staging = await fs.mkdtemp(path.join(root, '.knott-build-'));
    for (const relative of files) {
      const target = path.join(staging, relative);
      await fs.mkdir(path.dirname(target), { recursive: true });
      // Data and manifest bytes match the exact snapshot used to render pages.
      // Editing a YAML file during a local build cannot produce mixed revisions.
      if (sources.has(relative)) await fs.writeFile(target, sources.get(relative));
      else await fs.copyFile(await sourceFile(root, relative), target);
    }
    for (const [relative, html] of generated) {
      const target = path.join(staging, relative);
      await fs.mkdir(path.dirname(target), { recursive: true }); await fs.writeFile(target, html);
    }
    await fs.writeFile(path.join(staging, '.nojekyll'), '');
    await fs.writeFile(path.join(staging, OUTPUT_MARKER), `${JSON.stringify({ generator: 'knott', version: VERSION, basePath, pages: urls.length }, null, 2)}\n`);
    // Recheck after building; never overwrite a folder swapped in by another process.
    await checkOutput(root, out);
    if (await exists(destination)) {
      backup = await fs.mkdtemp(path.join(root, '.knott-previous-')); await fs.rmdir(backup);
      await fs.rename(destination, backup);
    }
    try { await fs.rename(staging, destination); staging = null; }
    catch (error) { if (backup) { await fs.rename(backup, destination); backup = null; } throw error; }
    if (backup) { await fs.rm(backup, { recursive: true }); backup = null; }
    return { output: destination, pages: urls.length, strings: stringCount, knots: knotCount, basePath, siteUrl: location.canonicalBase };
  } finally {
    if (staging) await fs.rm(staging, { recursive: true, force: true });
    await lock.close(); await fs.unlink(lockPath);
  }
}

async function main(argv) {
  const options = {};
  const flags = { '--root': 'root', '--out': 'out', '--base-url': 'baseURL', '--base-path': 'basePath' };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === '--help' || flag === '-h') { console.log('Usage: node knott/publish.mjs [--root PATH] [--out dist] [--base-url https://example.com/project/] [--base-path /project/]'); return; }
    if (!flags[flag] || !argv[index + 1] || argv[index + 1].startsWith('--')) throw new Error(`Unknown option or missing value: ${flag}. Use --help.`);
    options[flags[flag]] = argv[++index];
  }
  const result = await publish(options);
  console.log(`Built ${result.pages} pages (${result.knots} knots) in ${result.output}`);
  console.log(`Local test: npm run dev -- --dir ${options.out || 'dist'}`);
  if (result.basePath !== '/') console.log(`This build uses ${result.basePath}; serve it at that path, or rebuild with --base-url http://localhost:8000/ for local testing.`);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2)).catch(error => { console.error(`Publish failed: ${error.message}`); process.exitCode = 1; });
