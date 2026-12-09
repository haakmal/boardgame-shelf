// Optional build snapshot. No generated file is required in a source checkout.
import {validateData} from './yaml.js';

const hashPattern = /^[a-f0-9]{64}$/;
export function pageCompiledIndex(base, doc = globalThis.document) {
  try {
    const marker = doc?.querySelector('meta[name="knott-compiled"]');
    if (!marker) return null;
    const index = JSON.parse(marker.getAttribute('content'));
    if (typeof index.basePath !== 'string' || !index.basePath.startsWith('/') || new URL(index.basePath, doc.URL).href !== base.href) return null;
    return index;
  } catch { return null; }
}

export function compiledDigest(index, path) {
  if (index?.format !== 1 || !index.files || !Object.hasOwn(index.files, path)) return null;
  const hash = index.files[path];
  return typeof hash === 'string' && hashPattern.test(hash) ? hash : null;
}

export async function readCompiled({base, fetcher, path, digest}) {
  // A digest binds the exact source and its parsed value, so a mismatched or
  // corrupted deployment cannot silently substitute another file's contents.
  const subtle = globalThis.crypto?.subtle;
  if (!subtle || !hashPattern.test(digest)) throw new Error('Compiled integrity verification unavailable.');
  const response = await fetcher(new URL(`knott/compiled/${digest}.json`, base), {cache:'force-cache'});
  if (!response.ok) throw new Error('Compiled data is unavailable.');
  const body = await response.text();
  const bytes = new TextEncoder().encode(body);
  if (bytes.length > 16 * 1024 * 1024) throw new Error('Compiled data exceeds its limit.');
  const hash = [...new Uint8Array(await subtle.digest('SHA-256', bytes))].map(byte=>byte.toString(16).padStart(2,'0')).join('');
  if (hash !== digest) throw new Error('Compiled data integrity mismatch.');
  const entry = JSON.parse(body);
  if (entry?.format !== 1 || entry.path !== path || typeof entry.source !== 'string' || !Object.hasOwn(entry,'value') || new TextEncoder().encode(entry.source).length > 1024*1024) throw new Error('Invalid compiled data.');
  validateData(entry.value);
  return entry;
}
