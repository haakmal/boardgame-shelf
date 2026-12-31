import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createKnott} from '../core/knott.js';
import {openDeviceRecordAdapter} from '../core/device-record-adapter.js';
import {createRepositoryRecordAdapter} from '../core/record-adapter.js';
import {recordChanges,createRecordEvents} from '../core/record-events.js';
import {stringify} from '../core/yaml.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
const play=(id,players=2)=>({id,game_id:'azul',date:'2026-12-30',players});
async function fixture({volatile=false}={}){
 let raw=null,fail=false;
 const source=createKnott({base:new URL('./fixtures/project/',import.meta.url),compiled:null,storage:volatile?null:{getItem:()=>raw,setItem:(_key,v)=>{if(fail)throw Error('quota');raw=v;}},fetcher:async url=>{try{const text=await readFile(url,'utf8');return {ok:true,text:async()=>text};}catch{return {ok:false,status:404};}}});
 const config=await source.config(),names=Object.keys(config.strings),schemas=Object.fromEntries(await Promise.all(names.map(async n=>[n,await source.schema(n)]))),records=Object.fromEntries(await Promise.all(names.map(async n=>[n,await source.get(n)])));
 return {source,config,schemas,records,projectKey:'events-fixture',indexedDB:indexedDBModel(),failWrite:v=>{fail=v;}};
}
test('record difference ignores order-only changes and identifies nested changes and absent fields',()=>{
 const a=[{id:'a',value:1,list:[{id:'x',value:1}]},{id:'b',value:2}];
 assert.deepEqual(recordChanges(a,[...a].reverse()),[]);
 const c=recordChanges(a,[{id:'a',list:[{id:'x',value:2}]},{id:'c',value:3}]);
 assert.deepEqual(c.map(x=>[x.id,x.type,x.changedFields]),[['a','updated',['list','value']],['b','removed',['value']],['c','created',['value']]]);
 c[0].before.list[0].value=10;assert.equal(a[0].list[0].value,1);
});
test('repository event boundary: durable staging, exact changes, provenance, no failed/no-op/import/replay events',async()=>{
 const f=await fixture(),a=createRepositoryRecordAdapter(f.source),events=[];
 const stop=a.subscribeRecordEvents(e=>events.push(e));
 await a.add('plays',play('event'),{provenance:{source:'fabric',origin:'record-play'}});
 assert.equal(events.length,1);assert.deepEqual(events[0].origin,{source:'fabric',origin:'record-play'});assert.equal(events[0].writeMode,'staged');assert.equal(events[0].before,null);assert.equal(events[0].after.id,'event');assert.equal(events[0].revision,null);assert.equal(events[0].version,1);assert.ok(events[0].occurredAt);
 await a.update('plays','event',{players:4},{expected:{players:2}});assert.deepEqual(events[1].changedFields,['players']);assert.equal(events[1].before.players,2);assert.equal(events[1].after.players,4);
 await a.update('plays','event',{players:4});await assert.rejects(a.update('plays','event',{players:3},{expected:{players:2}}));await assert.rejects(a.add('plays',play('invalid',0)));await assert.rejects(a.remove('games','azul'));
 f.failWrite(true);await assert.rejects(a.add('plays',play('failed')));f.failWrite(false);assert.equal(events.length,2);
 await a.add('plays',play('import'),{provenance:{source:'import'}});await a.refresh('plays');await f.source.acceptChanges();assert.equal(events.length,2);
 await a.remove('plays','event');assert.equal(events[2].type,'removed');assert.equal(events[2].after,null);assert.equal(events[2].before.players,4);
 stop();await a.add('plays',play('silent'));assert.equal(events.length,3);
});
test('managed collection stage emits a single operation batch; schema, draft reset and reorder do not',async()=>{
 const f=await fixture(),a=f.source,events=[];a.subscribeRecordEvents(e=>events.push(e));const path=f.config.strings.plays.data;
 const before=await a.get('plays'),next=before.slice(1);next[0]={...next[0],players:5};next.push(play('batch'));
 await a.stageFile(path,stringify(next),{provenance:{source:'workbench',origin:'mark-ready'}});
 assert.deepEqual(events.map(e=>e.type),['removed','updated','created']);assert.equal(new Set(events.map(e=>e.operationId)).size,1);assert.deepEqual(events.map(e=>e.index),[0,1,2]);assert.ok(events.every(e=>e.size===3&&e.origin.source==='workbench'));
 await a.stageFile(path,stringify([...next].reverse()));await a.setSchema('plays',await a.schema('plays'));await a.resetDrafts();assert.equal(events.length,3);
});
test('volatile repository writes do not emit consequential events',async()=>{
 const {source:a}=await fixture({volatile:true});const events=[];a.subscribeRecordEvents(e=>events.push(e));await a.add('plays',play('volatile'));assert.ok(await a.get('plays','volatile'));assert.equal(events.length,0);
});
test('device emits only after successful CAS, includes committed revision and excludes snapshot adoption',async()=>{
 const f=await fixture(),a=await openDeviceRecordAdapter(f),b=await openDeviceRecordAdapter(f),events=[],other=[];
 a.subscribeRecordEvents(e=>events.push(e));b.subscribeRecordEvents(e=>other.push(e));
 f.indexedDB.failWrite();await assert.rejects(a.add('plays',play('retry')));assert.equal(events.length,0);
 await Promise.all([a.add('plays',play('retry'),{provenance:{source:'fabric',origin:'sample'}}),b.add('plays',play('other'))]);assert.equal(events.length,1);assert.equal(other.length,1);assert.deepEqual([events[0].revision,other[0].revision].sort(),[1,2]);assert.equal(events[0].writeMode,'direct');
 await a.update('plays','retry',{players:3});await a.update('plays','retry',{players:3});await assert.rejects(a.update('plays','retry',{players:4},{expected:{players:2}}));assert.equal(events.length,2);assert.equal(events[1].before.players,2);
 const {snapshot,receipt}=await a.syncState();await a.commitSync({expectedRevision:snapshot.revision,expectedReceipt:receipt,receipt:null,snapshot});await a.refresh('plays');assert.equal(events.length,2);
 await a.remove('plays','retry',{provenance:{source:'api',origin:'test-remove'}});assert.equal(events[2].type,'removed');assert.equal(events[2].origin.origin,'test-remove');a.close();b.close();assert.throws(()=>a.subscribeRecordEvents(()=>{}),/closed/);
});
test('subscribers cannot mutate each other or cause committed operations to fail',async()=>{
 const bus=createRecordEvents('direct'),seen=[];const warn=console.warn;console.warn=()=>{};
 try{bus.subscribe(e=>{e.after.value=99;throw Error('listener');});bus.subscribe(async()=>{throw Error('async listener');});bus.subscribe(e=>seen.push(e));bus.emit(bus.prepare('samples',[],[{id:'sample',value:1}],{source:'api',origin:null},1));await Promise.resolve();assert.equal(seen[0].after.value,1);}finally{console.warn=warn;bus.close();}
});
