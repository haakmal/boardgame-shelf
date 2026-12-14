/** Theme roles point to existing fields; no schema or record is renamed. */
import {validKey} from '../../../../knott/core/validation.js';

const defaults = Object.freeze({
  games: Object.freeze({
    title: 'title', minPlayers: 'min_players', maxPlayers: 'max_players',
    categories: 'categories', available: 'available', image: 'image',
    duration: 'playing_time', minDuration: 'min_time', maxDuration: 'max_time'
  }),
  plays: Object.freeze({game: 'game_id', date: 'date', players: 'players'})
});
const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));

/** Omitted roles keep the starter's names. Callers receive an independent map. */
export function resolveFields(overrides = {}) {
  if (!plain(overrides)) throw new Error('Theme fields must be an object with games and plays mappings.');
  for (const group of Object.keys(overrides)) {
    if (!Object.hasOwn(defaults, group)) throw new Error(`Unknown theme field group: ${group}. Use games or plays.`);
  }
  const result = {};
  for (const [group, roles] of Object.entries(defaults)) {
    const supplied = Object.hasOwn(overrides, group) ? overrides[group] : {};
    if (!plain(supplied)) throw new Error(`Theme fields.${group} must map roles to field keys.`);
    for (const [role, key] of Object.entries(supplied)) {
      if (!Object.hasOwn(roles, role)) throw new Error(`Unknown theme field role: ${group}.${role}.`);
      if (!validKey(key)) throw new Error(`Theme fields.${group}.${role} needs a valid schema field key.`);
    }
    result[group] = {...roles, ...supplied};
  }
  return result;
}
