/** Board-game presentation rules. All persistent writes remain Knott weaves. */
import {assertField} from '../../../../knott/core/validation.js';
import {knotHref} from '../../../../knott/core/routes.js';
import {resolveFields} from './fields.js?v=boardgames-01.9.1';

const dateField = {label: 'Play date', type: 'date', required: true};
const folded = value => String(value).trim().toLocaleLowerCase();
const title = (game, keys) => typeof game[keys.title] === 'string' && game[keys.title].trim() ? game[keys.title] : game.id;
const categories = (game, keys) => Array.isArray(game[keys.categories]) ? game[keys.categories].filter(value => typeof value === 'string') : [];
const bound = value => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;

function records(values, label) {
  if (!Array.isArray(values)) throw new Error(`${label} must be a list.`);
  const ids = new Set();
  for (const record of values) {
    if (!record || typeof record !== 'object' || Array.isArray(record) || typeof record.id !== 'string' || !record.id.trim()) {
      throw new Error(`${label}: every entry needs a text ID.`);
    }
    if (ids.has(record.id)) throw new Error(`${label}: duplicate entry ID ${record.id}.`);
    ids.add(record.id);
  }
}

/** Calendar order; the later row wins ties because new Knott entries append. */
export function orderedPlays(plays, {fields} = {}) {
  const keys = resolveFields(fields).plays;
  records(plays, 'Play history');
  return plays.map((play, index) => {
    if (typeof play[keys.game] !== 'string' || !play[keys.game].trim()) throw new Error(`Play ${play.id}: Game is required.`);
    try { assertField({...dateField, name: keys.date}, play[keys.date]); }
    catch (error) { throw new Error(`Play ${play.id}: ${error.message}`); }
    return {play, index};
  }).sort((a, b) => b.play[keys.date].localeCompare(a.play[keys.date]) || b.index - a.index).map(item => item.play);
}

/** Neglected means absent from the most recent N logged plays, not elapsed days. */
export function playStats(games, plays, recentLimit = 5, {fields} = {}) {
  const mapping = resolveFields(fields), keys = mapping.plays;
  records(games, 'Games');
  if (!Number.isInteger(recentLimit) || recentLimit < 1) throw new Error('Recent play limit must be a positive whole number.');
  const ordered = orderedPlays(plays, {fields: mapping}), recent = new Set(ordered.slice(0, recentLimit).map(play => play[keys.game]));
  const stats = new Map(games.map(game => [game.id, {
    count: 0, lastPlayed: null, unplayed: true, neglected: !recent.has(game.id), gap: null
  }]));
  ordered.forEach((play, index) => {
    const value = stats.get(play[keys.game]);
    if (!value) throw new Error(`Play ${play.id}: Game ${play[keys.game]} does not exist.`);
    if (!value.count) { value.lastPlayed = play[keys.date]; value.gap = index; }
    value.count++; value.unplayed = false;
  });
  return stats;
}

/** Filters affect the catalog; availability remains a saved picker condition. */
export function filterGames(games, stats, {query = '', players = '', category = '', neglected = false} = {}, {fields} = {}) {
  const keys = resolveFields(fields).games;
  const search = folded(query), group = folded(category);
  const selected = typeof players === 'number' ? players : typeof players === 'string' && /^\d+$/.test(players.trim()) ? Number(players) : NaN;
  const hasPlayers = Number.isInteger(selected) && selected > 0;
  return games.filter(game => {
    if (search && !folded([title(game, keys), ...categories(game, keys)].join(' ')).includes(search)) return false;
    if (group && !categories(game, keys).some(value => folded(value) === group)) return false;
    if (hasPlayers) {
      const min = bound(game[keys.minPlayers]), max = bound(game[keys.maxPlayers]);
      // An unknown range cannot confirm that a game supports the chosen group.
      if (min === null || max === null || selected < min || selected > max) return false;
    }
    return neglected !== true || stats.get(game.id)?.neglected === true;
  }).sort((a, b) => String(title(a, keys)).localeCompare(String(title(b, keys)), undefined, {sensitivity: 'base', numeric: true}) || a.id.localeCompare(b.id));
}

export function playerLabel(game, {fields} = {}) {
  const keys = resolveFields(fields).games;
  const min = bound(game[keys.minPlayers]), max = bound(game[keys.maxPlayers]);
  if (min !== null && max !== null) return min > max ? '—' : min === max ? String(min) : `${min}–${max}`;
  if (min !== null) return `${min}+`;
  if (max !== null) return `Up to ${max}`;
  return '—';
}

/** Clean published routes use Knott's route rules; IDs are a source-preview aid. */
export function resolveGame(config, games, pathname, {
  basePath = '/', source = 'games', sourcePreview = false, previewId
} = {}) {
  for (const game of games) {
    const href = knotHref(config, source, game, {basePath});
    if (!href) continue;
    if (sourcePreview) {
      if (typeof previewId === 'string' && previewId === game.id) return game;
    } else if (pathname === href || pathname === `${href}index.html`) return game;
  }
  return null;
}
