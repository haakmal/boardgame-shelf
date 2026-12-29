import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, cp } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createThreadRegistry } from '../core/threads.js';
import { createKnott } from '../core/knott.js';
import { runWeave } from '../../fabric/weaves/runtime.js';
import { guideFor, resolveGuideLink } from '../../docs/guide.js';
import { publish } from '../publish.mjs';
import { copyProjectFixture } from './project-fixture.js';

const schema = {fields: [
  {name:'title',type:'text'}, {name:'min_players',type:'number'}, {name:'max_players',type:'number'},
  {name:'duration',type:'number'}, {name:'categories',type:'list'}, {name:'available',type:'boolean'}
]};
const games = [
  {id:'a',title:'A',min_players:1,max_players:4,duration:30,categories:['engine','strategy'],available:true},
  {id:'b',title:'B',min_players:3,max_players:6,duration:60,categories:['engine'],available:true},
  {id:'c',title:'C',min_players:2,max_players:2,duration:20,categories:['abstract'],available:false},
  {id:'d',title:'D',min_players:1,max_players:4,duration:90,categories:['strategy'],available:true},
  {id:'e',title:'E',min_players:1,max_players:4,categories:[]},
  {id:'f',title:'F',min_players:1,max_players:4,duration:0,categories:['abstract'],available:false}
];
const ids = value => value.records.map(x=>x.id);
const players = value => [{field:'min_players',operator:'lte',value},{field:'max_players',operator:'gte',value}];
const duration = value => [{field:'duration',operator:'lte',value}];
const category = value => ({field:'categories',operator:'contains',value});
const deferred = () => {let resolve; const promise = new Promise(r=>resolve=r);return {promise,resolve};};
function fake(t, initial = games) {
  const records = new Map([['games', structuredClone(initial)],['other', [{id:'other',title:'Other'}]]]);
  const schemas = new Map([['games',structuredClone(schema)],['other',{fields:[{name:'title',type:'text'}]}]]);
  const listeners = new Set(), calls = [];
  const client = {
    async get(name) {calls.push(['get',name]); return structuredClone(records.get(name));},
    async schema(name) {calls.push(['schema',name]);return structuredClone(schemas.get(name));},
    subscribe(topic,callback) {assert.equal(topic,'*'); listeners.add(callback);return ()=>listeners.delete(callback);},
    update(){assert.fail('Threads may not write data');},add(){assert.fail('Threads may not write data');}
  };
  const errors = [], registry = createThreadRegistry({knott:client,onError:error=>errors.push(error)});
  t.after(()=>registry.dispose());
  const notify = string => {for (const listener of [...listeners]) listener({string,type:'change'});};
  return {client,registry,records,schemas,listeners,calls,notify,errors};
}

test('Threads are opt-in, share one source pair and one subscription; names and registries isolate state',async t=>{
  const f=fake(t); assert.equal(f.listeners.size,0); assert.deepEqual(f.calls,[]);
  const a=f.registry.open('shelf','games'),b=f.registry.open('tonight','games');
  assert.equal(a,f.registry.open('shelf','games'));assert.throws(()=>f.registry.open('shelf','other'),/already uses String/);
  assert.equal(a.snapshot().status,'loading');assert.equal(a.snapshot().revision,0);
  await Promise.all([a.ready(),b.ready()]); assert.deepEqual(f.calls,[['get','games'],['schema','games']]);assert.equal(f.listeners.size,1);
  a.setFilters('players',players(6));assert.deepEqual(ids(a.snapshot()),['b']);assert.equal(b.snapshot().matchingCount,6);
  const second=createThreadRegistry({knott:f.client});t.after(()=>second.dispose());
  assert.equal((await second.open('shelf','games').ready()).matchingCount,6);
  for(const name of ['', 'a b', '__proto__','constructor','../shelf']) assert.throws(()=>f.registry.open(name,'games'),/valid IDs/);
});

test('inclusive player ranges, AND between contributions, OR categories, missing values and zero results',async t=>{
  const {registry}=fake(t);const a=registry.open('shelf','games');await a.ready();
  a.setFilters('players',players(4));assert.deepEqual(ids(a.snapshot()),['a','b','d','e','f']);
  a.setFilters('time',duration(60));assert.deepEqual(ids(a.snapshot()),['a','b','f']);
  a.setFilters('category',[{any:[category('engine'),category('abstract')]}]);assert.deepEqual(ids(a.snapshot()),['a','b','f']);
  a.setFilters('category',[category('strategy')]);assert.deepEqual(ids(a.snapshot()),['a']);
  a.setFilters('players',players(7));assert.equal(a.snapshot().matchingCount,0);assert.equal(a.snapshot().totalCount,6);
  a.clearFilters('players');assert.deepEqual(ids(a.snapshot()),['a']);
  a.clearFilters('category');a.clearFilters('time');assert.equal(a.snapshot().matchingCount,6);
  a.setFilters('available',[{field:'available',operator:'neq',value:true}]);assert.deepEqual(ids(a.snapshot()),['c','f']);
  a.setFilters('available',[{field:'available',operator:'empty'}]);assert.deepEqual(ids(a.snapshot()),['e']);
  a.clearFilters('available');a.setFilters('time',duration(0));assert.deepEqual(ids(a.snapshot()),['f']);
});

test('invalid contributions are atomic; early filters validate when schema arrives and recover on clear',async t=>{
  const {registry}=fake(t);const early=registry.open('early','games');early.setFilters('bad',duration('60'));
  const initial=await early.ready();assert.equal(initial.status,'error');assert.equal(initial.matchingCount,0);assert.match(initial.error,/use a number/);
  early.clearFilters('bad');assert.equal(early.snapshot().status,'ready');
  early.setFilters('time',duration(60));const good=early.snapshot();
  for(const bad of [[{any:[]}],[{any:[{any:[category('engine')]}]}],[{field:'duration',operator:'lte',value:Infinity}],duration('60'),[{field:'unknown',operator:'eq',value:1}],[{field:'duration',operator:'lte',context:'limit'}],[{...category('engine'),extra:true}]]) {
    assert.throws(()=>early.setFilters('time',bad));assert.equal(early.snapshot(),good);
  }
  assert.throws(()=>early.setFilters('__proto__',[]));
  assert.equal(early.setFilters('time',duration(60)),good);assert.equal(early.clearFilters('missing'),good);
  early.setFilters('time',[]);assert.equal(early.snapshot().matchingCount,6);
});

test('immutable source snapshots and copied conditions cannot be modified by consumers; one result identity per revision',async t=>{
  const f=fake(t);const a=f.registry.open('shelf','games');await a.ready();const seen=[];
  const stop=a.subscribe(value=>seen.push(value));let other;a.subscribe(value=>other=value);
  const rules=players(4);a.setFilters('players',rules);rules[0].value=100;
  assert.equal(seen.at(-1),other);assert.equal(other,a.snapshot());
  assert.throws(()=>other.records.push({id:'wrong'}),TypeError);assert.throws(()=>other.records[0].categories.push('wrong'),TypeError);assert.throws(()=>other.records[0].title='wrong',TypeError);
  assert.equal(f.records.get('games')[0].title,'A');a.setFilters('time',duration(30));assert.deepEqual(ids(a.snapshot()),['a','f']);
  stop();const count=seen.length;a.clearFilters('time');assert.equal(seen.length,count);
});

test('77-record five-consumer workload evaluates one shared snapshot without additional reads or unrelated updates',async t=>{
  const collection=Array.from({length:77},(_,i)=>({id:`game-${i}`,title:`Game ${i}`,min_players:1,max_players:i%7+1,duration:i,categories:['engine'],available:true}));
  const f=fake(t,collection),a=f.registry.open('shelf','games'),b=f.registry.open('solo','games');await a.ready();
  const results=Array.from({length:5},()=>[]);results.forEach(list=>a.subscribe(s=>list.push(s)));
  a.setFilters('players',players(4));assert.equal(f.calls.length,2);assert.equal(a.snapshot().matchingCount,44);
  assert.ok(results.every(list=>list.length===2&&list[1]===a.snapshot()));assert.equal(b.snapshot().matchingCount,77);
  const before=a.snapshot();f.notify('other');await a.ready();assert.equal(f.calls.length,2);assert.equal(a.snapshot(),before);
  f.notify('*');f.notify('games');f.notify('games');await a.ready();assert.equal(f.calls.length,4);assert.equal(a.snapshot(),before);
  f.records.get('games')[0].max_players=4;f.notify('games');await a.ready();assert.equal(f.calls.length,6);assert.equal(a.snapshot().matchingCount,45);assert.ok(results.every(list=>list.length===3&&list[2]===a.snapshot()));
});

test('source refresh rejects obsolete reads, and a later read failure produces an empty recoverable view',async t=>{
  const f=fake(t), gate=deferred(), started=deferred();const original=f.client.get;let first=true;
  f.client.get=async name=>{const value=await original(name);if(first){first=false;started.resolve();await gate.promise;}return value;};
  const a=f.registry.open('shelf','games'),seen=[];a.subscribe(s=>seen.push(s));await started.promise;
  f.records.get('games')[0].title='Latest';f.notify('games');gate.resolve();await a.ready();
  assert.equal(a.snapshot().records[0].title,'Latest');assert.ok(seen.every(s=>s.status!=='ready'||s.records[0].title==='Latest'));
  f.client.get=async()=>{throw new Error('offline');};f.notify('games');const failure=await a.ready();assert.equal(failure.status,'error');assert.equal(failure.matchingCount,0);assert.match(failure.error,/offline/);
  f.client.get=original;await f.registry.refresh('games');assert.equal(a.snapshot().status,'ready');assert.equal(a.snapshot().records[0].title,'Latest');
});

test('schema changes fail closed rather than silently dropping conditions; independent source retained',async t=>{
  const f=fake(t),a=f.registry.open('shelf','games'),b=f.registry.open('other','other');await Promise.all([a.ready(),b.ready()]);
  a.setFilters('time',duration(60));const before=b.snapshot();
  f.schemas.get('games').fields=f.schemas.get('games').fields.filter(field=>field.name!=='duration');f.notify('games');await a.ready();
  assert.equal(a.snapshot().status,'error');assert.equal(a.snapshot().matchingCount,0);assert.match(a.snapshot().error,/Condition field not found/);assert.equal(b.snapshot(),before);
  a.clearFilters('time');assert.equal(a.snapshot().matchingCount,6);
});

test('listener failures, reentrant contributions and unsubscribe preserve delivery order',async t=>{
  const f=fake(t),a=f.registry.open('shelf','games');await a.ready();const seen=[];let reentered=false;
  a.subscribe(()=>{throw new Error('consumer failed');},{immediate:false});
  a.subscribe(s=>{if(s.contributionCount===1&&!reentered){reentered=true;a.setFilters('time',duration(30));}},{immediate:false});
  a.subscribe(s=>seen.push(s),{immediate:false});
  a.setFilters('players',players(4));assert.equal(seen.length,2);assert.deepEqual(seen.map(s=>s.contributionCount),[1,2]);assert.ok(seen[0].revision<seen[1].revision);assert.equal(f.errors.length,2);
  let calls=0;const listener=()=>calls++;const stop1=a.subscribe(listener),stop2=a.subscribe(listener);stop1();a.clearFilters('time');assert.equal(calls,3);stop2();
});

test('close during load rejects stale handles, releases listeners and permits clean reopen',async t=>{
  const f=fake(t),gate=deferred(),started=deferred(),original=f.client.get;let first=true;
  f.client.get=async name=>{const result=await original(name);if(first){first=false;started.resolve();await gate.promise;}return result;};
  const a=f.registry.open('shelf','games');const ready=a.ready();const failed=assert.rejects(ready,/closed/);let calls=0;a.subscribe(()=>calls++);await started.promise;
  assert.equal(f.registry.close('shelf'),true);assert.equal(f.listeners.size,0);assert.equal(f.registry.close('shelf'),false);assert.throws(()=>a.snapshot(),/closed/);
  const b=f.registry.open('shelf','games');await b.ready();gate.resolve();await failed;assert.equal(calls,1);assert.equal(b.snapshot().matchingCount,6);
  f.registry.dispose();f.registry.dispose();assert.equal(f.listeners.size,0);assert.throws(()=>f.registry.open('shelf','games'),/disposed/);
});

test('real Knott draft-aware and published-only clients retain their separate policies and existing Weaves',async t=>{
  const fixture=new URL('./fixtures/project/',import.meta.url);const fetcher=async url=>{try{const body=await readFile(url,'utf8');return {ok:true,text:async()=>body};}catch{return {ok:false,status:404};}};
  const memory=new Map(), storage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)};
  const draft=createKnott({base:fixture,fetcher,storage}),published=createKnott({base:fixture,fetcher,storage:null});
  const one=createThreadRegistry({knott:draft}),two=createThreadRegistry({knott:published});t.after(()=>{one.dispose();two.dispose();});
  const a=one.open('shelf','games'),b=two.open('shelf','games');await Promise.all([a.ready(),b.ready()]);
  const unfiltered=await draft.get('games');a.setFilters('players',players(4));assert.deepEqual(draft.changes(),[]);assert.deepEqual(await draft.get('games'),unfiltered);
  const independent=runWeave({type:'counter',source:'games'},unfiltered);assert.equal(independent.result,6);
  const local=runWeave({type:'counter',source:'games',filters:[{field:'available',operator:'eq',value:true}]},a.snapshot().records);assert.ok(local.result<=a.snapshot().matchingCount);
  await draft.update('games','azul',{title:'Draft Azul'});await a.ready();assert.equal(a.snapshot().records.find(x=>x.id==='azul').title,'Draft Azul');assert.equal(b.snapshot().records.find(x=>x.id==='azul').title,'Azul');
  await draft.resetDrafts();await a.ready();assert.equal(a.snapshot().records.find(x=>x.id==='azul').title,'Azul');assert.deepEqual(draft.changes(),[]);
});

test('published Threads reuse compiled data and the ordinary YAML fallback; docs and module are published',async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'knott-thread-build-'));t.after(()=>rm(root,{recursive:true,force:true}));await copyProjectFixture(root);
  await cp(new URL('../../docs/',import.meta.url),path.join(root,'docs'),{recursive:true});
  const base='https://example.test/project/';await publish({root,baseURL:base});
  const html=await readFile(path.join(root,'dist/index.html'),'utf8');
  const marker=html.match(/<meta name="knott-compiled" content="([^"]*)">/)[1].replaceAll('&quot;','"').replaceAll('&#39;',"'").replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&');
  const compiled=JSON.parse(marker),requests=[];
  const fetcher=async url=>{const relative=new URL(url).pathname.slice('/project/'.length);requests.push(relative);try{const body=await readFile(path.join(root,'dist',relative),'utf8');return {ok:true,text:async()=>body};}catch{return {ok:false,status:404};}};
  const client=createKnott({base,fetcher,compiled,storage:null,diagnostics:true});const registry=createThreadRegistry({knott:client});t.after(()=>registry.dispose());
  const a=registry.open('shelf','games'),b=registry.open('other','games');await Promise.all([a.ready(),b.ready()]);assert.equal(a.snapshot().matchingCount,6);assert.equal(requests.length,3);assert.equal(client.performanceStats().parseCalls,0);
  assert.ok(requests.every(url=>url.startsWith('knott/compiled/')));await rm(path.join(root,'dist/knott/compiled',`${compiled.files['data/strings/games.yaml']}.json`));
  const fallback=createKnott({base,fetcher,compiled,storage:null,diagnostics:true});const r=createThreadRegistry({knott:fallback});t.after(()=>r.dispose());assert.equal((await r.open('shelf','games').ready()).matchingCount,6);assert.equal(fallback.performanceStats().compiledFallbacks,1);
  for(const file of ['knott/core/threads.js','docs/principles.md','docs/terminology.md','docs/capability-baseline.md','docs/threads.md']) assert.ok((await readFile(path.join(root,'dist',file),'utf8')).length>0);
});

test('charter, terminology, baseline and Threads are accessible via the fixed browser guide map',async()=>{
  for(const id of ['principles','terminology','capability-baseline','threads']){
    assert.equal(guideFor(id).path,`${id}.md`);assert.equal(resolveGuideLink(`${id}.md`,'overview','https://example.test/docs/'),`https://example.test/docs/?guide=${id}`);
    assert.ok((await readFile(new URL(`../../docs/${id}.md`,import.meta.url),'utf8')).startsWith('# '));
  }
});

test('refresh detects negative zero changes and closing one Thread retains the shared source',async t=>{
  const f=fake(t),a=f.registry.open('shelf','games'),b=f.registry.open('other','games');await a.ready();
  const original=b.snapshot();f.registry.close('shelf');assert.equal(f.listeners.size,1);assert.equal(b.snapshot(),original);
  f.records.get('games').at(-1).duration=-0;f.notify('games');await b.ready();assert.notEqual(b.snapshot(),original);assert.ok(Object.is(b.snapshot().records.at(-1).duration,-0));
  f.registry.close('other');assert.equal(f.listeners.size,0);const c=f.registry.open('shelf','games');await c.ready();assert.equal(f.calls.length,6);
});

test('unfiltered options use the immutable shared source snapshot without another read',async t=>{
  const f=fake(t),a=f.registry.open('shelf','games');await a.ready();const source=a.sourceSnapshot();assert.equal(source.records.length,6);assert.ok(Object.isFrozen(source));assert.ok(Object.isFrozen(source.schema.fields));a.setFilters('players',players(7));assert.equal(a.snapshot().matchingCount,0);assert.equal(a.sourceSnapshot().records,source.records);assert.equal(f.calls.length,2);
  assert.equal(guideFor('filter-weaves').path,'filter-weaves.md');assert.equal(resolveGuideLink('filter-weaves.md','loom','https://example.test/docs/'),'https://example.test/docs/?guide=filter-weaves');
});

test('saved Thread baselines survive visitor clearing, source refresh and independent Page sessions',async t=>{
  const f=fake(t), definition={id:'two-player',name:'Two player',source:'games',filters:players(2)};
  const first=createThreadRegistry({knott:f.client,definitions:[definition]}),second=createThreadRegistry({knott:f.client,definitions:[definition]});
  t.after(()=>{first.dispose();second.dispose();});
  const a=first.open(definition.id,'games'),b=second.open(definition.id,'games');
  await Promise.all([a.ready(),b.ready()]);assert.deepEqual(ids(a.snapshot()),['a','c','d','e','f']);
  a.setFilters('visitor',[category('abstract')]);assert.deepEqual(ids(a.snapshot()),['c','f']);assert.equal(b.snapshot().matchingCount,5);
  a.clearFilters('visitor');assert.equal(a.snapshot().matchingCount,5);a.clearFilters('baseline');assert.equal(a.snapshot().matchingCount,5);
  assert.throws(()=>first.open(definition.id,'other'),/Saved Thread/);
  definition.filters=[];await first.refresh('games');assert.equal(a.snapshot().matchingCount,5);
  f.records.get('games').push({id:'g',min_players:2,max_players:3});await first.refresh('games');assert.equal(a.snapshot().matchingCount,6);
});
