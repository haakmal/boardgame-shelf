/** Shared Input configuration and explicit page values. No DOM or data writes. */
import { assertField, assertSchema, validKey } from '../../knott/core/validation.js?v=1.5.0-alpha.2';
import { fieldDefaults } from '../../knott/core/field-values.js?v=04.14.1';
import { validateData } from '../../knott/core/yaml.js';
import { filterKnots } from '../../knott/core/conditions.js?v=04.14.1';
import { assertRelationTarget, relationReferenceSpecs, relationOwnerIds } from '../../knott/core/relations.js?v=1.5.0-alpha.2';
import { fieldLabel } from '../../knott/core/field-values.js?v=04.14.1';

const controls = new Set(['form', 'button', 'number', 'textarea', 'toggle']);
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const safeName = value => typeof value === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(value)
  && !['__proto__', 'constructor', 'prototype'].includes(value);

export const inputControl = config => config.control || 'form';
export const inputMode = config => config.mode || (['number', 'textarea', 'toggle'].includes(inputControl(config)) ? 'update' : 'create');

function binding(value) {
  if (!plain(value)) return null;
  const keys = Object.keys(value);
  if (keys.length === 1 && keys[0] === 'context' && safeName(value.context)) return 'context';
  if (keys.length === 1 && keys[0] === 'preset' && value.preset === 'today') return 'today';
  throw new Error('Use a fixed value, a named page value, or the Today preset.');
}

export function normaliseInputContext(context = {}) {
  if (!plain(context)) throw new Error('Page values must be a plain object.');
  for (const key of Reflect.ownKeys(context)) {
    if (!safeName(key) || !Object.hasOwn(Object.getOwnPropertyDescriptor(context, key), 'value')) throw new Error('Use simple named data values for page context.');
  }
  validateData(context);
  return structuredClone(context);
}

export function inputContextKeys(config) {
  if (inputMode(config) === 'update') return config.targetContext ? [config.targetContext] : [];
  return [...new Set(Object.values(config.values || {}).filter(value => plain(value) && typeof value.context === 'string').map(value => value.context))];
}

export function inputField(config, schema) {
  const control = inputControl(config);
  if (control === 'form' || (control === 'button' && inputMode(config) === 'create')) return null;
  if (!Array.isArray(config.fields) || config.fields.length !== 1) throw new Error('Choose one field for this Input control.');
  const field = schema.fields.find(item => item.name === config.fields[0]);
  if (!field) throw new Error(`Input field not found: ${config.fields[0]}.`);
  const allowed = control === 'textarea' ? ['text', 'textarea', 'markdown'] : control === 'toggle' ? ['boolean'] : ['number'];
  if (!allowed.includes(field.type)) throw new Error(`${field.label || field.name}: this control needs a ${allowed.join(' / ')} field.`);
  return field;
}

// A deliberately narrow contextual input: one optional Structured list with one
// required Reference item, populated by a saved inverse Relation on a Reference.
// No new schema type, executable expression, write, or implicit traversal.
export function relatedSelectionFields(schema, rule) {
  const field = schema.fields.find(f => f.name === rule.field);
  const via = schema.fields.find(f => f.name === rule.via);
  const item = field?.fields?.[0];
  if (field?.type !== 'structured-list' || field.fields.length !== 1 || item?.type !== 'reference' || item.required !== true || field.required || field.visibleWhen?.length || (field.default !== undefined && (!Array.isArray(field.default) || field.default.length))) throw Error('Related selection needs an optional Structured list with one required Reference item and no nonempty default or visibility rule.');
  if (via?.type !== 'reference') throw Error('Related selection needs a controlling Reference Field.');
  return {field, via, item};
}
export function relatedSelectionRelation(schema, rule, ownerSchema) {
  const {via,item} = relatedSelectionFields(schema, rule);
  const relation = ownerSchema.fields.find(f => f.name === rule.relation);
  if (relation?.type !== 'relation' || relation.string !== item.string) throw Error('Choose a Relation on the controlling Reference that targets the list item String.');
  return relation;
}
export async function loadRelatedSelection(client, schema, config) {
  const rule = config.relatedSelection;
  const {via,item} = relatedSelectionFields(schema,rule);
  const ownerSchema = await client.schema(via.string);
  const relation = relatedSelectionRelation(schema,rule,ownerSchema);
  const [owners, targets, targetSchema] = await Promise.all([client.get(via.string),client.get(item.string),client.schema(item.string)]);
  assertRelationTarget(relation,via.string,targetSchema);
  const specs=relationReferenceSpecs(relation,via.string,targetSchema);
  const eligible = filterKnots(filterKnots(targets,relation.filters || [],{schema:targetSchema}),item.filters || [],{schema:targetSchema});
  const labelKey = item.display || relation.display || targetSchema.presentation?.primary || targetSchema.fields.find(f=>f.type!=='relation')?.name || 'id';
  const ownerIds = new Set(filterKnots(owners,via.filters || [],{schema:ownerSchema}).map(r=>r.id));
  return owner => {
    if (!owner) return [];
    if (!ownerIds.has(owner)) throw Error('The controlling Reference is unavailable. Choose an eligible record or refresh choices.');
    const choices=eligible.filter(r=>relationOwnerIds(specs,r).includes(owner) && !(via.string===item.string && r.id===owner)).map(r=>({value:r.id,label:fieldLabel(r[labelKey],r.id)}));
    if(relation.order!=='source')choices.sort((a,b)=>a.label.localeCompare(b.label)||a.value.localeCompare(b.value));
    return choices;
  };
}
export function relatedSelectionValue(schema, rule, ids, options) {
  const {item}=relatedSelectionFields(schema,rule), allowed=new Set(options.map(o=>o.value));
  if(!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(id=>!allowed.has(id)))throw Error('A selected related Knot is no longer eligible. Refresh choices and review the selection.');
  return ids.map((id,index)=>({id:`item-${index+1}`,[item.name]:id}));
}

export function validateInputWeave(config, schema) {
  const control = inputControl(config), mode = inputMode(config);
  if (!controls.has(control) || (config.control !== undefined && !controls.has(config.control))) throw new Error('Choose a valid Input control.');
  if (!['create', 'update'].includes(mode) || (config.mode !== undefined && !['create', 'update'].includes(config.mode))) throw new Error('Input action must be create or update.');
  if (['number', 'textarea', 'toggle'].includes(control) && mode !== 'update') throw new Error('This Input control updates an existing knot.');
  if (config.targetId !== undefined && (typeof config.targetId !== 'string' || !config.targetId.trim())) throw new Error('Choose a valid knot ID for this input.');
  if (config.targetContext !== undefined && !safeName(config.targetContext)) throw new Error('Use a simple name for the entry’s page value.');
  if (mode === 'update' && config.targetId !== undefined && config.targetContext !== undefined) throw new Error('Choose a fixed entry or a page value, not both.');
  const buttonCreate = control === 'button' && mode === 'create';
  if (config.fields !== undefined && (!Array.isArray(config.fields) || (!config.fields.length && !buttonCreate) || config.fields.some(name => typeof name !== 'string' || !name))) throw new Error('Choose at least one input field.');
  if (config.fields && new Set(config.fields).size !== config.fields.length) throw new Error('Choose each input field only once.');
  if (control === 'button' && mode === 'update' && config.step !== undefined && (typeof config.step !== 'number' || !Number.isFinite(config.step) || config.step === 0)) throw new Error('Adjustment must be a finite number other than zero.');
  if (mode === 'create' && config.values !== undefined) {
    if (!plain(config.values)) throw new Error('Input values must be a field mapping.');
    validateData(config.values);
    for (const [key, value] of Object.entries(config.values)) {
      if (!validKey(key) || ['slug', 'entryOnly'].includes(key)) throw new Error(`Choose a schema field for the supplied value: ${key}.`);
      binding(value);
    }
  }
  if (config.relatedSelection !== undefined) {
    const rule = config.relatedSelection;
    if (control !== 'form' || mode !== 'create' || !plain(rule) || Object.keys(rule).some(k=>!['field','via','relation','initial'].includes(k)) || ![rule.field,rule.via,rule.relation].every(validKey) || (rule.initial!==undefined&&!['none','all'].includes(rule.initial))) throw Error('Related selection requires a create Form and valid Field, Reference and Relation keys.');
    if (Object.hasOwn(config.values || {},rule.field) || config.fields?.includes(rule.field)) throw Error('A related selection must not also be supplied or shown as an ordinary Input Field.');
  }
  if (!schema) return config;
  assertSchema(schema);
  const fields = new Map(schema.fields.filter(field=>field.type!=='relation').map(field => [field.name, field]));
  const selected = new Set(buttonCreate ? [] : config.fields || [...fields.values()].filter(field=>field.type!=='structured-list').map(field=>field.name));
  if (!buttonCreate && !selected.size) throw new Error('This String needs at least one field for an input form.');
  for (const name of selected) {if (!fields.has(name)) throw new Error(`Input field not found: ${name}.`);if(fields.get(name).type==='structured-list')throw new Error(`${name}: edit Structured lists in Workbench or use a supplied value.`);}
  if (config.relatedSelection) {
    const {via}=relatedSelectionFields(schema,config.relatedSelection);
    if(!selected.has(via.name)&&!Object.hasOwn(config.values||{},via.name)&&!via.default) throw Error('Show or supply the controlling Reference Field.');
  }
  inputField(config, schema);
  if (mode === 'create') {
    for (const [name, value] of Object.entries(config.values || {})) {
      const field = fields.get(name);
      if (!field) throw new Error(`Input field not found: ${name}.`);
      const kind = binding(value);
      if (kind === 'today' && field.type !== 'date') throw new Error(`${field.label || name}: Today needs a date field.`);
      if (!kind) assertField(field, value, {required: field.required && !field.visibleWhen?.length});
    }
    for (const field of fields.values()) {
      if (!field.required || field.visibleWhen?.length || selected.has(field.name) || Object.hasOwn(config.values || {}, field.name)) continue;
      try { assertField(field, field.default); }
      catch { throw new Error(`${buttonCreate ? 'Supply' : 'Include'} ${field.label || field.name}: it is required and has no valid default.`); }
    }
  }
  return config;
}

export function resolveInputValues(config, schema, context = {}, {now = new Date()} = {}) {
  validateInputWeave(config, schema);
  const supplied = normaliseInputContext(context);
  if (inputMode(config) !== 'create') return {};
  const result = fieldDefaults(schema);
  for (const [name, value] of Object.entries(config.values || {})) {
    const kind = binding(value);
    let resolved = value;
    if (kind === 'context') {
      if (!Object.hasOwn(supplied, value.context) || supplied[value.context] === undefined) throw new Error(`Provide the page value “${value.context}” for ${name}.`);
      resolved = supplied[value.context];
    } else if (kind === 'today') {
      if (!Number.isFinite(now.getTime())) throw new Error('Today requires a valid local date.');
      resolved = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    }
    const field = schema.fields.find(field => field.name === name);
    assertField(field, resolved, {required: field.required && !field.visibleWhen?.length});
    result[name] = structuredClone(resolved);
  }
  return result;
}

export function resolveInputTarget(config, context = {}) {
  if (inputMode(config) !== 'update') return null;
  if (config.targetId !== undefined && config.targetContext !== undefined) throw new Error('Choose a fixed entry or a page value, not both.');
  const values = normaliseInputContext(context);
  const target = config.targetContext ? values[config.targetContext] : config.targetId;
  if (config.targetContext && !Object.hasOwn(values, config.targetContext)) throw new Error(`Provide the page value “${config.targetContext}” for this entry.`);
  if (target === undefined) return null;
  if (typeof target !== 'string' || !target.trim()) throw new Error('The entry’s page value must be a knot ID.');
  return target;
}
