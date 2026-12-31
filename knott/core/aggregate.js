/** Read-only statistical operations. No rendering, persistence or client state. */
import { assertRelationTarget, relationReferenceSpecs, relationOwnerIds } from './relations.js?v=1.5.0-alpha.2';
import { select, filterKnots } from './conditions.js?v=04.14.1';
import { assertField } from './validation.js?v=1.5.0-alpha.2';
import { fieldLabel } from './field-values.js?v=04.14.1';

export const aggregateOperations = Object.freeze(['count','distinct','sum','mean','median','min','max']);
export const aggregateIntervals = Object.freeze(['day','week','month','quarter','year']);
const numeric = new Set(['sum','mean','median','min','max']);
const scalar = new Set(['text','select','number','boolean','date','reference']);
const own = (record, key) => Object.hasOwn(record,key) ? record[key] : undefined;
const missing = value => value === null || value === undefined || value === '';
const orderings = new Set(['group-asc','group-desc','value-asc','value-desc']);
const cmp = (a,b) => a === b ? 0 : a < b ? -1 : 1;
const plain = value => value && typeof value === 'object' && !Array.isArray(value);

function fieldsFor(schema) {
  if (!Array.isArray(schema?.fields)) throw new Error('Aggregation needs a source schema.');
  const fields = new Map(schema.fields.map(f=>[f.name,f]));
  fields.set('id',{name:'id',type:'text'});
  if (!fields.has('slug')) fields.set('slug',{name:'slug',type:'text'});
  return fields;
}

/** Validate before fetching related data or performing any calculation. */
export function validateAggregate(config,schema,relatedSchema) {
  if(config?.relation!==undefined) return validateRelatedAggregate(config,schema,relatedSchema);
  if(config?.relationMode!==undefined) throw Error('Choose a Relation for relational aggregation.');
  if (!plain(config) || !aggregateOperations.includes(config.operation)) throw new Error('Choose an aggregation operation.');
  const fields = fieldsFor(schema);
  const group = config.groupBy === undefined ? null : fields.get(config.groupBy);
  if (config.groupBy !== undefined && (!group || (!scalar.has(group.type) && group.type !== 'list'))) throw new Error('Choose a groupable Field.');
  if (config.interval !== undefined && (!aggregateIntervals.includes(config.interval) || group?.type !== 'date')) throw new Error('Choose a calendar interval for a Date grouping Field.');
  const measure = config.field === undefined ? null : fields.get(config.field);
  if (config.operation === 'count' && config.field !== undefined) throw new Error('Count records does not use a measure Field.');
  if (numeric.has(config.operation) && measure?.type !== 'number') throw new Error('Choose a Number Field for this operation.');
  if (config.operation === 'distinct' && (!measure || !scalar.has(measure.type))) throw new Error('Choose a scalar Field for distinct count.');
  if (config.order !== undefined && !orderings.has(config.order)) throw new Error('Choose a valid aggregate ordering.');
  if (config.selectedIds !== undefined && (!Array.isArray(config.selectedIds) || config.selectedIds.some(id=>typeof id !== 'string' || !id))) throw new Error('Selected knots must be a list of IDs.');
  return {group,measure};
}

// Missing values are not zeros. Malformed nonempty values fail explicitly.
function readValue(record,field) {
  const value = own(record,field.name);
  if (missing(value)) return null;
  try { assertField(field,value,{required:false}); }
  catch (error) { throw new Error(`Knot ${record.id ?? '(unknown)'}: ${error.message}`); }
  return value;
}

// Calendar dates are UTC date-only values, not local timestamps. Weeks begin Monday.
function calendarKey(value,interval) {
  if (!interval || interval==='day') return value;
  const year=value.slice(0,4), month=Number(value.slice(5,7));
  if(interval==='year')return `${year}-01-01`;
  if(interval==='quarter')return `${year}-${String(Math.floor((month-1)/3)*3+1).padStart(2,'0')}-01`;
  if(interval==='month')return `${value.slice(0,7)}-01`;
  const date=new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));
  if(date.getUTCFullYear()<0)throw Error('Week begins outside the supported calendar range.');
  return date.toISOString().slice(0,10);
}
function calendarLabel(key,interval) {
  if(interval==='year')return key.slice(0,4);
  if(interval==='quarter')return `${key.slice(0,4)} Q${Math.ceil(Number(key.slice(5,7))/3)}`;
  if(interval==='month')return key.slice(0,7);
  if(interval==='week')return `Week of ${key}`;
  return key;
}
function groupsFor(record,field,interval) {
  if (!field) return [null];
  const value = readValue(record,field);
  if (value === null) return [];
  // A list group counts a record once in each distinct nonempty category.
  if(field.type==='date')return [calendarKey(value,interval)];
  return field.type === 'list' ? [...new Set(value.filter(v=>!missing(v)))] : [value];
}

// Compensated summation reduces loss of small values. A scaled calculation
// avoids intermediate overflow for large cancelling values and means.
function total(values,mean = false) {
  if (!values.length) return mean ? null : 0;
  function sumAt(scale) {
    let sum = 0, correction = 0;
    for (const value of values) {
      const x = value / scale, next = sum + x;
      correction += Math.abs(sum) >= Math.abs(x) ? (sum-next)+x : (x-next)+sum;
      sum = next;
    }
    return ((sum+correction)/(mean?values.length:1))*scale;
  }
  let result = sumAt(1);
  if (!Number.isFinite(result)) {
    let scale = 0;
    for (const value of values) scale = Math.max(scale,Math.abs(value));
    result = sumAt(scale || 1);
  }
  if (!Number.isFinite(result)) throw new RangeError('Aggregate result exceeds the supported numeric range.');
  return result === 0 ? 0 : result;
}

function calculate(operation,bucket) {
  const values = bucket.values;
  if (operation === 'count') return bucket.recordCount;
  if (operation === 'distinct') return new Set(values).size;
  if (operation === 'sum') return total(values);
  if (!values.length) return null;
  if (operation === 'mean') return total(values,true);
  if (operation === 'median') {
    const sorted = [...values].sort(cmp), mid = Math.floor(sorted.length/2);
    return sorted.length%2 ? sorted[mid] : total([sorted[mid-1],sorted[mid]],true);
  }
  return values.reduce((a,b)=>operation==='min'?Math.min(a,b):Math.max(a,b));
}

/** Stable, typed results; labels never determine grouping identity.
 * `referenceLabels` is a Map keyed by the actual referenced Knot ID.
 * Grouped list rows overlap; their counts are not parts of a whole.
 */
export function aggregateKnots(config,knots,{schema,context={},referenceLabels=new Map()}={}) {
  if(config?.relation!==undefined) throw Error('Use aggregateRelatedKnots for a relational calculation.');
  const {group,measure} = validateAggregate(config,schema);
  if (!Array.isArray(knots)) throw new Error('Aggregation needs a list of Knots.');
  const matches = select(knots,config,{schema,context});
  const buckets = new Map();
  const bucket = key => {
    if (!buckets.has(key)) buckets.set(key,{recordCount:0,values:[],missingCount:0});
    return buckets.get(key);
  };
  if (!group) bucket(null);
  let excludedGroupCount=0, missingMeasureCount=0, membershipCount=0;
  for (const record of matches) {
    const keys = groupsFor(record,group,config.interval);
    const value = measure ? readValue(record,measure) : null;
    if (measure && value===null) missingMeasureCount++;
    if (!keys.length) excludedGroupCount++;
    membershipCount+=keys.length;
    for (const key of keys) {
      const entry = bucket(key);
      entry.recordCount++;
      if (measure) {
        if (value===null) entry.missingCount++;
        else entry.values.push(value);
      }
    }
  }
  const rows = [...buckets].map(([key,b])=>({
    key,
    label: !group ? 'Total' : group.type==='reference' ? referenceLabels.get(key) ?? String(key) : group.type==='boolean' ? (key?'Yes':'No') : group.type==='date' ? calendarLabel(key,config.interval) : String(key),
    value: calculate(config.operation,b), recordCount:b.recordCount,
    validCount:measure?b.values.length:b.recordCount, missingCount:b.missingCount
  }));
  const ordering=config.order??'group-asc';
  rows.sort((a,b)=>{
    if (ordering.startsWith('value')) {
      if (a.value===null || b.value===null) {
        if (a.value!==b.value) return a.value===null?1:-1;
      } else if (a.value!==b.value) return cmp(a.value,b.value)*(ordering==='value-desc'?-1:1);
    }
    return cmp(a.key,b.key)*(ordering==='group-desc'?-1:1);
  });
  return {operation:config.operation,groupBy:group?.name??null,groupType:group?.type??null,field:measure?.name??null,
    ...(group?.type==='date'?{interval:config.interval??'day'}:{}),
    inputCount:knots.length,matchingCount:matches.length,excludedGroupCount,missingMeasureCount,membershipCount,
    overlappingGroups:group?.type==='list',rows};
}

/** Read a String through the existing client; one fetch per related String.
 * No writes, no subscriptions. A future Weave adapter owns reactive state.
 */
export async function runAggregate(knott,config,{context={}}={}) {
  if (typeof config?.source !== 'string' || !config.source.trim()) throw new Error('Choose a source String.');
  const [schema,knots] = await Promise.all([knott.schema(config.source),knott.get(config.source)]);
  if(config.relation!==undefined){const related=await loadAggregateRelation(knott,config,schema,knots);return aggregateRelatedKnots(config,knots,{schema,context,...related});}
  const labels=await aggregateReferenceLabels(knott,config,schema,knots);
  return aggregateKnots(config,knots,{schema,context,referenceLabels:labels});
}

export async function aggregateReferenceLabels(knott,config,schema,knots) {
  const {group} = validateAggregate(config,schema);
  const labels=new Map();
  if (group?.type==='reference') {
    const [target,records] = group.string===config.source ? [schema,knots] : await Promise.all([knott.schema(group.string),knott.get(group.string)]);
    const display=group.display||target.presentation?.primary||target.fields.find(f=>f.type!=='relation')?.name||'id';
    for (const record of records) labels.set(record.id,fieldLabel(own(record,display),record.id));
  }
  return labels;
}

/** A named inverse Relation is the join contract. No stored calculated Fields. */
function validateRelatedAggregate(config,schema,relatedSchema) {
  if(!plain(config)||!aggregateOperations.includes(config.operation))throw Error('Choose an aggregation operation.');
  const relation=fieldsFor(schema).get(config.relation);
  if(relation?.type!=='relation')throw Error('Choose an existing Relation Field.');
  if(config.groupBy!==undefined||config.interval!==undefined)throw Error('Relational aggregation groups by source Knot or coverage.');
  const mode=config.relationMode??'records';
  if(!['records','coverage'].includes(mode))throw Error('Choose a relational grouping.');
  if(mode==='coverage'&&config.operation!=='count')throw Error('Coverage counts source Knots.');
  if(config.operation==='count'?config.field!==undefined:typeof config.field!=='string'||!config.field)throw Error(config.operation==='count'?'Count records does not use a measure Field.':'Choose a related measure Field.');
  if(config.order!==undefined&&!orderings.has(config.order))throw Error('Choose a valid aggregate ordering.');
  if(config.selectedIds!==undefined&&(!Array.isArray(config.selectedIds)||config.selectedIds.some(id=>typeof id!=='string'||!id)))throw Error('Selected knots must be a list of IDs.');
  let measure=null;
  if(relatedSchema){assertRelationTarget(relation,config.source,relatedSchema);measure=validateAggregate({operation:config.operation,...(config.field!==undefined?{field:config.field}:{})},relatedSchema).measure;}
  return {relation,measure,group:{name:mode==='coverage'?'coverage':'id',type:'text'},mode};
}
export async function loadAggregateRelation(knott,config,schema,fullSource){
  const {relation}=validateRelatedAggregate(config,schema);
  const [relatedSchema,relatedKnots]=relation.string===config.source&&Array.isArray(fullSource)?[schema,fullSource]:await Promise.all([knott.schema(relation.string),knott.get(relation.string)]);
  validateRelatedAggregate(config,schema,relatedSchema);
  return {relatedSchema,relatedKnots};
}
/** Left join via a declared inverse reference. Owner filters and Thread selection
 * apply only to owners; the Relation's fixed conditions apply to child records. */
export function aggregateRelatedKnots(config,knots,{schema,relatedSchema,relatedKnots,context={}}={}){
  if(!relatedSchema||!Array.isArray(relatedKnots))throw Error('Relational aggregation needs its related String.');
  const {relation,measure,mode,group}=validateRelatedAggregate(config,schema,relatedSchema);
  const matches=select(knots,config,{schema,context});
  const owners=new Map(matches.map(record=>[record.id,{record,recordCount:0,values:[],missingCount:0}]));
  let relatedCount=0,missingMeasureCount=0,relatedMembershipCount=0;
  const specs=relationReferenceSpecs(relation,config.source,relatedSchema);
  for(const child of filterKnots(relatedKnots,relation.filters||[],{schema:relatedSchema})){
    const ids=relationOwnerIds(specs,child).filter(id=>owners.has(id));if(!ids.length)continue;
    relatedCount++;relatedMembershipCount+=ids.length;const value=measure?readValue(child,measure):null;
    if(measure&&value===null)missingMeasureCount++;
    for(const id of ids){const b=owners.get(id);b.recordCount++;if(measure){if(value===null)b.missingCount++;else b.values.push(value);}}
  }
  const display=schema.presentation?.primary||schema.fields.find(f=>f.type!=='relation')?.name||'id';
  let rows;
  if(mode==='coverage'){
    const withRelated=[...owners.values()].filter(b=>b.recordCount>0).length;
    rows=[['with-related','With related records',withRelated],['without-related','Without related records',owners.size-withRelated]].map(([key,label,value])=>({key,label,value,recordCount:value,validCount:value,missingCount:0}));
  }else rows=[...owners].map(([key,b])=>({key,label:fieldLabel(own(b.record,display),key),value:calculate(config.operation,b),recordCount:b.recordCount,validCount:measure?b.values.length:b.recordCount,missingCount:b.missingCount}));
  const ordering=config.order??'group-asc';
  rows.sort((a,b)=>{if(ordering.startsWith('value')){if(a.value===null||b.value===null){if(a.value!==b.value)return a.value===null?1:-1;}else if(a.value!==b.value)return cmp(a.value,b.value)*(ordering==='value-desc'?-1:1);}return cmp(a.key,b.key)*(ordering==='group-desc'?-1:1);});
  return {operation:config.operation,groupBy:group.name,groupType:group.type,field:measure?.name??null,relation:relation.name,relatedString:relation.string,relationMode:mode,relatedCount,relatedMembershipCount,inputCount:knots.length,matchingCount:matches.length,excludedGroupCount:0,missingMeasureCount,membershipCount:matches.length,overlappingGroups:mode==='records'&&relatedMembershipCount>relatedCount,rows};
}
/** Calculated values keyed by source Knot ID, suitable for read-only theme sorting. */
export function relatedValues(result){if(result?.relationMode!=='records')throw Error('Choose a per-Knot relational result.');return new Map(result.rows.map(row=>[row.key,row.value]));}
