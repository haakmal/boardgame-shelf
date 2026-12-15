import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIELD_TYPES, fieldDefaults, fieldInputValue, fieldInputText, fieldLabel, hasFieldValue
} from '../core/field-values.js?v=04.14.1';
import { FIELD_TYPES as validationTypes } from '../core/validation.js';
import { fieldTypes as editorTypes } from '../workbench/fields.js';

test('editors and validation share one field vocabulary without changing editor order', () => {
  assert.equal(validationTypes, FIELD_TYPES);
  assert.equal(editorTypes, FIELD_TYPES);
  assert.ok(Object.isFrozen(FIELD_TYPES));
  assert.deepEqual(FIELD_TYPES, [
    'text', 'textarea', 'markdown', 'number', 'boolean', 'date',
    'list', 'structured-list', 'select', 'reference', 'relation', 'url', 'image'
  ]);
});

test('record defaults keep falsy values and never share mutable values across records', () => {
  const schema = { fields: [
    { name: 'title', type: 'text' },
    { name: 'note', type: 'text', default: '' },
    { name: 'count', type: 'number', default: 0 },
    { name: 'active', type: 'boolean', default: false },
    { name: 'tags', type: 'list', default: ['initial'] },
    { name: 'optional', type: 'text', default: null }
  ] };
  const first = fieldDefaults(schema), second = fieldDefaults(schema);
  assert.deepEqual(first, { note: '', count: 0, active: false, tags: ['initial'], optional: null });
  first.tags.push('edited');
  assert.deepEqual(second.tags, ['initial']);
  assert.deepEqual(schema.fields.find(field => field.name === 'tags').default, ['initial']);
  assert.equal(Object.hasOwn(first, 'title'), false);
});

test('input values preserve numeric, Boolean and list types without losing invalid numeric input', () => {
  const number = { type: 'number' };
  assert.equal(fieldInputValue(number, { value: '' }), null);
  assert.equal(fieldInputValue(number, { value: '0' }), 0);
  assert.equal(fieldInputValue(number, { value: '-2.5' }), -2.5);
  assert.ok(Number.isNaN(fieldInputValue(number, { value: '', validity: { badInput: true } })));
  assert.ok(Number.isNaN(fieldInputValue(number, { value: 'not a number' })));
  assert.equal(fieldInputValue({ type: 'boolean' }, { checked: false, value: 'on' }), false);
  assert.equal(fieldInputValue({ type: 'boolean' }, { checked: true, value: '' }), true);
  assert.deepEqual(fieldInputValue({ type: 'list' }, { value: ' first \r\n\r\n0\nsecond ' }), ['first', '0', 'second']);
  for (const type of ['text', 'textarea', 'markdown', 'url', 'image', 'select', 'reference', 'date']) {
    const value = type === 'date' ? '2026-12-06' : '  Literal\nvalue  ';
    assert.equal(fieldInputValue({ type }, { value }), value);
  }
});

test('input text and option labels preserve zero and false with explicit empty-value fallbacks', () => {
  assert.equal(fieldInputText({ type: 'list' }, ['one', 'two']), 'one\ntwo');
  assert.equal(fieldInputText({ type: 'list' }, null), '');
  assert.equal(fieldInputText({ type: 'number' }, 0), '0');
  assert.equal(fieldInputText({ type: 'text' }, null), '');
  assert.equal(fieldInputText({ type: 'markdown' }, '**Unchanged**\n'), '**Unchanged**\n');
  for (const value of [null, undefined, '', []]) {
    assert.equal(hasFieldValue(value), false);
    assert.equal(fieldLabel(value, 'record-id'), 'record-id');
  }
  assert.equal(fieldLabel(0, 'record-id'), '0');
  assert.equal(fieldLabel(false, 'record-id'), 'false');
  assert.equal(fieldLabel(['one', 'two'], 'record-id'), 'one, two');
  assert.equal(hasFieldValue(0), true);
  assert.equal(hasFieldValue(false), true);
});

test('alphabetical list ordering is opt-in, case-insensitive and does not mutate stored lists', async () => {
  const { orderedList } = await import('../core/list-order.js');
  const { assertSchema } = await import('../core/validation.js');
  const { renderFieldValue } = await import('../core/content.js');
  const list = ['Strategy','abstract','Family'];
  const field = {name:'categories',type:'list',order:'alphabetical'};
  assert.deepEqual(orderedList(field,list),['abstract','Family','Strategy']);
  assert.deepEqual(list,['Strategy','abstract','Family']);
  assert.equal(fieldInputText(field,list),'abstract\nFamily\nStrategy');
  assert.deepEqual(fieldInputValue(field,{value:list.join('\n')}),['abstract','Family','Strategy']);
  assert.equal(renderFieldValue(field,list),'<ul class="value-list"><li>abstract</li><li>Family</li><li>Strategy</li></ul>');
  assert.deepEqual(orderedList({...field,order:'manual'},list),list);
  assert.doesNotThrow(()=>assertSchema({fields:[field]}));
  assert.throws(()=>assertSchema({fields:[{...field,order:'random'}]}),/item order/);
});
