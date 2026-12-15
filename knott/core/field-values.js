import { orderedList } from './list-order.js';
export { orderedList } from './list-order.js';
/** Pure field values shared by record editors, Input weaves and validation. */
export const FIELD_TYPES = Object.freeze([
  'text', 'textarea', 'markdown', 'number', 'boolean', 'date',
  'list', 'structured-list', 'select', 'reference', 'relation', 'url', 'image'
]);

export function hasFieldValue(value) {
  return value !== undefined && value !== null && value !== ''
    && !(Array.isArray(value) && value.length === 0);
}

/** Each new record gets its own copies of declared defaults. */
export function fieldDefaults(schema) {
  return Object.fromEntries(schema.fields
    .filter(field => Object.hasOwn(field, 'default'))
    .map(field => [field.name, structuredClone(field.default)]));
}

/** Accept a plain control-shaped value; this module never reads the DOM. */
export function fieldInputValue(field, input) {
  if (field.type === 'boolean') return input.checked === true;
  if (field.type === 'number') {
    if (input.validity?.badInput) return NaN;
    return input.value === '' ? null : Number(input.value);
  }
  if (field.type === 'list') {
    return orderedList(field,input.value.split(/\r?\n/).map(value => value.trim()).filter(Boolean));
  }
  return input.value;
}

/** Text shown in an input or textarea; checkboxes use their checked property. */
export function fieldInputText(field, value) {
  return field.type === 'list'
    ? (Array.isArray(value) ? orderedList(field,value).join('\n') : '')
    : String(value ?? '');
}

/** Option labels preserve zero and false, with IDs as an empty-value fallback. */
export function fieldLabel(value, fallback) {
  if (!hasFieldValue(value)) return String(fallback ?? '');
  return Array.isArray(value) ? value.join(', ') : String(value);
}
