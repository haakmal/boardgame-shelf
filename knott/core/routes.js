// Shared, dependency-free URL rules for the browser and static publisher.
const segment = /^[a-z0-9][a-z0-9_-]*$/;
const reserved = new Set(['knott', 'data', 'fabric', 'docs', 'dist']);

export function normalizeBasePath(input = '/') {
  if (typeof input !== 'string' || /[\\%?#\x00-\x20]/.test(input) || input.includes('://')) throw new Error('The base path must be a plain URL path.');
  const value = input.replace(/^\/+|\/+$/g, '');
  if (!value) return '/';
  if (value.split('/').some(part => !part || part === '.' || part === '..' || !/^[A-Za-z0-9._~-]+$/.test(part))) throw new Error('The base path contains an unsafe segment.');
  return `/${value}/`;
}

export function slugify(text) {
  return String(text ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-').replace(/^[^a-z0-9]+|[-_]+$/g, '');
}

/** Entry-only knots remain data, without a page or interactive detail view. */
export function isEntryOnly(record) {
  if (record?.entryOnly !== undefined && typeof record.entryOnly !== 'boolean') throw new Error(`Knot ${record.id || ''}: entryOnly must be true or false.`);
  return record?.entryOnly === true;
}

export function knotSlug(record) {
  if (!record || typeof record.id !== 'string' || !record.id.trim()) throw new Error('A knot needs a stable text id before it can have a URL.');
  const supplied = record.slug !== undefined && record.slug !== null && record.slug !== '';
  const slug = supplied ? record.slug : slugify(record.id);
  if (typeof slug !== 'string' || !segment.test(slug)) throw new Error(`Knot ${record.id}: use a lowercase slug containing letters, digits, hyphens or underscores.`);
  return slug;
}

export function stringPath(config, name) {
  if (!config?.strings || !Object.hasOwn(config.strings, name)) throw new Error(`Unknown string: ${name}.`);
  const publish = config.strings[name]?.publish;
  if (!publish || publish.enabled !== true) return null;
  const path = publish.path ?? name;
  if (typeof path !== 'string' || !path || path.split('/').some(part => !segment.test(part))) throw new Error(`${name}: the publishing path must use lowercase URL segments without leading or trailing slashes.`);
  if (reserved.has(path.split('/')[0])) throw new Error(`${name}: the publishing path ${path} is reserved for project files.`);
  return path;
}

export function knotHref(config, name, record, { basePath = '/' } = {}) {
  const path = stringPath(config, name);
  const entryOnly = isEntryOnly(record);
  return path === null || entryOnly ? null : `${normalizeBasePath(basePath)}${path}/${knotSlug(record)}/`;
}

/** Match a generated knot URL, never infer an ID from a slug alone. */
export async function pageKnotContext(knott, pathname, basePath = '/') {
  const config = await knott.config();
  const current = pathname.replace(/index\.html$/, '').replace(/\/?$/, '/');
  const page=(config.fabric?.pages||[]).find(p=>`${normalizeBasePath(basePath)}${p.path}/`===current);
  if(page?.type==='content'&&Object.hasOwn(config.strings,page.source?.string)){
    const knot=await knott.get(page.source.string,page.source.knot);
    if(knot)return {knotId:knot.id,stringId:page.source.string};
  }
  if(page?.type==='collection'&&Object.hasOwn(config.strings,page.source?.string))return {stringId:page.source.string};
  for (const name of Object.keys(config.strings)) {
    const route = stringPath(config, name);
    if (route === null) continue;
    const prefix = `${normalizeBasePath(basePath)}${route}/`;
    if (!current.startsWith(prefix) || current.slice(prefix.length).split('/').length !== 2) continue;
    const record = (await knott.get(name)).find(record => knotHref(config,name,record,{basePath}) === current);
    if (record) return {knotId:record.id, stringId:name};
  }
  return {};
}
