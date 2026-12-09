import test from 'node:test';
import assert from 'node:assert/strict';
import {nextSort, sortItems, recordSortValue, recordColumns, createRecordIndex} from '../workbench/records.js';
import {assertSchema} from '../core/validation.js';
const schema={presentation:{primary:'title',secondary:['players']},fields:[{name:'title',type:'text'},{name:'players',type:'number'},{name:'available',type:'boolean'},{name:'date',type:'date'},{name:'base',type:'reference',string:'games'},{name:'tags',type:'list'},{name:'related',type:'relation',string:'games',reference:'base'}]};
const records=[{id:'a',title:'Game 10',players:10,available:true,date:'2026-12-01',base:'alpha',tags:['Strategy']},{id:'b',title:'game 2',players:2,available:false,date:'2026-01-01',base:'zulu',tags:['Abstract']},{id:'c',title:'',players:null,tags:[]},{id:'d',title:'GAME 2',players:2,available:false,date:'2026-01-01',base:'zulu',tags:['Abstract']}];
const display=(record,key)=>key==='base'?{alpha:'Zulu',zulu:'Alpha'}[record[key]]:key==='related'?{a:'Zebra',b:'Ant',c:'—',d:'Ant'}[record.id]:record[key]?.join?.(' · ')??record[key];
const sorted=(key,direction='ascending')=>sortItems(records,{key,direction},(record,key)=>recordSortValue(schema,record,key,display)).map(record=>record.id);
test('sort is stable, type aware, natural, and keeps empty values last in both directions',()=>{
  for(const key of ['title','players','available','date','base','tags','related']){assert.deepEqual(sorted(key),['b','d','a','c'],key);assert.deepEqual(sorted(key,'descending'),['a','b','d','c'],key);}
  assert.deepEqual(records.map(record=>record.id),['a','b','c','d']);assert.deepEqual(nextSort(null,'title'),{key:'title',direction:'ascending'});assert.deepEqual(nextSort({key:'title',direction:'ascending'},'title'),{key:'title',direction:'descending'});assert.equal(nextSort({key:'title',direction:'descending'},'title'),null);
  assert.deepEqual(sortItems(records,null,()=>{throw Error('unexpected sort');}),records);
});
test('fixed columns retain primary, follow schema order, and allow a primary-only table',()=>{
  assert.deepEqual(recordColumns(schema,false),['title','players']);assert.deepEqual(recordColumns(schema,true),schema.fields.map(field=>field.name));
  const fixed={...schema,presentation:{...schema.presentation,columns:['tags','players','id']}};
  assert.deepEqual(recordColumns(fixed,false),['title','players','tags','id']);assert.deepEqual(recordColumns(fixed,true),recordColumns(fixed,false));
  assert.deepEqual(recordColumns({...fixed,presentation:{primary:'title',columns:[]}},true),['title']);
  assert.doesNotThrow(()=>assertSchema(fixed));for(const columns of ['title',['missing'],['tags','tags']])assert.throws(()=>assertSchema({...schema,presentation:{...schema.presentation,columns}}),/column/i);
});

test('sorting computes each key once and cached search reuses display values within a snapshot',()=>{
  let calls=0;const result=sortItems(records,{key:'title',direction:'ascending'},(record,key)=>{calls++;return record[key];});
  assert.equal(calls,records.length);assert.equal(result.at(-1).id,'c');
  calls=0;const index=createRecordIndex(records,['base','related'],(record,key)=>{calls++;return display(record,key);});
  assert.equal(index.filter(''),records);assert.equal(calls,0);
  assert.deepEqual(index.filter('zebra').map(r=>r.id),['a']);assert.equal(calls,8);
  assert.deepEqual(index.filter('ant').map(r=>r.id),['b','d']);assert.equal(calls,8);
  assert.equal(index.value(records[0],'related'),'Zebra');assert.equal(calls,8);
  const fresh=createRecordIndex(records,['related'],()=> 'Updated');assert.equal(fresh.filter('updated').length,4);
});
