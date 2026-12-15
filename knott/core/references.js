import { referenceSpecs } from './structured-list.js';
import { fieldLabel } from './field-values.js?v=04.14.1';
import { filterKnots } from './conditions.js?v=04.14.1';

/** Reference choices constrain selection, not existing stored relationships. */
export async function referenceChoices(client, field, {source, id} = {}) {
  const [records, schema] = await Promise.all([client.get(field.string), client.schema(field.string)]);
  const display = field.display || schema.presentation?.primary || schema.fields?.find(field=>field.type!=='relation')?.name || 'id';
  const matches = filterKnots(records, field.filters || [], {schema});
  return matches.filter(record => !(field.excludeSelf && source === field.string && id === record.id))
    .map(record => ({value:record.id, label:fieldLabel(record[display], record.id)}));
}

/** Workbench display labels: share each target collection and schema across fields. */
export async function referenceLabels(client, owner, structure, records, display) {
  const sources = new Map();
  const fields = referenceSpecs(structure).map(({field,key})=>({...field,name:key})).filter(field=>field.string);
  for (const field of fields) if (!sources.has(field.string)) {
    sources.set(field.string, field.string === owner && records
      ? Promise.resolve([records, structure])
      : Promise.all([client.get(field.string), client.schema(field.string)]));
  }
  const indexes = new Map();
  return Object.fromEntries(await Promise.all(fields.map(async field => {
    const [related, target] = await sources.get(field.string);
    const key = field.display || target.presentation?.primary || target.fields?.[0]?.name || 'id';
    if (!indexes.has(field.string)) indexes.set(field.string, new Map());
    const byKey = indexes.get(field.string);
    if (!byKey.has(key)) byKey.set(key, Object.fromEntries(related.map(k => [k.id, display(k[key] ?? k.id)])));
    return [field.name, byKey.get(key)];
  })));
}
