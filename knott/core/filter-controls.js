/** Filter Weaves turn visitor values into the existing Thread condition vocabulary. */
import { validateConditions } from './conditions.js?v=04.14.1';

export const FILTER_WEAVE = 'filter-controls';
const text = ['text', 'textarea', 'markdown'];
const choices = ['text', 'select', 'list', 'reference'];
export const filterKinds = Object.freeze({
  search: {label:'Search', types:text},
  select: {label:'Single selection', types:choices},
  multiselect: {label:'Multiple selection', types:choices},
  number: {label:'Exact number', types:['number']},
  minimum: {label:'Minimum value', types:['number']},
  maximum: {label:'Maximum value', types:['number']},
  'number-range': {label:'Numeric range', types:['number']},
  'range-contains': {label:'Value within range', types:['number']},
  'date-range': {label:'Date range', types:['date']},
  toggle: {label:'Toggle', types:['boolean']}
});
const own = (o,k) => Object.hasOwn(o,k);
const identifier = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value) && !['constructor','prototype','__proto__'].includes(value);
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const blank = v => v === undefined || v === null || v === '';
export function filterFields(schema, kind) {
  const types = own(filterKinds, kind) ? filterKinds[kind].types : [];
  return (schema?.fields || []).filter(field => types.includes(field.type));
}
export function validateFilterControls(config, schema) {
  if (!identifier(config.thread)) throw new Error('Give this Filter a valid Thread name (letters, numbers, hyphens or underscores).');
  if (!Array.isArray(config.controls) || !config.controls.length) throw new Error('Add at least one filter control.');
  const ids = new Set();
  for (const control of config.controls) {
    if (!object(control) || !identifier(control.id) || ids.has(control.id)) throw new Error('Filter controls need unique IDs.');
    ids.add(control.id);
    if (!own(filterKinds, control.kind)) throw new Error('Choose a supported filter control.');
    if (typeof control.label !== 'string' || !control.label.trim()) throw new Error('Give each filter control a label.');
    const fields = control.kind === 'range-contains' ? [control.minField, control.maxField] : [control.field];
    if (fields.some(f => typeof f !== 'string' || !f) || (fields.length === 2 && fields[0] === fields[1])) throw new Error(`${control.label}: choose ${fields.length === 2 ? 'two different fields' : 'a field'}.`);
    if (schema && fields.some(f => !filterFields(schema, control.kind).some(field => field.name === f))) throw new Error(`${control.label}: choose compatible existing fields.`);
    if (control.kind === 'toggle' && own(control,'match') && typeof control.match !== 'boolean') throw new Error(`${control.label}: toggle match must be Yes or No.`);
  }
  if (config.filters !== undefined && !Array.isArray(config.filters)) throw new Error('Conditions must be a list.');
  validateConditions(config.filters || [], schema, {allowContext:true});
  return config;
}
export function initialFilterControl(schema, kind, id) {
  const fields = filterFields(schema,kind);
  return {id, kind, label: kind === 'range-contains' ? 'Value within range' : fields[0]?.label || fields[0]?.name || filterKinds[kind].label,
    ...(kind === 'range-contains' ? {minField:fields[0]?.name || '',maxField:fields[1]?.name || ''} : {field:fields[0]?.name || ''})};
}
export function resolveFixedFilters(config, schema, context = {}) {
  validateConditions(config.filters || [], schema, {allowContext:true,resolve:true,context});
  return (config.filters || []).map(rule => ['empty','filled'].includes(rule.operator) ? {field:rule.field,operator:rule.operator} :
    {field:rule.field,operator:rule.operator,value:own(rule,'context') ? context[rule.context] : rule.value});
}
export function filterOptions(control, schema, records) {
  const field = filterFields(schema,control.kind).find(f => f.name === control.field);
  if (!field || !['select','multiselect'].includes(control.kind)) return [];
  const values = new Map();
  // Preserve schema labels when supplied, but only offer values actually present.
  const labels = new Map((field.options || []).map(v=>typeof v==='object'?[v.value,v.label ?? v.value]:[v,v]));
  for (const record of records) {
    if (!own(record,field.name)) continue;
    for (const value of Array.isArray(record[field.name]) ? record[field.name] : [record[field.name]]) {
      if (typeof value !== 'string' || !value) continue;
      const key = field.type === 'list' ? value.toLocaleLowerCase() : value;
      if (!values.has(key)) values.set(key,{value,label:String(labels.get(value) ?? value)});
    }
  }
  return [...values.values()].sort((a,b)=>a.label.localeCompare(b.label) || a.value.localeCompare(b.value));
}
export function compileFilterControls(config, schema, values = {}, context = {}) {
  validateFilterControls(config,schema);
  const rules = resolveFixedFilters(config,schema,context);
  const numeric = (value,label) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${label}: enter a valid number.`);
    return value;
  };
  for (const c of config.controls) {
    const v = own(values,c.id) ? values[c.id] : undefined;
    const rule = (field,operator,value) => ({field,operator,value});
    const add = (field,operator,value) => rules.push(rule(field,operator,value));
    if (c.kind === 'toggle') { if (v === true) add(c.field,'eq',c.match ?? true); else if (!blank(v) && v!==false) throw new Error(`${c.label}: use a toggle.`); continue; }
    if (blank(v) || (Array.isArray(v) && !v.length)) continue;
    if (c.kind === 'search') { if(typeof v!=='string')throw new Error(`${c.label}: enter text.`); if(v.trim())add(c.field,'contains',v.trim()); }
    else if (['select','multiselect'].includes(c.kind)) {
      const field = filterFields(schema,c.kind).find(f=>f.name===c.field);
      const selected = c.kind === 'select' ? [v] : v;
      if(!Array.isArray(selected)||selected.some(x=>typeof x!=='string'||!x))throw new Error(`${c.label}: choose a value.`);
      const options = [...new Set(selected)].map(x=>rule(c.field,field?.type==='list'?'contains':'eq',x));
      if(options.length===1)rules.push(options[0]);else if(options.length)rules.push({any:options});
    } else if (c.kind === 'range-contains') {
      const n=numeric(v,c.label); add(c.minField,'lte',n);add(c.maxField,'gte',n);
    } else if (['number-range','date-range'].includes(c.kind)) {
      if(!object(v))throw new Error(`${c.label}: enter a range.`);
      const bound = x => c.kind==='number-range' ? numeric(x,c.label) : x;
      const min=blank(v.min)?null:bound(v.min),max=blank(v.max)?null:bound(v.max);
      if(min!==null&&max!==null&&min>max)throw new Error(`${c.label}: the lower bound must not exceed the upper bound.`);
      if(min!==null)add(c.field,'gte',min);if(max!==null)add(c.field,'lte',max);
    } else add(c.field,({number:'eq',minimum:'gte',maximum:'lte'})[c.kind],numeric(v,c.label));
  }
  validateConditions(rules.flatMap(r=>own(r,'any')?r.any:[r]),schema);
  return rules;
}
