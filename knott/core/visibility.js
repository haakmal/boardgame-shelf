import { filterKnots, validateConditions } from './conditions.js?v=04.14.1';

/** Visibility is presentation, not deletion. Missing checkboxes look unchecked in both editors. */
export function fieldVisible(field, record, schema) {
  if (field.visibleWhen === undefined || field.visibleWhen.length === 0) return true;
  const values = {...record};
  for (const controller of schema.fields) {
    if (controller.type === 'boolean' && (values[controller.name] === undefined || values[controller.name] === null)) values[controller.name] = false;
  }
  return filterKnots([values], field.visibleWhen, {schema}).length === 1;
}

/** Reject missing, self-referential and circular dependencies before saving a schema. */
export function assertVisibility(schema) {
  const graph = new Map();
  for (const field of schema.fields) {
    if (field.visibleWhen === undefined) continue;
    validateConditions(field.visibleWhen, {fields:schema.fields.filter(item=>item.type!=='relation')});
    const dependencies = field.visibleWhen.map(rule => rule.field);
    if (dependencies.some(name => !schema.fields.some(item => item.name === name))) throw new Error(`${field.label || field.name}: visibility must use a field in this String.`);
    if (dependencies.includes(field.name)) throw new Error(`${field.label || field.name}: visibility cannot depend on itself.`);
    graph.set(field.name, dependencies);
  }
  const active = new Set(), visited = new Set();
  function visit(name) {
    if (active.has(name)) throw new Error(`Circular field visibility involving ${name}.`);
    if (visited.has(name)) return;
    active.add(name);
    for (const next of graph.get(name) || []) visit(next);
    active.delete(name); visited.add(name);
  }
  for (const name of graph.keys()) visit(name);
}
