import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openStorageService} from '../server/storage.mjs';
import {openDeviceRecordAdapter} from '../core/device-record-adapter.js';
import {createDeviceSync,createSnapshotTransport} from '../core/device-sync.js';
import {exportDeviceBackup} from '../core/device-backup.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
import {demoSeed} from './device-server/fixture.js';
import {runAggregate} from '../core/aggregate.js';
const token='fictional-test-token-not-for-real-use-12345';
async function fixture(t){const dir=await mkdtemp(join(tmpdir(),'knott-sync-')),dbPath=join(dir,'private.sqlite');let service=await openStorageService({dbPath,seed:demoSeed,token,demo:true});let url=await service.listen(0);const transport=()=>createSnapshotTransport({endpoint:url+'/api/snapshot',token});const device=async(indexedDB=indexedDBModel())=>openDeviceRecordAdapter({...demoSeed,indexedDB});t.after(async()=>{await service.close();await rm(dir,{recursive:true,force:true});});return {device,transport,dbPath,get url(){return url;},async restart(){await service.close();service=await openStorageService({dbPath,token,demo:true});url=await service.listen(0);}};}
test('real HTTP and SQLite: pair, push, adopt, pull, react, and survive service/device reopen',async t=>{
 const f=await fixture(t),idb=indexedDBModel(),a=await f.device(idb),b=await f.device();let sync=createDeviceSync(a,f.transport());assert.equal((await sync.sync()).state,'paired');await a.add('samples',{id:'one',value:42},{provenance:{source:'fabric',origin:'record-sample'}});assert.equal((await sync.sync()).state,'pushed');assert.equal((await sync.sync()).state,'current');
 const second=createDeviceSync(b,f.transport());await assert.rejects(second.sync(),{code:'SYNC_UNPAIRED'});assert.equal((await second.sync({adoptRemote:true})).state,'pulled');assert.deepEqual(await b.provenance('samples','one'),await a.provenance('samples','one'));let events=0;b.subscribe('samples',()=>events++);await a.add('samples',{id:'two',value:13});await sync.sync();assert.equal((await second.sync()).state,'pulled');assert.equal(events,1);assert.equal((await runAggregate(b,{source:'samples',operation:'count'})).rows[0].value,2);
 const before=await f.transport().read();await f.restart();assert.deepEqual(await f.transport().read(),before);a.close();const reopened=await f.device(idb);assert.equal((await createDeviceSync(reopened,f.transport()).sync()).state,'current');assert.ok(!Object.hasOwn(JSON.parse(await exportDeviceBackup(reopened)).snapshot,'_sync'));assert.equal((await stat(f.dbPath)).mode&0o077,0);b.close();reopened.close();
});
test('independent edits and stale server CAS refuse overwrite; no implicit first pairing',async t=>{
 const f=await fixture(t),a=await f.device(),b=await f.device(),sa=createDeviceSync(a,f.transport()),sb=createDeviceSync(b,f.transport());await sa.sync();await sb.sync();await a.add('samples',{id:'a',value:1});await b.add('samples',{id:'b',value:2});await sa.sync();const local=await b.exportSnapshot(),remote=await f.transport().read();await assert.rejects(sb.sync(),{code:'SYNC_CONFLICT'});assert.deepEqual(await b.exportSnapshot(),local);assert.deepEqual(await f.transport().read(),remote);await assert.rejects(f.transport().write(remote.serverId,0,local),{code:'SYNC_CONFLICT'});const c=await f.device();await c.add('samples',{id:'c',value:3});await assert.rejects(createDeviceSync(c,f.transport()).sync({adoptRemote:true}),{code:'SYNC_UNPAIRED'});a.close();b.close();c.close();
});
test('lost push response is recovered using durable intent even after further local recording',async t=>{
 const f=await fixture(t),idb=indexedDBModel(),a=await f.device(idb),remote=f.transport();await createDeviceSync(a,remote).sync();await a.add('samples',{id:'one',value:1});const lost={read:remote.read,async write(...args){await remote.write(...args);throw Error('Connection lost after commit');}};await assert.rejects(createDeviceSync(a,lost).sync(),/lost/);await a.add('samples',{id:'two',value:2});a.close();const b=await f.device(idb);assert.equal((await createDeviceSync(b,remote).sync()).state,'pushed');assert.equal((await remote.read()).snapshot.records.samples.length,2);assert.equal((await remote.read()).revision,2);b.close();
});
test('offline and failed local pull do not lose data or acknowledge sync',async t=>{
 const f=await fixture(t),idb=indexedDBModel(),a=await f.device(idb),b=await f.device(),remote=f.transport();await createDeviceSync(a,remote).sync();await createDeviceSync(b,remote).sync();await b.add('samples',{id:'remote',value:5});await createDeviceSync(b,remote).sync();idb.failWrite();await assert.rejects(createDeviceSync(a,remote).sync(),{name:'QuotaExceededError'});assert.equal((await a.get('samples')).length,0);assert.equal((await createDeviceSync(a,remote).sync()).state,'pulled');const offline=createSnapshotTransport({endpoint:f.url+'/api/snapshot',token,fetcher:()=>{throw Error('offline');}});await a.add('samples',{id:'offline',value:6});await assert.rejects(createDeviceSync(a,offline).sync(),{code:'SYNC_OFFLINE'});assert.equal((await a.get('samples')).length,2);assert.equal((await createDeviceSync(a,remote).sync()).state,'pushed');a.close();b.close();
});
test('server enforces access, project validation, private response headers, static allowlist and atomic competing writes',async t=>{
 const f=await fixture(t),url=f.url+'/api/snapshot',r=f.transport(),base=await r.read();assert.equal((await fetch(url)).status,401);assert.equal((await fetch(url,{headers:{Authorization:'Bearer '+token,Origin:'https://elsewhere.test'}})).status,403);assert.equal((await fetch(url,{headers:{Authorization:'Bearer '+token}})).headers.get('cache-control'),'no-store');assert.equal((await fetch(f.url+'/data/private.yaml')).status,404);assert.equal((await fetch(f.url+'/knott/server/storage.mjs')).status,404);assert.equal((await fetch(f.url+'/knott/tests/device-server/')).status,200);assert.equal((await fetch(f.url+'/knott/tests/device-server/app.js')).status,200);
 const wrong=structuredClone(base.snapshot);wrong.records.samples=[{id:'bad',value:'not a number'}];await assert.rejects(r.write(base.serverId,0,wrong),{code:'SYNC_SERVER'});assert.deepEqual(await r.read(),base);const a=structuredClone(base.snapshot),b=structuredClone(base.snapshot);a.records.samples=[{id:'a',value:1}];b.records.samples=[{id:'b',value:2}];const race=await Promise.allSettled([r.write(base.serverId,0,a),r.write(base.serverId,0,b)]);assert.equal(race.filter(x=>x.status==='fulfilled').length,1);assert.equal(race.find(x=>x.status==='rejected').reason.code,'SYNC_CONFLICT');assert.equal((await r.read()).revision,1);
});
test('a pull cannot replace a local edit made during the request; changed server identity is rejected',async t=>{
 const f=await fixture(t),a=await f.device(),b=await f.device(),remote=f.transport();await createDeviceSync(a,remote).sync();await createDeviceSync(b,remote).sync();await b.add('samples',{id:'remote',value:9});await createDeviceSync(b,remote).sync();
 const racing={write:remote.write,async read(){const result=await remote.read();await a.add('samples',{id:'local',value:8});return result;}};await assert.rejects(createDeviceSync(a,racing).sync(),{code:'DEVICE_CONFLICT'});assert.equal((await a.get('samples'))[0].id,'local');await assert.rejects(createDeviceSync(a,remote).sync(),{code:'SYNC_CONFLICT'});
 const changed={write:remote.write,async read(){return {...await remote.read(),serverId:'00000000-0000-0000-0000-000000000000'};}};await assert.rejects(createDeviceSync(a,changed).sync(),{code:'SYNC_IDENTITY'});a.close();b.close();
});
test('demo runtime dependency paths are served but repository and unrelated test files are not',async t=>{
 const f=await fixture(t);const {assets}=await import('./device-offline/shell-assets.js');for(const asset of assets){const u=new URL(asset,f.url+'/knott/tests/device-offline/');if(u.pathname.startsWith('/knott/core/')||u.pathname.startsWith('/knott/vendor/')||u.pathname.startsWith('/knott/workbench/icons/')||u.pathname.startsWith('/fabric/weaves/'))assert.equal((await fetch(u)).status,200,u.pathname);}
 assert.equal((await fetch(f.url+'/knott/core/device-sync.js')).status,200);assert.equal((await fetch(f.url+'/knott/tests/device-offline/')).status,404);
});

test('standalone project can pair and synchronise through real HTTP without a repository client',async t=>{
 const {openDeviceProject}=await import('../core/device-project.js');const f=await fixture(t);
 const project=await openDeviceProject({...demoSeed,indexedDB:indexedDBModel(),scope:{querySelectorAll:()=>[]}});
 try{const opts={endpoint:f.url+'/api/snapshot',token};assert.equal((await project.synchronise(opts)).state,'paired');await project.client.add('samples',{id:'standalone',value:19});assert.equal((await project.synchronise(opts)).state,'pushed');assert.equal((await f.transport().read()).snapshot.records.samples[0].value,19);assert.equal(JSON.parse(await project.exportBackup()).snapshot.records.samples.length,1);}finally{project.close();}
});
