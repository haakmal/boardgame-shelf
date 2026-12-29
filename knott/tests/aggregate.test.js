import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {aggregateKnots,runAggregate,validateAggregate} from '../core/aggregate.js';
import {createKnott} from '../core/knott.js';

const schema={fields:[{name:'game',type:'reference',string:'games'},{name:'players',type:'number'},{name:'date',type:'date'},{name:'tags',type:'list'},{name:'won',type:'boolean'},{name:'category',type:'select',options:['A','B']},{name:'notes',type:'markdown'},{name:'related',type:'relation'}]};
const records=[{id:'1',game:'a',players:0,date:'2026-01-02',tags:['x','x','y'],won:false,category:'A'}, {id:'2',game:'a',players:4,date:'2026-01-02',tags:['x'],won:true,category:'A'}, {id:'3',game:'b',players:2,date:'2026-02-01',tags:['y'],won:false,category:'B'}, {id:'4',game:'c',players:null,tags:[],category:'B'}, {id:'5',players:6}];
const run=(config,rows=records,options={})=>aggregateKnots(config,rows,{schema,...options});
const values=result=>result.rows.map(({key,value})=>[key,value]);

test('aggregate scalar operations count records, exclude missing measures and retain zero',()=>{
  for(const [operation,expected] of Object.entries({count:5,distinct:4,sum:12,mean:3,median:3,min:0,max:6})){
    const r=run({operation,...(operation==='count'?{}:{field:'players'})});
    assert.equal(r.rows[0].value,expected,operation);assert.equal(r.matchingCount,5);
    assert.equal(r.rows[0].missingCount,operation==='count'?0:1);
    assert.equal(r.rows[0].validCount,operation==='count'?5:4);
  }
});
test('group references by ID even when display labels coincide; unknown labels fall back to ID',()=>{
  const r=run({operation:'count',groupBy:'game',order:'value-desc'},records,{referenceLabels:new Map([['a','Same title'],['b','Same title']])});
  assert.deepEqual(values(r),[['a',2],['b',1],['c',1]]);
  assert.deepEqual(r.rows.map(row=>row.label),['Same title','Same title','c']);assert.equal(r.excludedGroupCount,1);
});
test('list membership deduplicates values per record and identifies overlapping groups',()=>{
  const r=run({operation:'count',groupBy:'tags'});
  assert.deepEqual(values(r),[['x',2],['y',2]]);assert.equal(r.overlappingGroups,true);assert.equal(r.membershipCount,4);assert.equal(r.excludedGroupCount,2);
});
test('typed groups preserve false, zero, exact dates, and select options',()=>{
  assert.deepEqual(values(run({operation:'count',groupBy:'won'})),[[false,2],[true,1]]);
  assert.deepEqual(values(run({operation:'count',groupBy:'players'})),[[0,1],[2,1],[4,1],[6,1]]);
  assert.deepEqual(values(run({operation:'count',groupBy:'date'})),[['2026-01-02',2],['2026-02-01',1]]);
  assert.deepEqual(values(run({operation:'count',groupBy:'category'})),[['A',2],['B',2]]);
});
test('grouped measurements report denominators and null groups sort last',()=>{
  const r=run({operation:'mean',field:'players',groupBy:'game',order:'value-desc'});
  assert.deepEqual(values(r),[['a',2],['b',2],['c',null]]);assert.equal(r.rows[2].validCount,0);assert.equal(r.rows[2].missingCount,1);
  assert.deepEqual(values(run({operation:'mean',field:'players',groupBy:'game',order:'value-asc'})),[['a',2],['b',2],['c',null]]);
});
test('existing conditions, page values and selected IDs restrict the population',()=>{
  const config={operation:'count',groupBy:'game',selectedIds:['1','2','3','4'],filters:[{field:'players',operator:'gte',context:'minimum'}]};
  const r=run(config,records,{context:{minimum:2}});assert.deepEqual(values(r),[['a',1],['b',1]]);assert.equal(r.inputCount,5);assert.equal(r.matchingCount,2);
  assert.throws(()=>run(config),/Missing page value/);
  assert.throws(()=>run({...config,filters:[{field:'players',operator:'eq',value:'4'}]}),/use a number/);
});
test('empty results are explicit and distinct counts exclude missing values',()=>{
  for(const op of ['count','sum','distinct','mean','median','min','max']){
    const cfg={operation:op,...(op==='count'?{}:{field:'players'})};
    assert.equal(run(cfg,[]).rows[0].value,['count','sum','distinct'].includes(op)?0:null);
    assert.deepEqual(run({...cfg,groupBy:'game'},[]).rows,[]);
  }
  assert.equal(run({operation:'distinct',field:'game'}).rows[0].value,3);
  assert.equal(run({operation:'distinct',field:'won'}).rows[0].value,2);
});
test('invalid operation, incompatible fields and invalid stored values fail explicitly',()=>{
  for(const config of [{operation:'unknown'},{operation:'count',field:'players'},{operation:'sum',field:'game'},{operation:'distinct',field:'tags'},{operation:'count',groupBy:'related'},{operation:'count',groupBy:'notes'},{operation:'count',groupBy:'unknown'},{operation:'count',order:'unknown'}])assert.throws(()=>validateAggregate(config,schema));
  for(const value of ['4',NaN,Infinity])assert.throws(()=>run({operation:'mean',field:'players'},[{id:'bad',players:value}]),/Knot bad/);
  assert.throws(()=>run({operation:'count',groupBy:'date'},[{id:'bad',date:'2026-02-30'}]),/valid calendar date/);
});
test('numeric stability and overflow handling; no mutation of inputs',()=>{
  const rows=[1e16,1,-1e16].map((players,i)=>Object.freeze({id:String(i),players}));Object.freeze(rows);
  assert.equal(run({operation:'sum',field:'players'},rows).rows[0].value,1);
  const large=[{id:'1',players:Number.MAX_VALUE},{id:'2',players:Number.MAX_VALUE}];
  assert.equal(run({operation:'mean',field:'players'},large).rows[0].value,Number.MAX_VALUE);
  assert.throws(()=>run({operation:'sum',field:'players'},large),/numeric range/);
  assert.equal(run({operation:'median',field:'players'},large).rows[0].value,Number.MAX_VALUE);
  assert.equal(run({operation:'median',field:'players'},[{players:-9},{players:0},{players:7}]).rows[0].value,0);
});
test('reference labels load once per source through the existing read-only client',async()=>{
  const calls=[];const client={async schema(s){calls.push('schema:'+s);return s==='plays'?schema:{presentation:{primary:'title'},fields:[{name:'title',type:'text'}]};},async get(s){calls.push('get:'+s);return s==='plays'?records:[{id:'a',title:'Azul'},{id:'b',title:'Root'}];},update(){assert.fail('No writes');}};
  const r=await runAggregate(client,{source:'plays',operation:'count',groupBy:'game'});
  assert.deepEqual(r.rows.map(row=>row.label),['Azul','Root','c']);assert.deepEqual(calls.sort(),['get:games','get:plays','schema:games','schema:plays']);
});
test('real Knott fixture supports grouped counts, averages and reference labels without drafts',async()=>{
  const base=new URL('./fixtures/project/',import.meta.url);
  const client=createKnott({base,storage:null,compiled:null,fetcher:async url=>{
    try{return new Response(await readFile(new URL(url)),{status:200});}catch{return new Response('',{status:404});}
  }});
  const count=await runAggregate(client,{source:'plays',operation:'count',groupBy:'game_id',order:'value-desc'});
  assert.deepEqual(values(count),[['azul',2],['root',1]]);assert.deepEqual(count.rows.map(row=>row.label),['Azul','Root']);
  const mean=await runAggregate(client,{source:'plays',operation:'mean',field:'players',groupBy:'game_id'});
  assert.deepEqual(values(mean),[['azul',2.5],['root',4]]);
});

test('chart presentation guards preserve full result for overlapping, negative and oversized groups',async()=>{
 const {presentationFor}=await import('../../fabric/weaves/aggregate-view.js');
 const overlap=run({operation:'count',groupBy:'tags'});assert.equal(presentationFor(overlap,'donut').kind,'table');
 const negative=run({operation:'sum',field:'players',groupBy:'game'},[{game:'a',players:-1},{game:'b',players:4}]);assert.equal(presentationFor(negative,'donut').kind,'table');assert.equal(presentationFor(negative,'bar').kind,'bar');
 const many=run({operation:'count',groupBy:'players'},Array.from({length:201},(_,players)=>({players})));assert.equal(presentationFor(many,'bar').kind,'table');assert.equal(many.rows.length,201);
 const zero=run({operation:'sum',field:'players',groupBy:'game'},[{game:'a',players:0}]);assert.equal(presentationFor(zero,'donut').kind,'table');
});

test('calendar grouping uses date-only keys, Monday weeks, leap days and chronological periods across years',()=>{
 const dates=['2023-12-31','2024-01-01','2024-01-07','2024-01-08','2024-02-29','2024-03-01','2024-04-01','2025-01-01'];
 const rows=dates.map((date,i)=>({id:String(i),date,players:i+1}));rows.push({id:'missing',players:99});
 const group=interval=>run({operation:'count',groupBy:'date',interval},rows);
 assert.deepEqual(values(group('day')),dates.map(d=>[d,1]));
 assert.deepEqual(values(group('week')),[['2023-12-25',1],['2024-01-01',2],['2024-01-08',1],['2024-02-26',2],['2024-04-01',1],['2024-12-30',1]]);
 assert.deepEqual(values(group('month')),[['2023-12-01',1],['2024-01-01',3],['2024-02-01',1],['2024-03-01',1],['2024-04-01',1],['2025-01-01',1]]);
 assert.deepEqual(values(group('quarter')),[['2023-10-01',1],['2024-01-01',5],['2024-04-01',1],['2025-01-01',1]]);
 assert.deepEqual(values(group('year')),[['2023-01-01',1],['2024-01-01',6],['2025-01-01',1]]);
 assert.deepEqual(group('quarter').rows.map(r=>r.label),['2023 Q4','2024 Q1','2024 Q2','2025 Q1']);
 assert.equal(group('week').rows[0].label,'Week of 2023-12-25');assert.equal(group('month').excludedGroupCount,1);assert.equal(group('month').interval,'month');
 assert.equal(run({operation:'sum',field:'players',groupBy:'date',interval:'year'},rows).rows[1].value,27);
 assert.deepEqual(values(run({operation:'count',groupBy:'date',interval:'month',selectedIds:['1','2']},rows)),[['2024-01-01',2]]);
 assert.deepEqual(values(run({operation:'count',groupBy:'date',interval:'week'},[{date:'2021-01-01'},{date:'2021-01-03'},{date:'2021-01-04'}])),[['2020-12-28',2],['2021-01-04',1]]);
});
test('calendar intervals validate Field types and preserve exact-date definitions',()=>{
 for(const cfg of [{operation:'count',interval:'month'},{operation:'count',groupBy:'players',interval:'month'},{operation:'count',groupBy:'date',interval:'hour'}])assert.throws(()=>run(cfg),/interval/);
 assert.deepEqual(run({operation:'count',groupBy:'date'}),run({operation:'count',groupBy:'date',interval:'day'}));
 assert.throws(()=>run({operation:'count',groupBy:'date',interval:'month'},[{date:'2025-02-29'}]),/valid calendar date/);
 assert.deepEqual(run({operation:'count',groupBy:'date',interval:'year'},[]).rows,[]);
});

const ownerSchema={presentation:{primary:'title'},fields:[{name:'title',type:'text'},{name:'available',type:'boolean'},{name:'plays',type:'relation',string:'history',reference:'game',filters:[{field:'included',operator:'eq',value:true}]}]};
const childSchema={fields:[{name:'game',type:'reference',string:'games'},{name:'players',type:'number'},{name:'included',type:'boolean'}]};
const owners=[{id:'a',title:'Same',available:true},{id:'b',title:'Same',available:true},{id:'c',title:'Unplayed',available:false}];
const children=[{id:'p1',game:'a',players:2,included:true},{id:'p2',game:'a',players:4,included:true},{id:'p3',game:'b',players:null,included:true},{id:'p4',game:'c',players:8,included:false},{id:'orphan',game:'unknown',players:9,included:true}];
const relational=async (cfg={},options={})=>{const {aggregateRelatedKnots}=await import('../core/aggregate.js');return aggregateRelatedKnots({source:'games',relation:'plays',operation:'count',...cfg},owners,{schema:ownerSchema,relatedSchema:childSchema,relatedKnots:children,...options});};
test('relational left join keeps zero-related owners and stable IDs; relation conditions exclude children',async()=>{
 const {relatedValues}=await import('../core/aggregate.js');const r=await relational();assert.deepEqual(values(r),[['a',2],['b',1],['c',0]]);assert.equal(r.relatedCount,3);assert.equal(r.matchingCount,3);assert.deepEqual(r.rows.map(x=>x.label),['Same','Same','Unplayed']);assert.equal(relatedValues(r).get('c'),0);
 assert.deepEqual(values(await relational({selectedIds:['c']})),[['c',0]]);assert.deepEqual(values(await relational({filters:[{field:'available',operator:'eq',value:true}]})),[['a',2],['b',1]]);
});
test('related numeric and distinct summaries retain zero, null and missing denominators',async()=>{
 for(const [operation,value] of Object.entries({sum:6,mean:3,median:3,min:2,max:4,distinct:2})){const r=await relational({operation,field:'players'});assert.equal(r.rows[0].value,value);assert.equal(r.rows[1].value,['sum','distinct'].includes(operation)?0:null);assert.equal(r.rows[1].missingCount,1);assert.equal(r.rows[2].missingCount,0);assert.equal(r.missingMeasureCount,1);}
});
test('coverage counts owners not plays; empty selection retains zero coverage groups',async()=>{
 const r=await relational({relationMode:'coverage'});assert.deepEqual(values(r),[['with-related',2],['without-related',1]]);assert.equal(r.rows.reduce((sum,r)=>sum+r.value,0),3);assert.equal(r.relatedCount,3);assert.deepEqual(values(await relational({relationMode:'coverage',filters:[{field:'id',operator:'eq',value:'missing'}]})),[['with-related',0],['without-related',0]]);
});
test('invalid relation contracts, measures and unsupported combinations fail without silently widening',async()=>{
 for(const cfg of [{relation:'title'},{groupBy:'title'},{interval:'month'},{operation:'sum',field:'game'},{relationMode:'coverage',operation:'mean',field:'players'},{relationMode:'other'}])await assert.rejects(relational(cfg));
 await assert.rejects(relational({}, {relatedSchema:{fields:[{name:'game',type:'reference',string:'other'},{name:'included',type:'boolean'}]}}),/points to games/);
 await assert.rejects(relational({}, {relatedKnots:undefined}),/related String/);
});
test('read-only client loads related data once and exposes derived values without persistence',async()=>{
 const reads=[];const client={async schema(s){return s==='games'?ownerSchema:childSchema;},async get(s){reads.push(s);return s==='games'?owners:children;},update(){assert.fail('No writes');}};
 assert.deepEqual(values(await runAggregate(client,{source:'games',relation:'plays',operation:'count'})),[['a',2],['b',1],['c',0]]);assert.deepEqual(reads,['games','history']);
});
