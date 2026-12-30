import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createKnott} from '../core/knott.js';
import {openDeviceRecordAdapter} from '../core/device-record-adapter.js';
import {assertRecordAdapter} from '../core/record-adapter.js';
import {runAggregate} from '../core/aggregate.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
async function fixture(){
  const source=createKnott({base:new URL('./fixtures/project/',import.meta.url),compiled:null,storage:{getItem:()=>null,setItem:()=>{}},fetcher:async url=>{try{const text=await readFile(url,'utf8');return {ok:true,text:async()=>text};}catch{return {ok:false,status:404};}}});
  const config=await source.config(),names=Object.keys(config.strings),schemas=Object.fromEntries(await Promise.all(names.map(async n=>[n,await source.schema(n)]))),records=Object.fromEntries(await Promise.all(names.map(async n=>[n,await source.get(n)])));
  return {source,config,schemas,records,projectKey:'fixture',indexedDB:indexedDBModel()};
}
const play=(id,players=2)=>({id,game_id:'azul',date:'2026-12-30',players});
test('device adapter persists and isolates records without implicit repository imports',async()=>{
  const f=await fixture(),a=await openDeviceRecordAdapter(f);assert.equal(assertRecordAdapter(a),a);assert.equal(a.writeMode,'direct');assert.equal(a.status().dirtyCount,0);
  assert.deepEqual(await a.get('plays'),f.records.plays);const rows=await a.get('plays');rows[0].players=99;assert.equal((await a.get('plays',rows[0].id)).players,f.records.plays[0].players);
  await a.add('plays',play('new'));a.close();const b=await openDeviceRecordAdapter(f);assert.equal((await b.get('plays')).length,4);assert.equal((await f.source.get('plays')).length,3);assert.equal(f.source.changes().length,0);
  const c=await openDeviceRecordAdapter({...f,projectKey:'other',records:{}});assert.deepEqual(await c.get('plays'),[]);assert.equal(await c.get('plays','new'),null);b.close();c.close();
});
test('validated writes, stable IDs, defaults, reference protection and aggregate parity',async()=>{
  const f=await fixture(),a=await openDeviceRecordAdapter(f);
  assert.deepEqual(await runAggregate(a,{source:'plays',operation:'count'}),await runAggregate(f.source,{source:'plays',operation:'count'}));
  await assert.rejects(a.add('plays',{...play('invalid'),game_id:'missing'}),/does not exist/);await assert.rejects(a.add('plays',play('invalid',0)),/at least/);
  await assert.rejects(a.remove('games','azul'),/referenced/);await assert.rejects(a.update('plays','play-01',{id:'other'}),/stable/);
  const g=await a.add('games',{id:'new-game',title:'Azul'});assert.equal(g.available,true);assert.equal(g.slug,'azul-2');
  await a.add('plays',play('new'));await assert.rejects(a.add('plays',play('new')),/Duplicate/);
  await a.update('plays','new',{players:4},{expected:{players:2}});await assert.rejects(a.update('plays','new',{players:3},{expected:{players:2}}),{code:'STALE_KNOT'});assert.equal((await a.get('plays','new')).players,4);assert.equal(await a.remove('plays','new'),true);assert.equal(await a.get('plays','new'),null);a.close();
});
test('overlapping connections retry revisions and protect stale edits and cross-String references',async()=>{
  const f=await fixture(),a=await openDeviceRecordAdapter(f),b=await openDeviceRecordAdapter(f);
  await Promise.all([a.add('plays',play('a')),b.add('plays',play('b'))]);assert.equal((await a.get('plays')).length,5);
  const settled=await Promise.allSettled([a.update('plays','a',{players:3},{expected:{players:2}}),b.update('plays','a',{players:4},{expected:{players:2}})]);assert.equal(settled.filter(r=>r.status==='fulfilled').length,1);assert.equal(settled.find(r=>r.status==='rejected').reason.code,'STALE_KNOT');
  await a.add('games',{id:'race',title:'Race'});const race=await Promise.allSettled([a.remove('games','race'),b.add('plays',{...play('race-play'),game_id:'race'})]);assert.equal(race.filter(r=>r.status==='fulfilled').length,1);assert.ok(!(await a.get('plays','race-play'))||await b.get('games','race'));a.close();b.close();
});
test('aborted write never acknowledges or notifies, retry works, disposal and schema mismatch are safe',async()=>{
  const f=await fixture(),a=await openDeviceRecordAdapter(f);let events=[];const stop=a.subscribe('plays',e=>events.push(e));
  f.indexedDB.failWrite();await assert.rejects(a.add('plays',play('quota')), {name:'QuotaExceededError'});assert.equal(a.status().storageAvailable,false);assert.equal(events.length,0);assert.equal(await a.get('plays','quota'),null);
  await a.add('plays',play('quota'));assert.equal(events[0].type,'change');assert.equal(a.status().storageAvailable,true);await a.refresh('plays');assert.equal(events[1].type,'refresh');stop();await a.refresh('plays');assert.equal(events.length,2);
  const schemas=structuredClone(f.schemas);schemas.plays.fields[2].min=2;await assert.rejects(openDeviceRecordAdapter({...f,schemas}),{code:'DEVICE_SCHEMA'});assert.equal((await a.get('plays')).length,4);a.close();await assert.rejects(a.get('plays'),{code:'DEVICE_STORAGE'});
  await assert.rejects(openDeviceRecordAdapter({...f,indexedDB:null}),{code:'DEVICE_STORAGE'});
});
test('inverse Relations use a coherent device snapshot',async()=>{
  const f=await fixture();f.schemas.games.fields.push({name:'plays',type:'relation',string:'plays',reference:'game_id',display:'id'});const a=await openDeviceRecordAdapter(f);assert.equal((await a.relations('games')).get('plays').get('azul').length,2);await a.add('plays',play('new'));assert.equal((await a.relations('games')).get('plays').get('azul').length,3);a.close();
});
test('initial seed validation is atomic and generated IDs survive reopening',async()=>{
  const f=await fixture();await assert.rejects(openDeviceRecordAdapter({...f,records:{...f.records,plays:null}}),/list of knots/);
  await assert.rejects(openDeviceRecordAdapter({...f,records:{...f.records,plays:[play('bad',0)]}}),/at least/);
  assert.equal(f.indexedDB.commits,0);
  const a=await openDeviceRecordAdapter(f),newRecord=await a.add('plays',{game_id:'azul',date:'2026-12-30',players:2});assert.ok(newRecord.id);a.close();
  const b=await openDeviceRecordAdapter({...f,records:{}});assert.equal((await b.get('plays',newRecord.id)).players,2);b.close();
});

test('provenance commits atomically, preserves origin, distinguishes legacy records and removes deleted metadata',async()=>{
  const f=await fixture(),a=await openDeviceRecordAdapter(f);
  const legacy=f.records.plays[0].id;assert.equal(await a.provenance('plays',legacy),null);
  await a.add('plays',play('origin'),{provenance:{source:'fabric',origin:'record-play'}});
  const first=await a.provenance('plays','origin');assert.equal(first.source,'fabric');assert.equal(first.origin,'record-play');assert.equal(first.revision,1);assert.ok(first.createdAt);assert.equal(first.updatedAt,first.createdAt);
  assert.equal(Object.hasOwn(await a.get('plays','origin'),'provenance'),false);
  await a.update('plays','origin',{players:3},{expected:{players:2},provenance:{source:'workbench'}});
  const updated=await a.provenance('plays','origin');assert.equal(updated.createdAt,first.createdAt);assert.equal(updated.source,'fabric');assert.equal(updated.lastSource,'workbench');assert.equal(updated.lastOrigin,null);assert.equal(updated.revision,2);
  await a.update('plays','origin',{players:3});assert.deepEqual(await a.provenance('plays','origin'),updated);
  f.indexedDB.failWrite();await assert.rejects(a.update('plays','origin',{players:4}));assert.deepEqual(await a.provenance('plays','origin'),updated);assert.equal((await a.get('plays','origin')).players,3);
  await assert.rejects(a.add('plays',play('bad-origin'),{provenance:{source:'bogus'}}),/Invalid input provenance/);
  await a.update('plays',legacy,{players:5},{provenance:{source:'import'}});const old=await a.provenance('plays',legacy);assert.equal(old.source,'unknown');assert.equal(old.createdAt,null);assert.equal(old.lastSource,'import');
  a.close();const reopened=await openDeviceRecordAdapter(f);assert.deepEqual(await reopened.provenance('plays','origin'),updated);await reopened.remove('plays','origin');assert.equal(await reopened.provenance('plays','origin'),null);reopened.close();
});
