import test from 'node:test';
import assert from 'node:assert/strict';
import {orderedPlays, playStats, filterGames, playerLabel, resolveGame, durationLabel, sortGames} from '../../fabric/themes/boardgames/assets/model.js';
import {resolveFields} from '../../fabric/themes/boardgames/assets/fields.js';

const games = [
  {id: 'azul', title: 'Azul', min_players: 2, max_players: 4, categories: ['Abstract', 'Strategy']},
  {id: 'root', title: 'Root', min_players: 2, max_players: 4, categories: ['Strategy'], available: false},
  {id: 'cascadia', title: 'Cascadia', min_players: 1, max_players: 4, categories: ['Abstract']},
  {id: 'solo', title: 'One player', min_players: 1, max_players: 1, categories: []}
];
const play = (id, game_id, date) => ({id, game_id, date});
const config = {strings: {games: {publish: {enabled: true, path: 'shelf/games'}}}};

test('recent-play statistics use five events, retain repeated plays and leave source data unchanged', () => {
  const history = [
    play('p1', 'azul', '2026-01-01'),
    ...Array.from({length: 5}, (_, i) => play(`r${i}`, 'root', `2026-01-0${i + 2}`))
  ];
  const before = structuredClone({games, history});
  const stats = playStats(games, history);
  assert.deepEqual(stats.get('azul'), {count: 1, lastPlayed: '2026-01-01', unplayed: false, neglected: true, gap: 5});
  assert.deepEqual(stats.get('root'), {count: 5, lastPlayed: '2026-01-06', unplayed: false, neglected: false, gap: 0});
  assert.deepEqual(stats.get('cascadia'), {count: 0, lastPlayed: null, unplayed: true, neglected: true, gap: null});
  assert.equal(playStats(games, history.slice(0, -1)).get('azul').neglected, false);
  assert.deepEqual({games, history}, before);
});

test('history orders dates then later rows, including same-day and backdated additions', () => {
  const history = [play('a', 'azul', '2026-05-03'), play('b', 'root', '2026-05-03'), play('c', 'cascadia', '2026-05-01')];
  const ordered = orderedPlays(history);
  assert.deepEqual(ordered.map(row => row.id), ['b', 'a', 'c']);
  assert.equal(ordered[0], history[1]);
  assert.notEqual(ordered, history);
  assert.equal(playStats(games, history, 1).get('azul').neglected, true);
  assert.equal(playStats(games, history, 1).get('root').neglected, false);
  assert.equal(playStats(games, history).get('cascadia').gap, 2);
});

test('empty and shortened history distinguish unplayed games and recalculate after corrections', () => {
  assert.ok([...playStats(games, []).values()].every(value => value.unplayed && value.neglected && value.count === 0 && value.gap === null));
  const history = [play('a', 'azul', '2026-01-01'), play('b', 'azul', '2026-01-02')];
  assert.equal(playStats(games, history).get('azul').count, 2);
  assert.equal(playStats(games, [history[0]]).get('azul').count, 1);
  assert.equal(playStats(games, [{...history[0], game_id: 'root'}]).get('azul').unplayed, true);
});

test('malformed or orphaned history fails explicitly instead of silently changing counts', () => {
  assert.throws(() => playStats(games, [play('bad', 'azul', '2026-02-30')]), /bad: Play date must be a valid calendar date/);
  assert.throws(() => playStats(games, [play('bad', '', '2026-01-01')]), /Game is required/);
  assert.throws(() => playStats(games, [play('bad', 'missing', '2026-01-01')]), /Game missing does not exist/);
  assert.throws(() => orderedPlays([play('same', 'azul', '2026-01-01'), play('same', 'root', '2026-01-02')]), /duplicate entry ID/);
  assert.throws(() => playStats([...games, games[0]], []), /duplicate entry ID/);
  for (const limit of [0, -1, 2.5, '5']) assert.throws(() => playStats(games, [], limit), /positive whole number/);
});

test('catalog filters compose and preserve unavailable games while matching categories exactly', () => {
  const stats = playStats(games, [play('a', 'azul', '2026-01-01')]);
  assert.deepEqual(filterGames(games, stats).map(game => game.id), ['azul', 'cascadia', 'solo', 'root']);
  assert.deepEqual(filterGames(games, stats, {players: '4', category: ' strategy ', query: 'roo'}).map(game => game.id), ['root']);
  assert.deepEqual(filterGames(games, stats, {players: '4', category: 'abstract', neglected: true}).map(game => game.id), ['cascadia']);
  assert.deepEqual(filterGames(games, stats, {category: 'strat'}), []);
  assert.deepEqual(filterGames(games, stats, {query: 'not present'}), []);
  assert.deepEqual(filterGames(games, stats, {players: 8}), []);
  for (const players of ['', 'any', '2.5', 0, -2, true, Infinity]) assert.equal(filterGames(games, stats, {players}).length, games.length);
});

test('player ranges display partial data but only confirmed ranges match a group-size filter', () => {
  assert.equal(playerLabel(games[0]), '2–4');
  assert.equal(playerLabel(games[3]), '1');
  assert.equal(playerLabel({min_players: 2}), '2+');
  assert.equal(playerLabel({max_players: 4}), 'Up to 4');
  assert.equal(playerLabel({}), '—');
  assert.equal(playerLabel({min_players: 8, max_players: 2}), '—');
  const unknown = {id: 'unknown', title: 'Unknown', min_players: 2};
  assert.equal(filterGames([unknown], playStats([unknown], []), {players: 4}).length, 0);
  assert.equal(filterGames([unknown], playStats([unknown], [])).length, 1);
});

test('field mapping merges partial settings without changing defaults or accepting unknown roles', () => {
  const settings = {plays: {game: 'game', date: 'played_on'}};
  const before = structuredClone(settings), fields = resolveFields(settings);
  assert.equal(fields.plays.game, 'game'); assert.equal(fields.plays.date, 'played_on');
  assert.equal(fields.games.title, 'title'); assert.equal(fields.games.image, 'image');
  fields.games.title = 'name';
  assert.equal(resolveFields().games.title, 'title');
  assert.deepEqual(settings, before);
  assert.throws(() => resolveFields({history: {game: 'game'}}), /Unknown theme field group/);
  assert.throws(() => resolveFields({games: {name: 'title'}}), /Unknown theme field role/);
  assert.throws(() => resolveFields({plays: {game: '__proto__'}}), /valid schema field key/);
  assert.throws(() => resolveFields({games: null}), /must map roles/);
});

test('mapped fields drive history, search, sorting and player ranges while preserving raw records', () => {
  const fields = {
    games: {title: 'name', minPlayers: 'from', maxPlayers: 'to', categories: 'tags'},
    plays: {game: 'game', date: 'played_on'}
  };
  const records = [
    {id: 'foxes', name: 'Root', from: 2, to: 4, tags: ['Strategy'], title: 'A conflicting old name'},
    {id: 'tiles', slug: 'blue-tiles', name: 'Azul', from: 2, to: 4, tags: ['Abstract'], min_players: 7, max_players: 9},
    {id: 'alone', name: 'Solo', from: 1, to: 1, tags: ['Solo']}
  ];
  const history = [
    {id: 'p1', game: 'tiles', played_on: '2026-01-01', game_id: 'foxes', date: '2026-12-31'},
    {id: 'p2', game: 'foxes', played_on: '2026-01-03'},
    {id: 'p3', game: 'foxes', played_on: '2026-01-03'}
  ];
  const before = structuredClone({records, history, fields});
  const ordered = orderedPlays(history, {fields});
  assert.deepEqual(ordered.map(play => play.id), ['p3', 'p2', 'p1']);
  assert.equal(ordered[0], history[2]);
  const stats = playStats(records, history, 2, {fields});
  assert.deepEqual(stats.get('tiles'), {count: 1, lastPlayed: '2026-01-01', unplayed: false, neglected: true, gap: 2});
  assert.equal(stats.get('foxes').count, 2); assert.equal(stats.get('foxes').neglected, false);
  assert.equal(stats.get('alone').unplayed, true);
  assert.deepEqual(filterGames(records, stats, {}, {fields}).map(game => game.id), ['tiles', 'foxes', 'alone']);
  const matches = filterGames(records, stats, {query: 'azul', players: 3, category: 'abstract', neglected: true}, {fields});
  assert.deepEqual(matches, [records[1]]); assert.equal(matches[0], records[1]);
  assert.equal(playerLabel(records[1], {fields}), '2–4');
  assert.equal(playerLabel(records[2], {fields}), '1');
  assert.equal(resolveGame(config, matches, '/shelf/games/blue-tiles/'), records[1]);
  assert.throws(() => orderedPlays([{id: 'bad', game_id: 'tiles', played_on: '2026-01-01'}], {fields}), /Game is required/);
  assert.throws(() => playStats(records, [{id: 'bad', game: 'missing', played_on: '2026-01-01'}], 5, {fields}), /Game missing does not exist/);
  assert.deepEqual({records, history, fields}, before);
});

test('detail resolution follows clean prefixed routes and custom slugs, respecting entry-only records', () => {
  const records = [{...games[0], slug: 'tile-night'}, {...games[1], entryOnly: true}];
  const options = {basePath: '/Knott/'};
  assert.equal(resolveGame(config, records, '/Knott/shelf/games/tile-night/', options), records[0]);
  assert.equal(resolveGame(config, records, '/Knott/shelf/games/tile-night/index.html', options), records[0]);
  assert.equal(resolveGame(config, records, '/Knott/shelf/games/azul/', options), null);
  assert.equal(resolveGame(config, records, '/shelf/games/tile-night/', options), null);
  assert.equal(resolveGame(config, records, '/Knott/shelf/games/root/', options), null);
  assert.equal(resolveGame(config, records, '/Knott/shelf/games/', {...options, previewId: 'azul'}), null);
  const disabled = {strings: {games: {publish: {enabled: false}}}};
  assert.equal(resolveGame(disabled, records, '/Knott/shelf/games/tile-night/', options), null);
});

test('explicit source previews accept a stable ID without overriding published routes or page policy', () => {
  const records = [{...games[0], slug: 'tile-night'}, {...games[1], entryOnly: true}];
  const options = {basePath: '/renamed-fork/', sourcePreview: true, previewId: 'azul'};
  assert.equal(resolveGame(config, records, '/renamed-fork/fabric/themes/boardgames/knot.html', options), records[0]);
  assert.equal(resolveGame(config, records, '/renamed-fork/shelf/games/tile-night/', {...options, previewId: undefined}), null);
  assert.equal(resolveGame(config, records, '/any/', {...options, previewId: 'root'}), null);
  assert.equal(resolveGame(config, records, '/any/', {...options, previewId: 'missing'}), null);
});


test('duration ranges use the upper bound, retain unknown values when unrestricted and never guess text',()=>{
 const records=[{id:'a',title:'A',min_time:15,max_time:30},{id:'b',title:'B',min_time:20,max_time:60},{id:'c',title:'C',min_time:20},{id:'d',title:'D',playing_time:'30–60'},{id:'e',title:'E',playing_time:45},{id:'f',title:'F',min_time:90,max_time:30}];const stats=playStats(records,[]);
 assert.equal(durationLabel(records[0]),'15–30m');assert.equal(durationLabel(records[2]),'20m+');assert.equal(durationLabel(records[3]),'—');assert.equal(durationLabel(records[5]),'—');
 assert.deepEqual(filterGames(records,stats,{duration:'45'}).map(g=>g.id),['a','e']);assert.equal(filterGames(records,stats).length,6);
 assert.deepEqual(sortGames(records,stats,'longest').map(g=>g.id),['b','e','a','c','d','f']);assert.deepEqual(filterGames(records,stats,{duration:'Infinity'}),[]);
});
