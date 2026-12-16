import test from 'node:test';
import assert from 'node:assert/strict';
import {createKnotDraftStore,draftScope} from '../workbench/knot-drafts.js';
import {encodeDraftBackup,decodeDraftBackup,recoveryFingerprint,backupLimit} from '../workbench/draft-recovery.js';
const scope=draftScope('https://example.test/knott/',{owner:'a',repo:'recipes',branch:'main'});
const strings=new Set(['recipes']);
function setup(){const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};return {data,storage,store:createKnotDraftStore(()=>storage,scope)};}
const entry={id:'draft-1',string:'recipes',originalId:null,base:null,data:{title:'',ingredients:[]},tab:'source',source:'[invalid'};
const edit={...entry,id:'draft-2',originalId:'soup',base:{id:'soup',title:'Old'},data:{id:'soup',title:'New'}};
function backup(...drafts){return decodeDraftBackup(encodeDraftBackup(scope,drafts));}
test('backup restores incomplete fields and invalid YAML without staging files; repeated recovery skips identical entries',()=>{
  const a=setup(),b=setup(),saved=a.store.save(entry),changed=a.store.save(edit),file=backup(saved,changed);
  const plan=b.store.previewRecovery(file,strings);assert.equal(plan.add.length,2);assert.equal(b.store.read().length,0);
  assert.equal(b.store.restore(file,strings,recoveryFingerprint(plan)),2);const restored=b.store.read();
  assert.equal(restored[0].source,'[invalid');assert.deepEqual(restored[0].data,entry.data);assert.deepEqual(restored[1].base,edit.base);assert.notEqual(restored[0].revision,saved.revision);
  const next=b.store.previewRecovery(file,strings);assert.equal(next.skipped.length,2);assert.equal(b.store.restore(file,strings,recoveryFingerprint(next)),0);assert.deepEqual(b.store.read(),restored);
});
test('conflicts by draft id or original record and unknown Strings never overwrite local entries',()=>{
  const a=setup(),b=setup(),d1=a.store.save(entry),d2=a.store.save(edit),d3=a.store.save({...entry,id:'missing',string:'removed'}),d4=a.store.save({...entry,id:'safe'});
  const existing=b.store.save({...entry,data:{title:'Local'}}),existingEdit=b.store.save({...edit,id:'other'});const file=backup(d1,d2,d3,d4);
  const plan=b.store.previewRecovery(file,strings);assert.equal(plan.conflicts.length,2);assert.equal(plan.missing.length,1);assert.equal(plan.add.length,1);
  assert.equal(b.store.restore(file,strings,recoveryFingerprint(plan)),1);assert.deepEqual(b.store.read().slice(0,2),[existing,existingEdit]);
});
test('wrong scope, malformed backup and unexpected types are rejected',()=>{
  const a=setup(),saved=a.store.save(entry),file=backup(saved);
  assert.throws(()=>a.store.previewRecovery({...file,scope:draftScope('https://example.test/else/')},strings),/different project/);
  assert.throws(()=>decodeDraftBackup('not JSON'),/Invalid JSON/);assert.throws(()=>decodeDraftBackup('{}'),/version 1/);
  assert.throws(()=>decodeDraftBackup('x'.repeat(backupLimit+1)),/10 MiB/);
  assert.throws(()=>backup(saved,saved),/Duplicate/);assert.throws(()=>backup({...saved,data:[]}),/Invalid unfinished/);
  assert.throws(()=>backup({...saved,originalId:'soup',base:null}),/Invalid unfinished/);
  const clean=backup({...saved,token:'not exported',ready:true});assert.equal(Object.hasOwn(clean.drafts[0],'token'),false);assert.equal(Object.hasOwn(clean.drafts[0],'ready'),false);
});
test('review is rechecked before restore and quota failure leaves all drafts intact',()=>{
  const a=setup(),b=setup(),file=backup(a.store.save(entry),a.store.save(edit));const plan=b.store.previewRecovery(file,strings);
  const original=b.store.save({...entry,data:{title:'Newer'}});assert.throws(()=>b.store.restore(file,strings,recoveryFingerprint(plan)),/changed since review/);
  const fresh=b.store.previewRecovery(file,strings);b.storage.setItem=()=>{throw new Error('Quota exceeded');};assert.throws(()=>b.store.restore(file,strings,recoveryFingerprint(fresh)),/Quota/);assert.deepEqual(b.store.read(),[original]);
});
