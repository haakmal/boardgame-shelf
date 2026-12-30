import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createKnott} from '../core/knott.js';
import {runAggregate} from '../core/aggregate.js';
import {assertRecordAdapter,createRepositoryRecordAdapter,recordAdapterContract} from '../core/record-adapter.js';
function fixture(){
  const map=new Map();
  const storage={getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)};
  const client=createKnott({base:new URL('./fixtures/project/',import.meta.url),storage,compiled:null,fetcher:async url=>{
    try {const source=await readFile(url,'utf8');return {ok:true,text:async()=>source};}catch{return {ok:false,status:404};}
  }});
  return {client,storage,adapter:createRepositoryRecordAdapter(client)};
}
test('repository record adapter declares staged writes and exposes only the record boundary',()=>{
  const {adapter}=fixture();assert.equal(assertRecordAdapter(adapter),adapter);assert.equal(adapter.writeMode,'staged');assert.ok(Object.isFrozen(adapter));
  assert.equal(adapter.contractVersion,1);assert.equal(adapter.kind,'repository');assert.equal(adapter.stageFile,undefined);assert.equal(adapter.acceptChanges,undefined);
  assert.throws(()=>createRepositoryRecordAdapter({}),/requires config/);
  assert.throws(()=>assertRecordAdapter({...adapter,writeMode:'direct'}),/write mode/);
  assert.throws(()=>assertRecordAdapter({...adapter,get:null}),/requires get/);
  assert.equal(recordAdapterContract.writeModes.device,'direct');assert.equal(recordAdapterContract.writeModes.server,'direct');
});
test('record adapter preserves validated reads, staged mutations, notifications and expected-value conflicts',async()=>{
  const {client,adapter}=fixture();const events=[];const stop=adapter.subscribe('plays',event=>events.push(event));
  assert.deepEqual(await adapter.config(),await client.config());assert.deepEqual(await adapter.schema('plays'),await client.schema('plays'));
  assert.equal(await adapter.get('plays','missing'),null);
  const original=await adapter.get('plays');assert.equal(original.length,3);original[0].players=99;assert.equal((await adapter.get('plays','play-01')).players,3);
  const record=await adapter.add('plays',{id:'adapter-test',game_id:'azul',date:'2026-12-30',players:2});assert.equal(record.id,'adapter-test');
  assert.equal((await client.get('plays')).length,4);assert.equal(client.changes().length,1);assert.equal(adapter.status().dirtyCount,1);
  await assert.rejects(adapter.add('plays',{id:'invalid',game_id:'missing',date:'2026-12-30',players:2}));
  assert.equal((await adapter.get('plays')).length,4);
  await adapter.update('plays',record.id,{players:3},{expected:{players:2}});
  await assert.rejects(adapter.update('plays',record.id,{players:4},{expected:{players:2}}),{code:'STALE_KNOT'});
  assert.equal((await adapter.get('plays',record.id)).players,3);
  assert.deepEqual(await runAggregate(adapter,{source:'plays',operation:'count'}),await runAggregate(client,{source:'plays',operation:'count'}));
  await assert.rejects(adapter.remove('games','azul'),/referenced/);
  assert.equal(await adapter.remove('plays',record.id),true);assert.equal((await adapter.refresh('plays')).length,3);
  assert.ok(events.some(e=>e.type==='change'&&e.string==='plays'));assert.ok(events.some(e=>e.type==='refresh'));stop();const count=events.length;await adapter.refresh('plays');assert.equal(events.length,count);
});
