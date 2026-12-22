import test from 'node:test';
import assert from 'node:assert/strict';
import {createKnotDraftStore,draftScope} from '../workbench/knot-drafts.js';
const setup=()=>{const data=new Map();const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};const make=(repo={},project='https://test.invalid/knott/')=>createKnotDraftStore(()=>storage,draftScope(project,repo));return {data,make,storage};};
const entry={id:'internal',string:'recipes',originalId:null,base:null,data:{title:'',ingredients:[]},tab:'source',source:'[unfinished'};
test('drafts survive store recreation and keep incomplete data and raw source verbatim',()=>{
  const {make}=setup();const saved=make().save(entry);assert.deepEqual(make().read()[0],saved);assert.equal(make().read()[0].source,'[unfinished');
  const updated=make().save({...entry,data:{title:'Soup',ingredients:[]}},saved.revision);assert.notEqual(updated.revision,saved.revision);assert.equal(make().read().length,1);
  make().remove(updated.id,updated.revision);assert.deepEqual(make().read(),[]);
});
test('editorial stores isolate project, repository and branch and refuse stale revisions',()=>{
  const {make}=setup();const a=make({owner:'A',repo:'Recipes',branch:'main'});const saved=a.save(entry);
  assert.deepEqual(make({owner:'a',repo:'recipes',branch:'main'}).read(),[saved]);
  for(const store of [make(),make({owner:'a',repo:'recipes',branch:'other'}),make({owner:'a',repo:'other',branch:'main'}),make({owner:'a',repo:'recipes',branch:'main'},'https://test.invalid/else/')])assert.deepEqual(store.read(),[]);
  const newer=a.save({...entry,source:'newer'},saved.revision);assert.throws(()=>a.save(entry,saved.revision),/another tab/);assert.throws(()=>a.remove(entry.id,saved.revision),/another tab/);assert.deepEqual(a.read(),[newer]);
});
test('draft storage refuses to replace unreadable contents or duplicate revisions of an existing knot',()=>{
  const {make,data}=setup();const store=make();data.set(store.key,'invalid');assert.throws(()=>store.save(entry));assert.equal(data.get(store.key),'invalid');data.delete(store.key);
  store.save({...entry,originalId:'soup'});assert.throws(()=>store.save({...entry,id:'other',originalId:'soup'}),/already exists/);
});
test('browser quota failure is reported without replacing an existing saved draft',()=>{
  const {make,storage}=setup();const store=make();const saved=store.save(entry);storage.setItem=()=>{throw new Error('Quota exceeded')};assert.throws(()=>store.save({...entry,source:'next'},saved.revision),/Quota/);assert.deepEqual(store.read(),[saved]);
});

test('batch draft discard checks every revision before one storage write',()=>{
  const {make,storage}=setup();const store=make();
  const a=store.save(entry),b=store.save({...entry,id:'second'}),c=store.save({...entry,id:'third'});
  const newer=store.save({...b,data:{title:'Changed'}},b.revision);
  assert.throws(()=>store.removeMany([a,b]),/another tab/);
  assert.equal(store.read().length,3);
  let writes=0;const set=storage.setItem;storage.setItem=(...args)=>{writes++;set(...args);};
  assert.equal(store.removeMany([a,newer]),2);assert.equal(writes,1);assert.deepEqual(store.read(),[c]);
});

test('batch save checks all revisions before a single storage write',()=>{
 const {make,storage}=setup(),store=make();const a=store.save(entry), b=store.save({...entry,id:'two'});
 let writes=0;const set=storage.setItem;storage.setItem=(...args)=>{writes++;set(...args);};
 assert.throws(()=>store.saveMany([{entry:{...entry,data:{title:'One'}},expected:a.revision},{entry:{...entry,id:'two'},expected:'old'}]),/another tab/);
 assert.equal(writes,0);assert.deepEqual(store.read(),[a,b]);
 const saved=store.saveMany([{entry:{...entry,data:{title:'One'}},expected:a.revision},{entry:{...entry,id:'two',data:{title:'Two'}},expected:b.revision}]);
 assert.equal(writes,1);assert.equal(saved.length,2);assert.equal(store.read()[1].data.title,'Two');
});
