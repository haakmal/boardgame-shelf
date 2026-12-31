import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createChainContext,validateChain} from '../core/chains.js';
import {createWeaveChain} from '../../fabric/weaves/chain.js';
import {createKnott} from '../core/knott.js';
import {createThreadRegistry} from '../core/threads.js';
const number={type:'number'},text={type:'text'},date={type:'date'},ref=source=>({type:'reference',source});
const connect=(stage,port='value')=>({stage,port});
const input=(id,type=number)=>({id,kind:'input',outputs:{value:type}});
const read=(id,from,type=number)=>({id,kind:'read',inputs:{value:type},outputs:{value:type},connections:{value:connect(from)}});
const state=(c,id)=>c.snapshot().stages.find(s=>s.id===id);
const graph=[input('players'),read('double','players'),input('day',date),{id:'save',kind:'action',inputs:{count:number,day:date},outputs:{receipt:text},connections:{count:connect('double'),day:connect('day')}}];
test('Chain ports have explicit types, scoped references, order warnings and no cycles',()=>{
  assert.deepEqual(validateChain([graph[3],...graph.slice(0,3)]).order,['players','double','day','save']);
  assert.equal(validateChain([graph[3],...graph.slice(0,3)]).warnings.length,2);
  assert.throws(()=>validateChain([input('a'),read('b','a',text)]),/incompatible/);
  assert.throws(()=>validateChain([input('a',ref('games')),read('b','a',ref('plays'))]),/incompatible/);
  assert.throws(()=>validateChain([read('a','b'),read('b','a')]),/cycle/);
  assert.throws(()=>validateChain([input('a'),input('a')]),/duplicate/);
  assert.throws(()=>validateChain([input('a'),read('b','missing')]),/unknown source/);
  assert.throws(()=>validateChain([{...read('b','a'),connections:{}}]),/connect every/);
});
test('Independent inputs survive downstream invalidation, writes are explicit and isolated',async()=>{
  let writes=0;const handlers={double:({value})=>({value:value*2}),save:({count,day})=>{writes++;return {receipt:`${count} ${day}`};}};
  const c=createChainContext({stages:graph,handlers}),other=createChainContext({stages:graph,handlers});
  c.setInput('players',{value:3});c.setInput('day',{value:'2026-12-26'});
  assert.throws(()=>c.setInput('day',{value:'2026-02-30'}),/Invalid date/);
  assert.throws(()=>c.setInput('players',{value:'3'}),/Invalid number/);
  await assert.rejects(c.execute('save'),/upstream/);await c.run('double');assert.equal(writes,0);
  await assert.rejects(c.run('save'),/read stage/);assert.equal(writes,0);
  assert.deepEqual(await c.execute('save'),{receipt:'6 2026-12-26'});assert.equal(writes,1);
  c.setInput('players',{value:3});await assert.rejects(c.execute('save'),/already completed/);
  c.setInput('players',{value:4});assert.equal(state(c,'double').status,'idle');assert.equal(state(c,'save').status,'idle');assert.equal(state(c,'day').outputs.value,'2026-12-26');
  assert.equal(state(other,'players').status,'idle');assert.throws(()=>{state(c,'day').outputs.value='changed';},TypeError);
  await c.run('double');assert.equal(writes,1);await c.execute('save');assert.equal(writes,2);c.reset();assert.ok(c.snapshot().stages.every(s=>s.status==='idle'));
});
test('Obsolete async reads cannot repopulate invalidated outputs; failed outputs are not ready',async()=>{
  let release;const c=createChainContext({stages:[input('a'),read('b','a')],handlers:{b:({value})=>value===1?new Promise(r=>release=r):({value:value===3?'bad':value})}});
  c.setInput('a',{value:1});const first=c.run('b');c.setInput('a',{value:2});await c.run('b');release({value:1});assert.equal(await first,null);assert.equal(state(c,'b').outputs.value,2);
  c.setInput('a',{value:3});await assert.rejects(c.run('b'),/Invalid number/);assert.equal(state(c,'b').status,'error');assert.equal(state(c,'b').outputs,null);
  c.dispose();assert.throws(()=>c.snapshot(),/disposed/);
});
test('An active Action locks mutations and duplicate execution',async()=>{
  let release;const c=createChainContext({stages:graph,handlers:{double:({value})=>({value}),save:()=>new Promise(r=>release=r)}});
  c.setInput('players',{value:1});c.setInput('day',{value:'2026-12-26'});await c.run('double');const pending=c.execute('save');assert.equal(c.snapshot().busy,true);
  assert.throws(()=>c.reset(),/in progress/);assert.throws(()=>c.setInput('players',{value:2}),/in progress/);await assert.rejects(c.execute('save'),/in progress/);release({receipt:'saved'});await pending;assert.equal(c.snapshot().busy,false);
});
const fixture=()=>{const data=new Map();return createKnott({base:new URL('./fixtures/project/',import.meta.url),fetcher:async url=>{try{const body=await readFile(url,'utf8');return {ok:true,text:async()=>body};}catch{return {ok:false,status:404};}},storage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)}});};
const example=[input('players'),input('day',date),input('game',ref('games')),
  {id:'eligible',kind:'read',weave:{type:'filter',source:'games',filters:[{field:'min_players',operator:'lte',context:'players'},{field:'max_players',operator:'gte',context:'players'}]},connections:{players:connect('players')}},
  {id:'count',kind:'read',weave:{type:'counter',source:'games'},connections:{collection:connect('eligible','records')}},
  {id:'save',kind:'action',weave:{type:'form',source:'plays',control:'button',mode:'create',values:{game_id:{context:'game'},date:{context:'day'},players:{context:'players'}}},connections:{game:connect('game'),day:connect('day'),players:connect('players')}}];
test('Actual Knott read Weaves and composed create Action stage one validated play only on execution',async()=>{
  const k=fixture(),c=await createWeaveChain({knott:k,writer:k,stages:example});
  c.setInput('players',{value:5});c.setInput('game',{value:'carcassonne'});c.setInput('day',{value:'2026-12-26'});await c.run('eligible');assert.deepEqual(state(c,'eligible').outputs.records.map(r=>r.id),['carcassonne','codenames','wingspan']);await c.run('count');assert.equal(state(c,'count').outputs.count,3);assert.deepEqual(k.changes(),[]);
  const {record,id}=await c.execute('save');assert.equal(record.id,id);assert.equal(record.game_id,'carcassonne');assert.equal(record.players,5);assert.equal(record.date,'2026-12-26');assert.equal(k.changes().length,1);assert.equal((await k.get('plays')).length,4);
  await assert.rejects(c.execute('save'),/already completed/);assert.equal((await k.get('plays')).length,4);
  c.setInput('game',{value:'missing'});await assert.rejects(c.execute('save'),/does not exist/);assert.equal((await k.get('plays')).length,4);
});
test('Read-only Chains cannot write; existing Threads can supply a filtered snapshot',async()=>{
  const k=fixture(),threads=createThreadRegistry({knott:k});const t=threads.open('shortlist','games');await t.ready();t.setFilters('players',[{field:'max_players',operator:'gte',value:6}]);
  const c=await createWeaveChain({knott:k,threads,stages:[{id:'count',kind:'read',weave:{type:'counter',source:'games',fromThread:'shortlist'}}]});assert.deepEqual(await c.run('count'),{count:1});
  const noWriter=await createWeaveChain({knott:k,stages:example});noWriter.setInput('players',{value:2});noWriter.setInput('day',{value:'2026-12-26'});noWriter.setInput('game',{value:'azul'});await assert.rejects(noWriter.execute('save'),/durable draft writer/);assert.deepEqual(k.changes(),[]);threads.dispose();
});

test('Saved Chains use an optional managed file, preserve unrelated definitions and reject stale saves',async()=>{
  const {saveChain,loadChains,inspectChain,choicesFor}=await import('../workbench/loom-chains.js');const {loadSavedChains}=await import('../../fabric/weaves/chain.js');
  const k=fixture(),first={id:'first',name:'First',stages:example.map(s=>({...s,name:s.id}))},second={id:'second',name:'Second',stages:[{...input('message',text),name:'Message'}]};
  assert.deepEqual(await loadSavedChains(k),[]);assert.equal((await loadChains(k)).raw,null);
  const review=await inspectChain(k,first);assert.equal(review.problem,'');assert.deepEqual(choicesFor(review,'save','game'),[{stage:'game',port:'value'}]);
  await saveChain(k,first,null);await saveChain(k,second,null);assert.deepEqual((await loadSavedChains(k)).map(c=>c.id),['first','second']);
  const changed={...first,name:'Updated'};await saveChain(k,changed,first);assert.deepEqual((await loadSavedChains(k)).map(c=>c.name),['Updated','Second']);
  await assert.rejects(saveChain(k,{...first,name:'Stale'},first),/changed elsewhere/);assert.deepEqual((await loadSavedChains(k)).map(c=>c.name),['Updated','Second']);
  assert.deepEqual(k.changes().map(c=>c.path),['fabric/weaves/chains.yaml']);assert.ok((await k.files()).some(f=>f.path==='fabric/weaves/chains.yaml'));
  const invalid={...first,id:'invalid',stages:[{...first.stages[0]},{...first.stages[3],connections:{players:{stage:'missing',port:'value'}}}]};await assert.rejects(saveChain(k,invalid,null),/unknown source output/);assert.equal((await loadSavedChains(k)).length,2);
});

test('Removing a String used by a saved Chain is blocked, and malformed Chain YAML cannot be staged',async()=>{
  const {saveChain}=await import('../workbench/loom-chains.js');const k=fixture();await k.createString({id:'extras',label:'Extras',fields:[{name:'title',type:'text',label:'Title'}]});
  await saveChain(k,{id:'extra',name:'Extra',stages:[{id:'extra',name:'Extra reference',kind:'input',outputs:{value:{type:'reference',source:'extras'}},connections:{}}]},null);
  await assert.rejects(k.removeString('extras'),/saved Chain Extra/);assert.ok((await k.config()).strings.extras);
  await assert.rejects(k.stageFile('fabric/weaves/chains.yaml','not: a list'),/Saved Chains must be a list/);
});

test('Connected Randomiser draws only eligible records, Selection invalidates and composed Action validates without staging',async()=>{
  const k=fixture();const stages=[...example.slice(0,2),input('quantity'),example[3],
    {id:'draw',kind:'read',weave:{type:'randomiser',source:'games',resultCount:1},connections:{collection:connect('eligible','records'),quantity:connect('quantity')}},
    {id:'choose',kind:'selection',weave:{type:'selection',source:'games'},connections:{collection:connect('draw','records')}},
    {...example[5],connections:{...example[5].connections,game:connect('choose','id')}}];
  const c=await createWeaveChain({knott:k,stages,dryRun:true,random:()=>0});
  c.setInput('players',{value:5});c.setInput('day',{value:'2026-12-26'});c.setInput('quantity',{value:2});
  assert.throws(()=>c.choose('choose','carcassonne'),/not ready/);await c.run('eligible');
  assert.deepEqual((await c.run('draw')).records.map(r=>r.id),['carcassonne','codenames']);
  assert.throws(()=>c.choose('choose','azul'),/current collection/);c.choose('choose','carcassonne');
  const receipt=await c.execute('save');assert.equal(receipt.record.game_id,'carcassonne');assert.equal(receipt.record.players,5);assert.equal(receipt.record.date,'2026-12-26');assert.deepEqual(k.changes(),[]);
  await assert.rejects(c.execute('save'),/completed/);c.choose('choose','carcassonne');await assert.rejects(c.execute('save'),/completed/);
  await c.run('draw');assert.equal(state(c,'choose').status,'idle');assert.equal(state(c,'save').status,'idle');assert.equal(state(c,'day').outputs.value,'2026-12-26');
  c.setInput('quantity',{value:1.5});await assert.rejects(c.run('draw'),/whole number/);assert.equal(state(c,'choose').canChoose,false);
  c.setInput('quantity',{value:100});assert.equal((await c.run('draw')).records.length,3);c.setInput('players',{value:20});await c.run('eligible');assert.deepEqual(await c.run('draw'),{records:[],count:0});assert.throws(()=>c.choose('choose','carcassonne'),/current collection/);c.dispose();
  const bad=structuredClone(stages);bad[5].weave.source='plays';await assert.rejects(createWeaveChain({knott:k,stages:bad}),/incompatible/);
  const live=await createWeaveChain({knott:k,writer:k,stages,random:()=>0});live.setInput('players',{value:5});live.setInput('day',{value:'2026-12-26'});live.setInput('quantity',{value:1});await live.run('eligible');await live.run('draw');live.choose('choose','carcassonne');assert.deepEqual(k.changes(),[]);await live.execute('save');assert.equal(k.changes().length,1);assert.equal((await k.get('plays')).length,4);live.dispose();
});

test('Headless saved Chain sessions are isolated, read-only by default, and stage only on explicit execution',async()=>{
  const {openSavedChainSession}=await import('../../fabric/weaves/chain-session.js');
  const {saveChain}=await import('../workbench/loom-chains.js');
  const k=fixture(),stages=example.map(s=>({...s,name:s.id,connections:s.connections??{}}));
  await saveChain(k,{id:'direct-play',name:'Direct play',stages},null);
  const baseline=k.changes().length;let factoryCalls=0;
  const read=await openSavedChainSession({knott:k,id:'direct-play',writer:()=>{factoryCalls++;return k;}});
  const write=await openSavedChainSession({knott:k,id:'direct-play',mode:'stage',writer:()=>{factoryCalls++;return k;},validate:chain=>assert.equal(chain.stages.at(-1).weave.source,'plays')});
  assert.equal(factoryCalls,1);assert.equal(read.mode,'read');assert.equal(write.graph.stages.at(-1).inputs.game.source,'games');
  for(const s of [read,write]){s.setInput('game',{value:'carcassonne'});s.setInput('players',{value:5});s.setInput('day',{value:'2026-12-26'});}
  await read.run('eligible');await read.run('count');assert.equal(state(read,'count').outputs.count,3);assert.equal(state(write,'count').status,'idle');
  await assert.rejects(read.execute('save'),/read-only/);assert.equal(k.changes().length,baseline);assert.equal((await k.get('plays')).length,3);
  write.setInput('game',{value:'missing'});await assert.rejects(write.execute('save'),/does not exist/);assert.equal((await k.get('plays')).length,3);
  write.setInput('game',{value:'carcassonne'});const saved=await write.execute('save');assert.equal(saved.record.players,5);assert.equal(saved.record.game_id,'carcassonne');assert.equal(saved.record.date,'2026-12-26');assert.equal((await k.get('plays')).length,4);
  await assert.rejects(write.execute('save'),/already completed/);write.reset();assert.equal((await k.get('plays')).length,4);
  read.dispose();write.dispose();write.dispose();assert.throws(()=>write.snapshot(),/disposed/);
  await assert.rejects(openSavedChainSession({knott:k,id:'missing'}),/not found/);
  await assert.rejects(openSavedChainSession({knott:k,id:'direct-play',mode:'stage'}),/durable project draft writer/);
  await assert.rejects(openSavedChainSession({knott:k,id:'direct-play',mode:'stage',writer:()=>{throw Error('not called');},validate:()=>{throw Error('incompatible theme');}}),/incompatible theme/);
});

test('device saved Chain sessions explicitly commit once with provenance and never stage Git changes',async()=>{
  const {openDeviceRecordAdapter}=await import('../core/device-record-adapter.js');const {createDeviceApplicationClient}=await import('../core/device-application.js');const {indexedDBModel}=await import('./fixtures/indexeddb-model.js');const {openSavedChainSession}=await import('../../fabric/weaves/chain-session.js');const {stringify}=await import('../core/yaml.js');
  const source=fixture(),config=await source.config(),names=Object.keys(config.strings),schemas=Object.fromEntries(await Promise.all(names.map(async n=>[n,await source.schema(n)]))),records=Object.fromEntries(await Promise.all(names.map(async n=>[n,await source.get(n)])));
  const adapter=await openDeviceRecordAdapter({projectKey:'chain-test',config,schemas,records,indexedDB:indexedDBModel()});
  const chain={id:'record-play',name:'Record play',stages:example.map(s=>({...s,name:s.id,connections:s.connections??{}}))};
  await assert.rejects(createDeviceApplicationClient(adapter,{'data/strings/plays.yaml':'[]'}),/Only explicit/);
  const client=await createDeviceApplicationClient(adapter,{'fabric/weaves/chains.yaml':stringify([chain])});const events=[];client.subscribeRecordEvents(e=>events.push(e));await assert.rejects(client.readFile('data/strings/plays.yaml'),/cannot read/);
  await assert.rejects(openSavedChainSession({knott:client,id:chain.id,mode:'stage',writer:client}),/Choose direct/);
  const read=await openSavedChainSession({knott:client,id:chain.id});await assert.rejects(read.execute('save'),/read-only/);read.dispose();
  const write=await openSavedChainSession({knott:client,id:chain.id,mode:'direct',writer:client});write.setInput('players',{value:3});write.setInput('game',{value:'azul'});write.setInput('day',{value:'2026-12-30'});assert.equal((await client.get('plays')).length,3);const {id}=await write.execute('save');assert.equal((await client.get('plays')).length,4);assert.equal((await client.provenance('plays',id)).origin,'record-play/save');assert.equal(events.length,1);assert.equal(events[0].origin.origin,'record-play/save');assert.equal(events[0].after.id,id);await assert.rejects(write.execute('save'),/already completed/);assert.equal(source.changes().length,0);write.dispose();adapter.close();
});
