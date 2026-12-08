import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { inputControl, inputMode, inputField, validateInputWeave, resolveInputValues, resolveInputTarget, inputContextKeys, normaliseInputContext } from '../../fabric/weaves/input-config.js';
import { generateEmbed, generateSnippet } from '../../fabric/weaves/runtime.js';

const schema = {fields: [
  {name: 'title', type: 'text', required: true},
  {name: 'quantity', type: 'number', min: 0, max: 10, default: 0},
  {name: 'available', type: 'boolean', required: true, default: false},
  {name: 'notes', type: 'markdown'},
  {name: 'tags', type: 'list', default: ['sample']},
  {name: 'date', type: 'date'},
  {name: 'game_id', type: 'reference', string: 'games'}
]};
const input = extra => ({type: 'form', source: 'items', ...extra});

test('old input configurations retain full-form/create defaults and compact controls use compatible fields', () => {
  assert.equal(inputControl(input({})), 'form'); assert.equal(inputMode(input({})), 'create');
  assert.equal(validateInputWeave(input({fields: ['title']}), schema).fields[0], 'title');
  for (const [control, field] of [['number', 'quantity'], ['textarea', 'notes'], ['toggle', 'available']]) {
    const config = input({control, fields: [field]});
    assert.equal(inputMode(config), 'update');
    assert.equal(validateInputWeave(config, schema), config);
    assert.equal(inputField(config, schema).name, field);
    assert.throws(() => validateInputWeave({...config, fields: ['date']}, schema), /control needs/);
    assert.throws(() => validateInputWeave({...config, mode: 'create'}, schema), /updates an existing/);
  }
  for (const control of ['', 'slider', null]) assert.throws(() => validateInputWeave(input({control})), /valid Input control/);
  assert.throws(() => validateInputWeave(input({control: 'number'}), schema), /one field/);
  assert.throws(() => validateInputWeave(input({fields: []}), schema), /at least one/);
});

test('create presets supply hidden required values while keeping typed zero/false and cloned defaults', () => {
  const config = input({fields: ['notes'], values: {title: 'Example', available: false, quantity: 0}});
  validateInputWeave(config, schema);
  const first = resolveInputValues(config, schema), second = resolveInputValues(config, schema);
  assert.deepEqual(first, {title: 'Example', quantity: 0, available: false, tags: ['sample']});
  first.tags.push('changed'); assert.deepEqual(second.tags, ['sample']);
  assert.deepEqual(schema.fields.find(field => field.name === 'tags').default, ['sample']);
  assert.throws(() => validateInputWeave(input({control: 'button'}), schema), /Supply title/);
  assert.throws(() => validateInputWeave(input({fields: ['notes']}), schema), /Include title/);
  assert.throws(() => validateInputWeave(input({values: {quantity: '0'}}), schema), /must be a number/);
  assert.throws(() => validateInputWeave(input({values: {quantity: 20}}), schema), /at most/);
});

test('named page values resolve at use and cannot silently fill a missing or invalid reference value', () => {
  const plays = {fields: [{name: 'game_id', type: 'reference', string: 'games', required: true}, {name: 'date', type: 'date', required: true}]};
  const config = input({source: 'plays', control: 'button', values: {game_id: {context: 'gameId'}, date: {preset: 'today'}}});
  assert.equal(validateInputWeave(config, plays), config, 'Configuration is saveable before page values are known.');
  assert.deepEqual(inputContextKeys(config), ['gameId']);
  assert.throws(() => resolveInputValues(config, plays), /gameId/);
  assert.throws(() => resolveInputValues(config, plays, {gameId: 12}), /must be text/);
  assert.deepEqual(resolveInputValues(config, plays, {gameId: 'azul'}, {now: new Date(2026, 11, 7, 14)}), {game_id: 'azul', date: '2026-12-07'});
  assert.throws(() => validateInputWeave(input({values: {title: {preset: 'today'}}}), schema), /date field/);
  assert.throws(() => validateInputWeave(input({values: {title: {expression: 'anything()'}}}), schema), /fixed value/);
  assert.throws(() => validateInputWeave(input({values: {missing: 'value'}}), schema), /field not found/);
});

test('Today uses the local calendar when Sydney and UTC dates differ', () => {
  const module = new URL('../../fabric/weaves/input-config.js', import.meta.url).href;
  const program = `import {resolveInputValues} from ${JSON.stringify(module)}; console.log(resolveInputValues({control:'button',values:{date:{preset:'today'}}},{fields:[{name:'date',type:'date',required:true}]},{},{now:new Date('2026-12-06T14:01:00Z')}).date);`;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', program], {env: {...process.env, TZ: 'Australia/Sydney'}, encoding: 'utf8'});
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), '2026-12-07');
});

test('fixed and contextual update targets are explicit, and numeric steps are finite nonzero values', () => {
  const config = input({control: 'button', mode: 'update', fields: ['quantity'], targetContext: 'itemId', step: -1});
  assert.equal(validateInputWeave(config, schema), config);
  assert.equal(resolveInputTarget(config, {itemId: 'one'}), 'one');
  assert.deepEqual(inputContextKeys(config), ['itemId']);
  assert.throws(() => resolveInputTarget(config), /itemId/);
  assert.throws(() => resolveInputTarget(config, {itemId: 1}), /knot ID/);
  assert.throws(() => validateInputWeave({...config, targetId: 'two'}, schema), /not both/);
  for (const step of [0, NaN, Infinity, '1']) assert.throws(() => validateInputWeave({...config, step}, schema), /finite number/);
  assert.equal(resolveInputTarget(input({mode: 'update', targetId: 'fixed'})), 'fixed');
  assert.equal(resolveInputTarget(input({mode: 'update'})), null);
});

test('context is plain data with safe names and generated embeds escape supplied values', () => {
  for (const value of [[], null, 'azul', {bad: () => {}}, JSON.parse('{"__proto__":{"polluted":true}}'), {constructor: 'bad'}]) {
    assert.throws(() => normaliseInputContext(value));
  }
  let read = false;
  const getter = Object.defineProperty({}, 'gameId', {enumerable: true, get() { read = true; return 'azul'; }});
  assert.throws(() => normaliseInputContext(getter)); assert.equal(read, false);
  assert.throws(() => validateInputWeave(input({values: JSON.parse('{"__proto__":{"x":1}}')}), schema));
  const value = '\"><script>alert(1)</script>&';
  const code = generateEmbed('played', {context: {gameId: value}});
  assert.match(code, /data-knott-context=/);
  assert.doesNotMatch(code, /<script>alert/);
  assert.match(code, /&quot;/); assert.match(code, /&lt;script&gt;/);
  assert.equal(generateEmbed('played'), generateEmbed('played', {context: {}}));
  assert.match(generateSnippet(input({control: 'button'}), {context: {gameId: 'azul'}}), /data-knott-context=/);
});
