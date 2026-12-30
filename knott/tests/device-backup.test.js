import test from 'node:test';
import assert from 'node:assert/strict';
import {openDeviceRecordAdapter} from '../core/device-record-adapter.js';
import {exportDeviceBackup,inspectDeviceBackup,restoreDeviceBackup,deviceBackupLimit} from '../core/device-backup.js';
import {createDeviceApplicationClient} from '../core/device-application.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
import {stringify} from '../core/yaml.js';
import {runAggregate} from '../core/aggregate.js';
const config={strings:{games:{label:'Games',data:'games.yaml',schema:'games.schema.yaml'},plays:{label:'Plays',data:'plays.yaml',schema:'plays.schema.yaml'}}};
const schemas={games:{fields:[{name:'title',type:'text',required:true},{name:'related',type:'relation',string:'plays',reference:'game_id'}]},plays:{fields:[{name:'game_id',type:'reference',string:'games',required:true},{name:'players',type:'number',min:1,required:true}]}};
const records={games:[{id:'azul',title:'Azul'}],plays:[{id:'legacy',game_id:'azul',players:2}]};
const definitions={'fabric/weaves/saved.yaml':stringify([{id:'record',name:'Record',type:'form',source:'plays',fields:['game_id','players']},{id:'total',name:'Total',type:'aggregate',source:'plays',aggregate:{operation:'count'},chart:'value'}]),'fabric/weaves/chains.yaml':stringify([{id:'demo',name:'Record',stages:[{id:'players',name:'Players',kind:'input',outputs:{value:{type:'number'}},connections:{}},{id:'save',name:'Save',kind:'action',weave:{type:'form',source:'plays',control:'button',mode:'create',values:{game_id:'azul',players:{context:'value'}}},connections:{value:{stage:'players',port:'value'}}}]}])};
async function fixture(){const indexedDB=indexedDBModel(),adapter=await openDeviceRecordAdapter({indexedDB,projectKey:'source',config,schemas,records});await adapter.add('plays',{id:'new',game_id:'azul',players:3},{provenance:{source:'fabric',origin:'record'}});await adapter.update('plays','new',{players:4},{provenance:{source:'workbench'}});const text=await exportDeviceBackup(adapter,{definitions});return {indexedDB,adapter,text};}
test('backup preserves coherent records, schema, relations, provenance, revision and saved definitions after restore and reopen',async()=>{
 const {indexedDB,adapter,text}=await fixture();const info=await inspectDeviceBackup(text);assert.equal(info.summary.source,'source');assert.equal(info.summary.provenance,1);assert.equal(info.summary.strings.find(s=>s.name==='plays').count,2);const original=await adapter.exportSnapshot();
 const result=await restoreDeviceBackup({text,projectKey:'copy',indexedDB});assert.deepEqual(result.definitions,definitions);const expected={...original,projectKey:'copy'};assert.deepEqual(await result.adapter.exportSnapshot(),expected);assert.deepEqual(await result.adapter.provenance('plays','new'),await adapter.provenance('plays','new'));assert.equal(await result.adapter.provenance('plays','legacy'),null);
 const client=await createDeviceApplicationClient(result.adapter,result.definitions);assert.equal(await client.readFile('fabric/weaves/saved.yaml'),definitions['fabric/weaves/saved.yaml']);assert.deepEqual(await runAggregate(client,{source:'plays',operation:'count'}),await runAggregate(adapter,{source:'plays',operation:'count'}));assert.equal((await client.relations('games')).get('related').get('azul').length,2);
 result.adapter.close();const reopened=await openDeviceRecordAdapter({projectKey:'copy',config,schemas,indexedDB});assert.deepEqual(await reopened.exportSnapshot(),expected);await reopened.update('plays','new',{players:5});assert.equal((await reopened.provenance('plays','new')).revision,3);assert.deepEqual(await adapter.exportSnapshot(),original);reopened.close();adapter.close();
});
test('restore refuses existing destinations and concurrent restores cannot overwrite one another',async()=>{
 const {indexedDB,adapter,text}=await fixture();const original=await adapter.exportSnapshot();const commits=indexedDB.commits;
 await assert.rejects(restoreDeviceBackup({text,projectKey:'source',indexedDB}),{code:'DEVICE_EXISTS'});assert.equal(indexedDB.commits,commits);
 const results=await Promise.allSettled([restoreDeviceBackup({text,projectKey:'copy',indexedDB}),restoreDeviceBackup({text,projectKey:'copy',indexedDB})]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.code,'DEVICE_EXISTS');results.find(r=>r.status==='fulfilled').value.adapter.close();assert.deepEqual(await adapter.exportSnapshot(),original);adapter.close();
});
test('malformed backups, orphan provenance, unknown definitions and invalid records never commit',async()=>{
 const {indexedDB,adapter,text}=await fixture();const commits=indexedDB.commits;
 for(const modify of [v=>v.version=999,v=>v.snapshot.provenance[0].id='missing',v=>v.snapshot.provenance[0].revision=999,v=>v.snapshot.provenance.push(v.snapshot.provenance[0]),v=>v.snapshot.provenance[0].updatedAt='bad',v=>v.definitions['data/private.yaml']='[]',v=>v.definitions['fabric/weaves/saved.yaml']='not a list',v=>v.snapshot.records.plays[0].game_id='missing',v=>v.snapshot.records.plays[0].players=0,v=>v.snapshot.schemas.plays.fields[0].type='bogus']){
   const value=JSON.parse(text);modify(value);await assert.rejects(restoreDeviceBackup({text:JSON.stringify(value),projectKey:'bad',indexedDB}));assert.equal(indexedDB.commits,commits);
 }
 await assert.rejects(inspectDeviceBackup('{'));await assert.rejects(inspectDeviceBackup(' '.repeat(deviceBackupLimit+1)),/16 MiB/);await assert.rejects(inspectDeviceBackup(text.replace('"format": "knott-device-backup"','"__proto__": {}, "format": "knott-device-backup"')),/reserved/);adapter.close();
});
test('failed restore commits nothing, retry works, legacy snapshot has no invented provenance',async()=>{
 const {indexedDB,adapter,text}=await fixture();const commits=indexedDB.commits;indexedDB.failWrite();await assert.rejects(restoreDeviceBackup({text,projectKey:'retry',indexedDB}),{name:'QuotaExceededError'});assert.equal(indexedDB.commits,commits);
 const old=JSON.parse(text);delete old.snapshot.provenance;const restored=await restoreDeviceBackup({text:JSON.stringify(old),projectKey:'retry',indexedDB});assert.equal(await restored.adapter.provenance('plays','new'),null);assert.equal((await restored.adapter.get('plays')).length,2);restored.adapter.close();adapter.close();
});
