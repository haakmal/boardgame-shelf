import { filterKnots, validateConditions } from './conditions.js?v=04.14.1';
import { fieldLabel } from './field-values.js?v=04.14.1';
import { knotHref } from './routes.js';
import { fieldVisible } from './visibility.js';

// A relation is a read-only inverse of an ordinary stored reference. A list
// is never added to a knot. Only an optional website-visibility override is.
export function assertRelationTarget(field, owner, sourceSchema) {
  const label = field.label || field.name;
  const reference = sourceSchema?.fields?.find(item => item.name === field.reference);
  if (!reference || reference.type !== 'reference' || reference.string !== owner) throw new Error(`${label}: choose a reference field in ${field.string} that points to ${owner}.`);
  if (field.display && field.display !== 'id' && !sourceSchema.fields.some(item => item.name === field.display && item.type !== 'relation')) throw new Error(`${label}: choose an existing display field.`);
  validateConditions(field.filters || [], {fields:sourceSchema.fields.filter(item=>item.type!=='relation')});
}
export async function assertRelationSchemas(names, getSchema) {
  const schemas = new Map();
  for (const name of names) schemas.set(name, await getSchema(name));
  for (const [name, schema] of schemas) for (const field of schema.fields.filter(item=>item.type==='relation')) {
    if (!schemas.has(field.string)) throw new Error(`${field.label || field.name}: unknown relation source ${field.string}.`);
    assertRelationTarget(field,name,schemas.get(field.string));
  }
}
export function showRelation(field, record, schema) {
  return fieldVisible(field,record,schema) && !(field.perKnot && record.relationVisibility?.[field.name] === false);
}
/** Map field -> stable knot ID -> list of {id,label,href}. Maps avoid object key collisions. */
export async function resolveRelations(store, owner, schema, {basePath='/', config, records}={}) {
  const result = new Map(), sources = new Map();
  for (const field of schema.fields.filter(item=>item.type==='relation')) {
    if (!sources.has(field.string)) sources.set(field.string, field.string===owner && records ? Promise.resolve([schema,records]) : Promise.all([store.schema(field.string),store.get(field.string)]));
    const [structure, related] = await sources.get(field.string);
    assertRelationTarget(field,owner,structure);
    config ||= await store.config();
    const display = field.display || structure.presentation?.primary || structure.fields.find(f=>f.type!=='relation')?.name || 'id';
    const byID = new Map();
    for (const record of filterKnots(related,field.filters||[],{schema:structure})) {
      const id = record[field.reference];
      if (typeof id !== 'string' || !id) continue;
      const items = byID.get(id) || [];
      items.push({id:record.id,label:fieldLabel(record[display],record.id),href:knotHref(config,field.string,record,{basePath})});
      byID.set(id,items);
    }
    if (field.order !== 'source') for (const items of byID.values()) items.sort((a,b)=>a.label.localeCompare(b.label)||a.id.localeCompare(b.id));
    result.set(field.name,byID);
  }
  return result;
}
