const own = (object, key) => Object.hasOwn(object, key) ? object[key] : undefined;
const empty = value => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
const folded = value => String(value).toLocaleLowerCase();

export const operators = Object.freeze({
  eq: 'is', neq: 'is not', gt: 'is greater than', gte: 'is at least',
  lt: 'is less than', lte: 'is at most', contains: 'contains', empty: 'is empty', filled: 'has a value'
});

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const contextName = name => typeof name === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(name) && !['constructor','prototype','__proto__'].includes(name);
export function conditionContextKeys(config) {
  return [...new Set((Array.isArray(config.filters)?config.filters:[]).filter(rule => rule && contextName(rule.context)).map(rule => rule.context))];
}
export function validateConditions(filters, schema, {allowContext = false, resolve = false, context = {}} = {}) {
  if (!Array.isArray(filters)) throw new Error('Conditions must be a list.');
  const fields = schema ? new Map((schema.fields || []).filter(field=>field.type!=='relation').map(field => [field.name, field])) : null;
  fields?.set('id', {name:'id', type:'text'});
  if (fields && !fields.has('slug')) fields.set('slug', {name:'slug', type:'text'});
  for (let rule of filters) {
    if (!object(rule) || typeof rule.field !== 'string' || !rule.field || !Object.hasOwn(operators, rule.operator)) throw new Error('A filter condition is incomplete.');
    if (fields && !fields.has(rule.field)) throw new Error(`Condition field not found: ${rule.field}.`);
    if (rule.operator === 'empty' || rule.operator === 'filled') { if (Object.hasOwn(rule, 'context')) throw new Error('Empty conditions do not use a page value.'); continue; }
    if (Object.hasOwn(rule, 'context')) {
      if (!allowContext || !contextName(rule.context) || Object.hasOwn(rule, 'value')) throw new Error('Choose one valid page value for the condition.');
      if (!resolve) {
        const type = fields?.get(rule.field)?.type;
        rule = {...rule, value: type === 'number' ? 0 : type === 'boolean' ? false : type === 'date' ? '2000-01-01' : 'sample'}; delete rule.context;
      } else {
      if (!Object.hasOwn(context, rule.context) || context[rule.context] === undefined || context[rule.context] === null || context[rule.context] === '') throw new Error(`Missing page value: ${rule.context}.`);
      rule = {...rule, value: context[rule.context]}; delete rule.context;
      }
    }
    if (!Object.hasOwn(rule, 'value') || !['string', 'number', 'boolean'].includes(typeof rule.value) || (typeof rule.value === 'number' && !Number.isFinite(rule.value))) throw new Error(`Enter a value for ${rule.field}.`);
    const field = fields?.get(rule.field), type = field?.type, label = field?.label || rule.field;
    const ordered = ['gt', 'gte', 'lt', 'lte'].includes(rule.operator);
    if (type === 'number' && (typeof rule.value !== 'number' || !Number.isFinite(rule.value))) throw new Error(`${label}: use a number.`);
    if (type === 'boolean' && typeof rule.value !== 'boolean') throw new Error(`${label}: choose Yes or No.`);
    if (type === 'boolean' && !['eq', 'neq'].includes(rule.operator)) throw new Error(`${label}: use is, is not, is empty or has a value.`);
    if(type==='structured-list')throw new Error(`${label}: use is empty or has a value for Structured lists.`);
    if (type === 'list' && rule.operator !== 'contains') throw new Error(`${label}: use contains, is empty or has a value.`);
    if (type === 'number' && rule.operator === 'contains') throw new Error(`${label}: choose a numeric comparison.`);
    if (ordered && type && !['number', 'date'].includes(type)) throw new Error(`${label}: ordered comparisons need a number or date.`);
    if (type && !['number', 'boolean'].includes(type) && typeof rule.value !== 'string') throw new Error(`${label}: use text.`);
    if (type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(rule.value) || Number.isNaN(Date.parse(`${rule.value}T00:00:00Z`)) || new Date(`${rule.value}T00:00:00Z`).toISOString().slice(0, 10) !== rule.value)) throw new Error(`${label}: use a valid date.`);
  }
}

export function filterKnots(knots, filters = [], {context = {}, schema} = {}) {
  if (!Array.isArray(knots) || !Array.isArray(filters)) throw new TypeError('Knots and conditions must be lists.');
  validateConditions(filters, schema, {allowContext: true, context, resolve: true});
  return knots.filter(knot => filters.every(rule => {
    const value = own(knot, rule.field), target = Object.hasOwn(rule, 'context') ? context[rule.context] : rule.value;
    switch (rule.operator) {
      case 'eq': return value === target;
      case 'neq': return value !== target;
      case 'empty': return empty(value);
      case 'filled': return !empty(value);
      case 'contains': return Array.isArray(value)
        ? value.some(item => folded(item) === folded(target))
        : typeof value === 'string' && folded(value).includes(folded(target ?? ''));
      case 'gt': return !empty(value) && value > target;
      case 'gte': return !empty(value) && value >= target;
      case 'lt': return !empty(value) && value < target;
      case 'lte': return !empty(value) && value <= target;
      default: return false;
    }
  }));
}

export function select(knots, config = {}, options = {}) {
  const chosen = new Set(config.selectedIds ?? []);
  return filterKnots(chosen.size ? knots.filter(knot => chosen.has(knot.id)) : knots, config.filters ?? [], options);
}

