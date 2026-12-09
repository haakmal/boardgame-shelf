import { parse as parseJS } from '../vendor/acorn.mjs';
import { parse } from './yaml.js';
import { sameData } from './layout.js';

export const isThemeSettings = path => /^fabric\/themes\/[a-z][a-z0-9_-]*\/settings\.js$/.test(path);
export const themeSettingsPath = manifest => {
  const path = `fabric/themes/${manifest.fabric?.theme || 'index'}/settings.js`;
  if (!isThemeSettings(path)) throw new Error('Invalid active theme folder.');
  return path;
};
export function parseManagedSource(path, source) {
  if (typeof source !== 'string') throw new Error('Expected source text.');
  if (!isThemeSettings(path)) return parse(source);
  // Parse as a module, never import or evaluate edited code.
  try { parseJS(source, {ecmaVersion: 'latest', sourceType: 'module'}); }
  catch (error) { throw new Error(`${path}: ${error.message}`); }
  return source;
}
export function assertConfigurationLayout(previous, next) {
  if (!next || typeof next !== 'object' || Array.isArray(next) || !next.strings || typeof next.strings !== 'object' || Array.isArray(next.strings)) throw new Error('knott.yaml must define a strings mapping.');
  if (!sameData(Object.keys(previous.strings).sort(), Object.keys(next.strings).sort()) || Object.entries(previous.strings).some(([key, def]) => !next.strings[key] || next.strings[key].data !== def.data || next.strings[key].schema !== def.schema) || (previous.weaves || 'fabric/weaves/saved.yaml') !== (next.weaves || 'fabric/weaves/saved.yaml')) throw new Error('Changing String registrations or managed file paths requires the existing Workbench controls or a separate migration.');
}
