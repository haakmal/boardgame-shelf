import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createKnott} from '../core/knott.js';
import {openDeviceRecordAdapter} from '../core/device-record-adapter.js';
import {createDeviceApplicationClient} from '../core/device-application.js';
import {exportDeviceBackup,inspectDeviceBackup} from '../core/device-backup.js';
import {describeWatcher,watcherMatches} from '../core/watcher-config.js';
import {assertSavedChains} from '../core/chains.js';
import {startWatcherSession,testWatcherChain} from '../../fabric/weaves/watcher.js';
import {createWeaveChain} from '../../fabric/weaves/chain.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
import {config,schemas,records,definitions,chain} from './watcher-vitals-fixture.js';
const sample=(id,value)=>({id,measurement:'single',date:'2026-12-30',value});
async function device(){const adapter=await openDeviceRecordAdapter({projectKey:'watcher-fixture',config,schemas,records,indexedDB:indexedDBModel()});return {adapter,client:await createDeviceApplicationClient(adapter,definitions)};}
test('Watcher stage exposes typed ports and rejects interactive, random or page-local stages',async()=>{
 const w=chain.stages[0];assert.deepEqual(describeWatcher(w,schemas.observations).outputs.value,{type:'number'});
 const bad=structuredClone(chain);bad.stages.push({id:'x',name:'Input',kind:'input',outputs:{value:{type:'text'}}});assert.throws(()=>assertSavedChains([bad]),/deterministic/);
 const removed=structuredClone(w);removed.weave.event='removed';assert.ok(describeWatcher(removed,schemas.observations).outputs.before);assert.equal(describeWatcher(removed,schemas.observations).outputs.after,undefined);
 const changed=structuredClone(w);changed.weave.event='updated';changed.weave.changedField='value';assert.equal(watcherMatches(changed,{version:1,string:'observations',type:'updated',changedFields:['notes'],after:sample('x',20)},schemas.observations),false);
 const {adapter,client}=await device();try{await assert.rejects(createWeaveChain({knott:client,stages:chain.stages}),/Watcher session/);}finally{adapter.close();}
});
test('Device Watcher observes new matching writes once, excludes import, refresh and watcher-origin events, and starts off on reopen',async()=>{
 const {adapter,client}=await device();try{
 await client.add('observations',sample('old',20));const w=await startWatcherSession({knott:client,chain});await assert.rejects(startWatcherSession({knott:client,chain}),/already active/);assert.equal((await client.get('reviews')).length,0);
 await client.add('observations',sample('low',3));await client.add('observations',sample('yes',12));await client.add('observations',sample('imported',12),{provenance:{source:'import'}});await client.refresh('observations');
 const receipt=await w.settled();assert.equal(receipt.total,2);assert.deepEqual(receipt.receipts.map(r=>r.status),['completed','skipped']);const [r]=await client.get('reviews');assert.equal(r.observation,'yes');assert.equal(r.sample_value,12);assert.equal((await client.provenance('reviews',r.id)).origin,'watcher:sample-review/review');
 await client.add('observations',sample('generated',12),{provenance:{source:'fabric',origin:'watcher:other/write'}});await w.settled();assert.equal((await client.get('reviews')).length,1);
 w.stop();await client.add('observations',sample('stopped',12));assert.equal((await client.get('reviews')).length,1);
 const backup=await inspectDeviceBackup(await exportDeviceBackup(adapter,{definitions}));assert.ok(backup.definitions['fabric/weaves/chains.yaml']);
 }finally{adapter.close();}
});
test('Simulation does not mutate records and failed follow-up pauses without rolling back original save',async()=>{
 const {adapter,client}=await device();try{
 await client.add('observations',sample('test',12));assert.equal((await testWatcherChain({knott:client,chain,recordId:'test'})).status,'tested');assert.equal((await client.get('reviews')).length,0);
 const broken=structuredClone(chain);broken.stages[1].weave.values.observation='missing';delete broken.stages[1].connections.sample;const w=await startWatcherSession({knott:client,chain:broken});await client.add('observations',sample('original',12));const result=await w.settled();assert.equal(result.active,false);assert.equal(result.receipts[0].status,'failed');assert.equal(result.receipts[0].completedActions,0);assert.ok(await client.get('observations','original'));assert.equal((await client.get('reviews')).length,0);
 }finally{adapter.close();}
});
test('Repository Watcher stages one follow-up using the originating draft client, without publishing',async()=>{
 let raw=null;const k=createKnott({base:new URL('./fixtures/project/',import.meta.url),compiled:null,storage:{getItem:()=>raw,setItem:(_,v)=>raw=v},fetcher:async url=>{try{return {ok:true,text:async()=>await readFile(url,'utf8')};}catch{return {ok:false,status:404};}}});
 const c={id:'draft-watch',name:'Draft watch',stages:[{id:'watch',name:'New play',kind:'watcher',weave:{type:'watcher',source:'plays',event:'created',valueField:'game_id'},connections:{}},{id:'write',name:'Follow-up fictional play',kind:'action',weave:{type:'form',source:'plays',control:'button',values:{game_id:{context:'game'},date:'2026-12-31',players:2}},connections:{game:{stage:'watch',port:'value'}}}]};
 const before=(await k.get('plays')).length,w=await startWatcherSession({knott:k,chain:c});await k.add('plays',{id:'source-play',game_id:'azul',date:'2026-12-31',players:2});const result=await w.settled();assert.equal(result.receipts[0].status,'completed');assert.equal((await k.get('plays')).length,before+2);assert.ok(k.changes().length);w.stop();
});
test('Duplicate event delivery is ignored within an active session; multiple Actions report partial failure',async()=>{
 const {adapter,client}=await device();try{
 let deliver;const wrapper={...client,subscribeRecordEvents(fn){deliver=fn;return ()=>{deliver=null;};}};
 const broken=structuredClone(chain);broken.stages.push({id:'failure',name:'Invalid follow-up',kind:'action',weave:{...structuredClone(broken.stages[1].weave),values:{observation:'missing',sample_value:12,note:'Invalid reference'}},connections:{}});
 const w=await startWatcherSession({knott:wrapper,chain:broken});const row=sample('dupe',12);await client.add('observations',row);const event={version:1,eventId:'event-one',id:row.id,string:'observations',type:'created',before:null,after:row,changedFields:['value'],occurredAt:'2026-12-31T00:00:00Z',origin:{source:'api',origin:null}};
 deliver(event);deliver(event);const out=await w.settled();assert.equal(out.active,false);assert.equal(out.total,1);assert.equal(out.receipts[0].completedActions,1);assert.equal(out.receipts[0].status,'failed');assert.equal((await client.get('reviews')).length,1);
 }finally{adapter.close();}
});
test('Stopping before a queued Action begins leaves the original record and no follow-up',async()=>{
 const {adapter,client}=await device();try{
 let deliver,hold=false,release,entered;const gate=new Promise(r=>release=r),waiting=new Promise(r=>entered=r);
 const wrapper={...client,async schema(name){if(hold){entered();await gate;}return client.schema(name);},subscribeRecordEvents(fn){deliver=fn;return ()=>{deliver=null;};}};
 const w=await startWatcherSession({knott:wrapper,chain});const row=sample('stop',12);await client.add('observations',row);hold=true;deliver({version:1,eventId:'stop-event',id:row.id,string:'observations',type:'created',before:null,after:row,changedFields:['value'],occurredAt:'2026-12-31T00:00:00Z',origin:{source:'api',origin:null}});await waiting;w.stop();hold=false;release();const state=await w.settled();assert.equal(state.receipts[0].status,'stopped');assert.equal((await client.get('reviews')).length,0);assert.ok(await client.get('observations','stop'));
 }finally{adapter.close();}
});
