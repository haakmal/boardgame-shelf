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
