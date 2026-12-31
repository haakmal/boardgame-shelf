import { assertVisibility, fieldVisible } from './visibility.js';
import { validateConditions } from './conditions.js?v=04.14.1';
import { validateData } from './yaml.js';
import { resolveContentURL, renderMarkdown } from './content.js?v=1.5.0-alpha.2';
import { STRUCTURED_TYPES, itemId, assertItemFormat, referenceSpecs, resolveInternalReference } from './structured-list.js';
import { isEntryOnly } from './routes.js';
import { FIELD_TYPES, hasFieldValue as present } from './field-values.js?v=04.14.1';

export { FIELD_TYPES } from './field-values.js?v=04.14.1';
export const isObject = value => value !== null && !Array.isArray(value) && typeof value === 'object';
export const validKey = value => typeof value === 'string' && /^[a-z][a-z0-9_-]*$/.test(value) && !['__proto__', 'prototype', 'constructor', 'id'].includes(value);

export function assertSchema(schema) {
  validateData(schema);
  if (!isObject(schema) || !Array.isArray(schema.fields)) throw new Error('A structure must contain a fields list.');
  const seen = new Set();
  for (const field of schema.fields) {
    if (!isObject(field) || !validKey(field.name)) throw new Error('Field keys must begin with a lowercase letter and use letters, digits, _ or -. The id key is reserved.');
    if (seen.has(field.name)) throw new Error(`Duplicate field key: ${field.name}.`);
    seen.add(field.name);
    if (!FIELD_TYPES.includes(field.type)) throw new Error(`${field.name}: unsupported field type ${field.type}.`);
    if (field.label !== undefined && typeof field.label !== 'string') throw new Error(`${field.name}: label must be text.`);
    if (field.description !== undefined && typeof field.description !== 'string') throw new Error(`${field.name}: help text must be text.`);
    if (field.required !== undefined && typeof field.required !== 'boolean') throw new Error(`${field.name}: required must be true or false.`);
    for (const bound of ['min', 'max']) if (field[bound] !== undefined && (typeof field[bound] !== 'number' || !Number.isFinite(field[bound]))) throw new Error(`${field.name}: ${bound} must be a number.`);
    if (field.min !== undefined && field.max !== undefined && field.min > field.max) throw new Error(`${field.name}: minimum cannot exceed maximum.`);
    if (field.type === 'select' && (!Array.isArray(field.options) || !field.options.length || field.options.some(option => typeof option !== 'string'))) throw new Error(`${field.name}: supply at least one text option.`);
    if (field.internalReferences !== undefined && (field.type !== 'markdown' || typeof field.internalReferences !== 'boolean')) throw new Error(`${field.name}: internalReferences is a Markdown option.`);
    if (field.type === 'structured-list') {
      if (!Array.isArray(field.fields) || !field.fields.length || field.fields.some(child=>!isObject(child)||!STRUCTURED_TYPES.includes(child.type)||child.visibleWhen!==undefined||child.lessThanOrEqualTo!==undefined||child.internalReferences!==undefined)) throw new Error(`${field.name}: supply scalar item Fields; nested lists, conditions and Markdown are not supported.`);
      assertSchema({fields:field.fields}); assertItemFormat(field);
    }
    if (field.type === 'list' && field.order !== undefined && !['manual','alphabetical'].includes(field.order)) throw new Error(`${field.name}: choose manual or alphabetical item order.`);
    if (field.type === 'reference' && !validKey(field.string)) throw new Error(`${field.name}: choose a reference string.`);
    if(field.additionalReferences!==undefined&&field.type!=='relation')throw Error(`${field.name}: additional Reference paths need a Relation.`);
    if (field.type === 'relation') {
      const validPath = path => typeof path==='string' && path.split('.').length<=2 && path.split('.').every(validKey);
      if (!validKey(field.string) || !validPath(field.reference)) throw new Error(`${field.name}: choose a source String and reference field.`);
      if(field.additionalReferences!==undefined&&(!Array.isArray(field.additionalReferences)||field.additionalReferences.length>31||!field.additionalReferences.every(validPath)||new Set([field.reference,...field.additionalReferences]).size!==1+field.additionalReferences.length))throw Error(`${field.name}: choose distinct additional Reference paths.`);
      if (field.required || Object.hasOwn(field,'default')) throw new Error(`${field.name}: a relation is computed and cannot have a required value or default.`);
      if (field.display !== undefined && typeof field.display !== 'string') throw new Error(`${field.name}: display must be a field key.`);
      if (field.order !== undefined && !['source','alphabetical'].includes(field.order)) throw new Error(`${field.name}: choose source or alphabetical order.`);
      for (const flag of ['perKnot','hideEmpty']) if (field[flag] !== undefined && typeof field[flag] !== 'boolean') throw new Error(`${field.name}: ${flag} must be true or false.`);
      validateConditions(field.filters || []);
    }
    if (field.type === 'reference') {
      if (field.display !== undefined && typeof field.display !== 'string') throw new Error(`${field.name}: display must be a field key.`);
      if (field.excludeSelf !== undefined && typeof field.excludeSelf !== 'boolean') throw new Error(`${field.name}: excludeSelf must be true or false.`);
      validateConditions(field.filters || []);
    }
    if (field.lessThanOrEqualTo !== undefined && typeof field.lessThanOrEqualTo !== 'string') throw new Error(`${field.name}: comparison must name another field.`);
    if (Object.hasOwn(field, 'default')) assertField(field, field.default, { defaults: true });
  }
  for (const field of schema.fields) if (field.lessThanOrEqualTo && !seen.has(field.lessThanOrEqualTo)) throw new Error(`${field.name}: comparison field does not exist.`);
  assertVisibility(schema);
  if (schema.presentation !== undefined) {
    if (!isObject(schema.presentation)) throw new Error('Presentation must be an object.');
    const { primary, secondary, detail, columns } = schema.presentation;
    if (schema.presentation.layouts !== undefined) {
      if (!isObject(schema.presentation.layouts)) throw new Error('Website layouts must be a theme mapping.');
      for (const [theme, layouts] of Object.entries(schema.presentation.layouts)) {
        if (!validKey(theme) || !isObject(layouts) || Object.entries(layouts).some(([kind,id])=>!['collection','knot'].includes(kind)||!validKey(id))) throw new Error('Invalid website layout assignment.');
      }
    }
    if (schema.fields.some(f=>f.type==='relation' && f.name===primary)) throw new Error('A computed relation cannot be the primary label.');
    if (primary !== undefined && (typeof primary !== 'string' || (primary !== 'id' && !seen.has(primary)))) throw new Error('The primary display field must be an existing field key or id.');
    if (secondary !== undefined) {
      if (!Array.isArray(secondary)) throw new Error('Secondary display fields must be a list of field keys.');
      const displayed = new Set();
      for (const key of secondary) {
        if (typeof key !== 'string' || (key !== 'id' && !seen.has(key))) throw new Error('Every secondary display field must be an existing field key or id.');
        if (displayed.has(key)) throw new Error(`Duplicate secondary display field: ${key}.`);
        displayed.add(key);
      }
    }
    if (columns !== undefined) {
      if (!Array.isArray(columns)) throw new Error('Workbench columns must be a list of field keys.');
      const displayed = new Set();
      for (const key of columns) {
        if (typeof key !== 'string' || (key !== 'id' && !seen.has(key))) throw new Error('Every Workbench column must be an existing field key or id.');
        if (displayed.has(key)) throw new Error(`Duplicate Workbench column: ${key}.`);
        displayed.add(key);
      }
    }
    if (detail !== undefined) {
      if (!Array.isArray(detail)) throw new Error('Detail display fields must be a list of field keys.');
      const displayed = new Set();
      for (const key of detail) {
        if (typeof key !== 'string' || (key !== 'id' && !seen.has(key))) throw new Error('Every detail display field must be an existing field key or id.');
        if (displayed.has(key)) throw new Error(`Duplicate detail display field: ${key}.`);
        displayed.add(key);
      }
    }
  }
  return schema;
}

export function assertField(field, value, { defaults = false, required = field.required } = {}) {
  const label = field.label || field.name;
  if (field.type==='relation') { if (value !== undefined) throw new Error(`${label} is computed; do not store a relation list in a knot.`); return; }
  if(field.type==='structured-list'&&value!=null&&!Array.isArray(value))throw new Error(`${label} must be a structured list.`);
  if (!present(value)) { if (required && !defaults) throw new Error(`${label} is required.`); return; }
  switch (field.type) {
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${label} must be a number.`);
      if (field.min !== undefined && value < field.min) throw new Error(`${label} must be at least ${field.min}.`);
      if (field.max !== undefined && value > field.max) throw new Error(`${label} must be at most ${field.max}.`);
      if (field.integer && !Number.isInteger(value)) throw new Error(`${label} must be a whole number.`);
      break;
    case 'boolean': if (typeof value !== 'boolean') throw new Error(`${label} must be true or false.`); break;
    case 'structured-list': {
      if (!Array.isArray(value)) throw new Error(`${label} must be a structured list.`);
      const ids=new Set(), keys=new Set(['id',...field.fields.map(f=>f.name)]);
      for(const item of value){
        if(!isObject(item)||!itemId(item.id)||ids.has(item.id)) throw new Error(`${label}: every item needs a unique stable lowercase ID.`);
        ids.add(item.id);
        if(Object.keys(item).some(key=>!keys.has(key))) throw new Error(`${label} (${item.id}): unknown item Field.`);
        for(const child of field.fields)try{assertField(child,item[child.name],{defaults:false});}catch(error){throw new Error(`${label} (${item.id}): ${error.message}`);}
      } break;
    }
    case 'list': if (!Array.isArray(value) || value.some(item => typeof item !== 'string')) throw new Error(`${label} must be a list of text values.`); break;
    case 'date': {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`${label} must use YYYY-MM-DD.`);
      const date = new Date(`${value}T00:00:00Z`);
      if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error(`${label} must be a valid calendar date.`);
      break;
    }
    case 'select': if (!field.options?.includes(value)) throw new Error(`${label} must match one of its options.`); break;
    case 'url':
    case 'image':
      if (!resolveContentURL(value, { image: field.type === 'image' })) throw new Error(`${label} must be an HTTP(S) URL or a safe project-relative path${field.type === 'url' ? ' (mailto links are also supported)' : ''}.`);
      break;
    default: if (typeof value !== 'string') throw new Error(`${label} must be text.`);
  }
}

export async function assertRecords(records, schema, getReference) {
  assertSchema(schema); validateData(records);
  if (!Array.isArray(records)) throw new Error('A string must be a list of knots.');
  const seen = new Set(), referenceCache = new Map(), specs=referenceSpecs(schema);
  for (const record of records) {
    if (!isObject(record) || typeof record.id !== 'string' || !record.id.trim()) throw new Error('Every knot needs a non-empty text id.');
    if (seen.has(record.id)) throw new Error(`Duplicate knot id: ${record.id}.`);
    seen.add(record.id);
    isEntryOnly(record);
    if (record.relationVisibility !== undefined && (!isObject(record.relationVisibility) || Object.entries(record.relationVisibility).some(([key,value])=>!validKey(key)||typeof value!=='boolean'))) throw new Error('Relation visibility must map field keys to true or false.');
    for (const field of schema.fields) {
      const value = record[field.name]; assertField(field, value, {required: field.required && fieldVisible(field, record, schema)});
      if(field.type==='markdown'&&field.internalReferences&&present(value))renderMarkdown(value,{resolveReference:token=>resolveInternalReference(token,schema,record),onMissingReference:token=>{throw new Error(`${record.id} / ${field.label||field.name}: unresolved internal reference [[${token}]].`);}});
      if (field.lessThanOrEqualTo && present(value) && present(record[field.lessThanOrEqualTo]) && value > record[field.lessThanOrEqualTo]) throw new Error(`${field.label || field.name} cannot exceed ${schema.fields.find(f => f.name === field.lessThanOrEqualTo)?.label || field.lessThanOrEqualTo}.`);
    }
    for(const spec of specs)for(const value of spec.values(record).filter(present)){
      const field=spec.field;
      if(!referenceCache.has(field.string))referenceCache.set(field.string,await getReference(field.string));
      if(!referenceCache.get(field.string)?.some(knot=>knot.id===value))throw new Error(`${spec.key.includes('.')?spec.key:(field.label||field.name)}: the referenced knot ${value} does not exist.`);
    }
  }
  return records;
}
