import { fieldLabel } from './field-values.js';
import { filterKnots } from './conditions.js';

/** Reference choices constrain selection, not existing stored relationships. */
export async function referenceChoices(client, field, {source, id} = {}) {
  const [records, schema] = await Promise.all([client.get(field.string), client.schema(field.string)]);
  const display = field.display || schema.presentation?.primary || schema.fields?.find(field=>field.type!=='relation')?.name || 'id';
  const matches = filterKnots(records, field.filters || [], {schema});
  return matches.filter(record => !(field.excludeSelf && source === field.string && id === record.id))
    .map(record => ({value:record.id, label:fieldLabel(record[display], record.id)}));
}
