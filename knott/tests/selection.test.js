import test from 'node:test';
import assert from 'node:assert/strict';
import {recordKey,draftKey,changeSelection,planKnotDeletion} from '../workbench/selection.js';

test('selection keys distinguish knot and draft revisions across repository scopes',()=>{
  assert.notEqual(recordKey('one'),draftKey({scope:'local',id:'one'}));
  assert.notEqual(draftKey({scope:'local',id:'one'}),draftKey({scope:'repo',id:'one'}));
});
test('range follows visible sorted order and preserves hidden selections',()=>{
  const old=new Set(['hidden','c']);
  assert.deepEqual([...changeSelection(old,['c','a','b'],'b','c',true)],['hidden','c','a','b']);
  assert.deepEqual([...old],['hidden','c']);
  assert.deepEqual([...changeSelection(old,['c','a','b'],'c',null)],['hidden']);
  assert.deepEqual([...changeSelection(old,['a','b'],'b','c',true)],['hidden','c','b']);
});
test('deletion plans remove the whole selection without touching other rows',()=>{
  const rows=[{id:'one',value:1},{id:'two',value:2},{id:'three',value:3}];
  assert.deepEqual(planKnotDeletion(rows,[rows[0],rows[2]],[]),[rows[1]]);
  assert.equal(rows.length,3);
  assert.throws(()=>planKnotDeletion(rows,[rows[0],{id:'two',value:10}],[]),/changed/);
  assert.throws(()=>planKnotDeletion(rows,[rows[0],rows[2]],[{originalId:'three'}]),/draft revision/);
  assert.throws(()=>planKnotDeletion(rows,[rows[0],rows[0]],[]),/changed/);
});
