import {referenceSpecs} from './structured-list.js';

export const MATCHER_WEAVE = 'reference-matcher';
export const matchModes = Object.freeze(['closest', 'complete']);
export const matcherFields = schema => referenceSpecs(schema).filter(spec => spec.field.string);
export function referenceSelection(ids) {
  if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !id.trim())) throw new Error('Choose a list of reference IDs.');
  return [...new Set(ids)];
}
export function validateMatcher(config, schema) {
  if (typeof config.matchField !== 'string' || !/^[a-z][a-z0-9_-]*(\.[a-z][a-z0-9_-]*)?$/.test(config.matchField)) throw new Error('Choose a reference Match field.');
  if (config.matchMode !== undefined && !matchModes.includes(config.matchMode)) throw new Error('Choose Closest matches or Complete matches.');
  if (!schema) return;
  const spec = matcherFields(schema).find(item => item.key === config.matchField);
  if (!spec) throw new Error(`Match field is not a reference: ${config.matchField}.`);
  return spec;
}

/** Coverage of the candidate's unique references, not of the visitor's selection. */
export function rankReferences(config, records, {schema, referenceIds = []} = {}) {
  const spec = validateMatcher(config, schema);
  if (!spec) throw new Error('Reference matching requires the source schema.');
  const chosen = new Set(referenceSelection(referenceIds));
  if (!chosen.size) return [];
  return records.flatMap(knot => {
    const ids = [...new Set(spec.values(knot).filter(id => typeof id === 'string' && id.trim()))];
    const matchedIds = ids.filter(id => chosen.has(id));
    const missingIds = ids.filter(id => !chosen.has(id));
    const total = ids.length, matched = matchedIds.length, missing = missingIds.length;
    if (!matched || (config.matchMode === 'complete' && missing)) return [];
    return [{knot, match:{total, matched, missing, score:matched/total, matchedIds, missingIds}}];
  }).sort((a,b) => b.match.score-a.match.score || b.match.matched-a.match.matched);
}
