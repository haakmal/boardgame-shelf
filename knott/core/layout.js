// The only folder migration supported by this increment. Data stays byte-for-byte.
export const pathMoves = Object.freeze([
  ['workbench/', 'knott/workbench/'], ['core/', 'knott/core/'],
  ['vendor/', 'knott/vendor/'], ['tests/', 'knott/tests/'],
  ['strings/', 'data/strings/'], ['schemas/', 'data/schemas/'],
  ['weaves/', 'fabric/weaves/'], ['themes/', 'fabric/themes/']
]);

export function relocatePath(path) {
  if (path === 'workbench/index.html') return 'knott/index.html';
  if (path === 'assets/index.js') return 'fabric/app.js';
  if (path === 'themes/base.css') return 'fabric/style.css';
  if (path === 'assets/fabric.js' || path === 'assets/fabric.css') return `fabric/examples/boardgames/${path.slice(7)}`;
  if (path.startsWith('examples/')) return `fabric/${path}`;
  if (path.startsWith('assets/')) return `fabric/${path}`;
  const move = pathMoves.find(([prefix]) => path.startsWith(prefix));
  return move ? move[1] + path.slice(move[0].length) : path;
}

export function relocateManifest(input) {
  const manifest = structuredClone(input);
  if (!manifest?.strings || typeof manifest.strings !== 'object') throw new Error('The manifest must define strings.');
  for (const def of Object.values(manifest.strings)) {
    for (const key of ['data', 'schema']) if (typeof def[key] === 'string') def[key] = relocatePath(def[key]);
  }
  manifest.weaves = relocatePath(manifest.weaves || 'weaves/saved.yaml');
  const first = Object.hasOwn(manifest.strings, 'games') ? 'games' : Object.keys(manifest.strings)[0];
  manifest.fabric ??= { theme: 'index', ...(first ? { string: first } : {}) };
  manifest.publishing ??= { enabled: true, branch: 'main', workflow: 'knott-publish.yml' };
  if (first && manifest.strings[first].publish === undefined) manifest.strings[first].publish = { enabled: true, path: first };
  return manifest;
}

export function sameData(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameData(a[key], b[key]));
}
