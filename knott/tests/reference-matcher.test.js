import test from 'node:test';
import assert from 'node:assert/strict';
import {runWeave, validateWeave, mountHeadlessWeave, createThreadRegistry} from '../../fabric/weaves/runtime.js';
import {matcherFields} from '../core/reference-matcher.js';

const schema={fields:[{name:'title',type:'text'},{name:'available',type:'boolean'},{name:'parts',type:'structured-list',fields:[{name:'part',type:'reference',string:'materials'},{name:'amount',type:'number'}]},{name:'main',type:'reference',string:'materials'}]};
const targetSchema={fields:[{name:'title',type:'text'}],presentation:{primary:'title'}};
const records=[{id:'large',title:'Large',available:true,parts:[{part:'a'},{part:'b'},{part:'c'},{part:'d'}],main:'a'},{id:'small',title:'Small',available:true,parts:[{part:'a'},{part:'a'},{part:'b'}],main:'b'},{id:'other',title:'Other',available:false,parts:[{part:'a'}]},{id:'empty',parts:[]}];
const targets=['a','b','c','d'].map(id=>({id,title:`Part ${id.toUpperCase()}`}));
const config={type:'reference-matcher',source:'projects',matchField:'parts.part',filters:[{field:'available',operator:'eq',value:true}]};
const run=(ids,overrides={})=>runWeave({...config,...overrides},records,{schema,referenceIds:ids});

test('schema-driven coverage deduplicates references and ranks, retaining base conditions and selection',()=>{
  assert.deepEqual(matcherFields(schema).map(s=>s.key),['parts.part','main']);
  const result=run(['a','a','b']);
  assert.equal(result.inputCount,4);assert.equal(result.matchingCount,2);
  assert.deepEqual(result.matches.map(k=>k.id),['small','large']);
  assert.deepEqual(result.result[0].match,{total:2,matched:2,missing:0,score:1,matchedIds:['a','b'],missingIds:[]});
  assert.deepEqual(result.result[1].match,{total:4,matched:2,missing:2,score:.5,matchedIds:['a','b'],missingIds:['c','d']});
  assert.deepEqual(run(['a','b'],{matchMode:'complete'}).matches.map(k=>k.id),['small']);
  assert.deepEqual(run(['a'],{selectedIds:['large']}).matches.map(k=>k.id),['large']);
  assert.deepEqual(run(['a'],{matchField:'main'}).matches.map(k=>k.id),['large']);
  assert.deepEqual(run([]).result,[]);assert.deepEqual(run(['z']).result,[]);
  assert.deepEqual(run(['a','b'],{filters:[]}).matches.map(k=>k.id),['small','other','large']);
});

test('matcher validation rejects unsupported paths and modes',()=>{
  for(const field of ['parts','parts.amount','title','parts.part.more','__proto__'])assert.throws(()=>validateWeave({...config,matchField:field},schema),/reference/i);
  assert.throws(()=>validateWeave({...config,matchMode:'any'},schema),/Closest/);
  assert.throws(()=>run('a'),/list of reference IDs/);
  assert.throws(()=>runWeave(config,records,{referenceIds:['a']}),/schema/);
  assert.doesNotThrow(()=>validateWeave(config));
});

function fixture(){
  let reads=0;const listeners=new Set();
  const data={projects:records,materials:targets};
  const knott={get:async source=>{reads++;return data[source];},schema:async source=>source==='projects'?schema:targetSchema,config:async()=>({strings:{projects:{},materials:{}}}),subscribe(topic,listener){listeners.add(listener);return()=>listeners.delete(listener);}};
  return {knott,data,reads:()=>reads,listeners,emit:async string=>{await Promise.all([...listeners].map(cb=>cb({string})));}};
}

test('headless mount exposes choices, scores and live selection without data reloads or writes',async()=>{
  const f=fixture(),results=[],states=[];
  const stop=await mountHeadlessWeave({knott:f.knott,config,onResult:v=>results.push(v),onStatus:v=>states.push(v)});
  assert.equal(results.at(-1).matchingCount,0);assert.equal(results.at(-1).referenceString,'materials');
  assert.deepEqual(results.at(-1).referenceChoices,targets.map(k=>({id:k.id,label:k.title})));
  const before=f.reads();await stop.setReferences(['a','b','b','unknown']);
  assert.equal(f.reads(),before);assert.deepEqual(results.at(-1).referenceIds,['a','b']);
  assert.equal(results.at(-1).result[1].match.score,.5);
  await stop.setMatchMode('complete');assert.equal(results.at(-1).matchingCount,1);assert.equal(f.reads(),before);
  f.data.materials=targets.filter(k=>k.id!=='b');await f.emit('materials');
  await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(results.at(-1).referenceIds,['a']);assert.equal(results.at(-1).matchingCount,0);
  assert.equal(states.at(-1).status,'ready');stop();assert.equal(f.listeners.size,0);
  const count=results.length;await stop.setReferences(['a']);assert.equal(results.length,count);
});
