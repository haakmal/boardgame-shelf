import { parseDocument, stringify as dump, visit, isAlias } from '../vendor/yaml.mjs';

const MAX_BYTES = 1024 * 1024;
const forbidden = new Set(['__proto__', 'prototype', 'constructor']);

/** Knott data is ordinary JSON-shaped values written as YAML 1.2. */
export function validateData(value, depth = 0) {
  if (depth > 32) throw new Error('Data is nested too deeply (maximum 32 levels).');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number' && Number.isFinite(value)) return;
  if (Array.isArray(value)) {
    for (const item of value) validateData(item, depth + 1);
    return;
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    for (const [key, item] of Object.entries(value)) {
      if (forbidden.has(key)) throw new Error(`The key "${key}" is reserved.`);
      validateData(item, depth + 1);
    }
    return;
  }
  throw new Error('Use text, finite numbers, booleans, lists, objects or null.');
}

export function parse(source) {
  if (typeof source !== 'string') throw new Error('YAML source must be text.');
  if (new TextEncoder().encode(source).length > MAX_BYTES) throw new Error('Knott accepts YAML files up to 1 MiB.');
  const document = parseDocument(source, { version: '1.2', schema: 'core', uniqueKeys: true, strict: true, merge: false, logLevel: 'silent' });
  if (document.errors.length) throw new Error(document.errors[0].message);
  if (document.warnings.length) throw new Error(document.warnings[0].message);
  if (document.directives.yaml.version !== '1.2') throw new Error('Knott uses YAML 1.2.');
  visit(document, (_key, node, path) => {
    if (isAlias(node)) throw new Error('YAML aliases are not supported; use explicit data.');
    if (path.length > 64) throw new Error('Data is nested too deeply.');
    if (node?.tag && !['tag:yaml.org,2002:str', 'tag:yaml.org,2002:bool', 'tag:yaml.org,2002:int', 'tag:yaml.org,2002:float', 'tag:yaml.org,2002:null', 'tag:yaml.org,2002:map', 'tag:yaml.org,2002:seq'].includes(node.tag)) throw new Error('Use YAML core values without custom tags.');
  });
  const value = document.toJS({ maxAliasCount: 0 });
  validateData(value);
  return value;
}

export function stringify(value) {
  validateData(value);
  return dump(value, { version: '1.2', schema: 'core', indent: 2, lineWidth: 100, aliasDuplicateObjects: false });
}
