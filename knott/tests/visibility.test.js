import test from 'node:test';
import assert from 'node:assert/strict';
import {assertSchema, assertRecords} from '../core/validation.js';
import {fieldVisible} from '../core/visibility.js';
import {validateInputWeave} from '../../fabric/weaves/input-config.js';

const when = [{field:'expansion',operator:'eq',value:true}];
const schema = {fields:[{name:'expansion',type:'boolean'},{name:'base_game',label:'Base game',type:'reference',string:'games',required:true,visibleWhen:when}]};
const refs = async () => [{id:'base'}];
test('visibility uses current typed values and keeps old schemas always visible', () => {
  assert.equal(fieldVisible(schema.fields[1],{expansion:true},schema),true);
  assert.equal(fieldVisible(schema.fields[1],{expansion:false},schema),false);
  assert.equal(fieldVisible(schema.fields[1],{},schema),false);
  assert.equal(fieldVisible({...schema.fields[1],visibleWhen:[{field:'expansion',operator:'eq',value:false}]},{},schema),true);
  assert.equal(fieldVisible(schema.fields[0],{},schema),true);
  assert.equal(fieldVisible({...schema.fields[1],visibleWhen:[]},{},schema),true);
});
test('hidden required values may be absent, but stored hidden references must still be valid', async () => {
  await assertRecords([{id:'core'}],schema,refs);
  await assertRecords([{id:'core',expansion:false,base_game:'base'}],schema,refs);
  await assert.rejects(assertRecords([{id:'core',expansion:false,base_game:'missing'}],schema,refs),/referenced knot missing/);
  await assert.rejects(assertRecords([{id:'exp',expansion:true}],schema,refs),/Base game is required/);
  await assertRecords([{id:'exp',expansion:true,base_game:'base'}],schema,refs);
});
test('visibility schema rejects malformed, unknown, self and circular conditions', () => {
  for(const [rule,error] of [[{field:'missing',operator:'eq',value:true},/Condition field not found/],[{field:'expansion',operator:'eq',value:'true'},/choose Yes or No/],[{field:'expansion',operator:'eq',context:'knotId'},/valid page value/],[{field:'base_game',operator:'eq',value:'base'},/cannot depend on itself/],[{field:'id',operator:'eq',value:'base'},/use a field in this String/]]) {
    const changed=structuredClone(schema); changed.fields[1].visibleWhen=[rule]; assert.throws(()=>assertSchema(changed),error);
  }
  const cycle=structuredClone(schema);cycle.fields[0].visibleWhen=[{field:'base_game',operator:'filled'}];assert.throws(()=>assertSchema(cycle),/Circular field visibility/);
  const malformed=structuredClone(schema);malformed.fields[1].visibleWhen=null;assert.throws(()=>assertSchema(malformed),/Conditions must be a list/);
});
test('all conditions match, not just one; references compare IDs and lists use contains',()=>{
  const structure={fields:[...schema.fields,{name:'tags',type:'list'},{name:'notes',type:'text',visibleWhen:[...when,{field:'base_game',operator:'eq',value:'base'},{field:'tags',operator:'contains',value:'Owned'}]}]};
  assertSchema(structure);const field=structure.fields.at(-1);
  assert.equal(fieldVisible(field,{expansion:true,base_game:'base',tags:['Owned']},structure),true);
  assert.equal(fieldVisible(field,{expansion:true,base_game:'other',tags:['Owned']},structure),false);
});
test('Input configuration allows conditional required field omission; record validation decides on actual values',()=>{
  const config={type:'form',source:'games',fields:['expansion']};assert.equal(validateInputWeave(config,schema),config);
});
