import { isObject, validKey } from './validation.js?v=1.5.0-alpha.2';

export const DEFAULT_THEMES = Object.freeze(['index', 'editorial', 'table']);

function assertThemeId(value) {
  if (!validKey(value)) throw new Error('Use a simple theme folder name.');
  return value;
}

/** A registry is optional; an explicitly empty list still retains the active theme. */
export function assertThemeList(value) {
  if (!Array.isArray(value)) throw new Error('Website themes must be a list of theme folder names.');
  const seen = new Set();
  for (const id of value) {
    assertThemeId(id);
    if (seen.has(id)) throw new Error(`Duplicate website theme: ${id}.`);
    seen.add(id);
  }
  return value;
}

/** Return fresh choices without changing the saved registry or active selection. */
export function themeIds(fabric = {}) {
  if (!isObject(fabric)) throw new Error('Website settings must be an object.');
  const ids = [...(fabric.themes === undefined ? DEFAULT_THEMES : assertThemeList(fabric.themes))];
  const current = assertThemeId(fabric.theme === undefined ? 'index' : fabric.theme);
  if (!ids.includes(current)) ids.push(current);
  return ids;
}

/** Verify existing theme files. Checking never registers, selects or saves a theme. */
export async function checkTheme(knott, id) {
  assertThemeId(id);
  if (typeof knott?.readFile !== 'function') throw new Error('Theme files cannot be checked.');
  const paths = ['index.html', 'knot.html', 'style.css'].map(file => `fabric/themes/${id}/${file}`);
  const results = await Promise.allSettled(paths.map(path => Promise.resolve().then(() => knott.readFile(path, {fresh: true, optional: true}))));
  const problems = results.flatMap((result, index) => {
    const path = paths[index];
    if (result.status === 'rejected') {
      const detail = result.reason?.message || String(result.reason);
      return [detail.startsWith(`${path}:`) ? detail : `${path}: ${detail}`];
    }
    return typeof result.value === 'string' ? [] : [`${path}: file is missing.`];
  });
  if (problems.length) throw new Error(`Theme “${id}” is unavailable. ${problems.join(' ')}`);
  return id;
}
